import { Router } from "express";
import { randomUUID } from "node:crypto";
import type { Attendee, Fact } from "../../shared/domain.ts";
import { asksForPii, hasPlaceholder, PII_REFUSAL } from "../../shared/pii.ts";
import { slugify } from "../../shared/text.ts";
import type { AiProvider, AskTurn, OnboardTurn } from "../ai/index.ts";
import { matchCards } from "../match-cards.ts";
import { publicView, withVisibleFacts } from "../privacy.ts";
import type { Store } from "../store/types.ts";
import type { PendingWork } from "./enrich.ts";

/** Eventos y asistentes: /api/events/... */
export function eventsRouter({ store, ai, pending }: { store: Store; ai: AiProvider; pending?: PendingWork }) {
  const r = Router();

  r.get("/events/:code", async (req, res) => {
    const ev = await store.getEvent(req.params.code);
    if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
    const attendees = (await store.listAttendees(ev.code)).map(publicView);
    res.json({ event: ev, attendees });
  });

  // API headless: las coincidencias de una persona, listas para pintar en cualquier plataforma.
  // Es de demo: no pide autenticación.
  r.get("/events/:code/matches/:id", async (req, res) => {
    const ev = await store.getEvent(req.params.code);
    const all = await store.listAttendees(req.params.code);
    const me = all.find((a) => a.id === req.params.id);
    if (!ev || !me) return res.status(404).json({ error: "No te encuentro en este evento" });
    const people = matchCards(me, all);
    res.json({ event: { code: ev.code, name: ev.name }, attendee: { id: me.id, name: me.name, photo: me.photo }, total: people.length, people });
  });

  r.post("/events", async (req, res) => {
    const { name, organizer, date, venue, city } = req.body ?? {};
    if (!name) return res.status(400).json({ error: "Falta el nombre" });
    let code = slugify(String(name)) || "evento";
    while (await store.getEvent(code)) code += "-" + Math.floor(Math.random() * 90 + 10);
    res.json(await store.saveEvent({ code, name, organizer: organizer ?? "", date: date ?? "", venue: venue ?? "", city }));
  });

  // Crear o actualizar mi perfil en un evento. Conserva lo que no viene en el cuerpo (work, demoMe…).
  r.put("/events/:code/attendees{/:id}", async (req, res) => {
    const ev = await store.getEvent(req.params.code);
    if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
    const { name, photo, facts, consent, enrichId } = req.body as { name: string; photo: string; facts: Fact[]; consent?: Attendee["consent"]; enrichId?: string };
    if (!name?.trim()) return res.status(400).json({ error: "Falta el nombre" });
    const id = req.params.id ?? randomUUID();
    const prev = (await store.listAttendees(ev.code)).find((a) => a.id === id);
    const work = pending?.take(enrichId); // lo encontrado en su perfil público, si dio permiso (ver routes/enrich.ts)
    const me: Attendee = { ...prev, id, eventCode: ev.code, name: name.trim(), photo: photo ?? "", facts: (facts ?? []).filter((f) => f.label?.trim()), ...(consent && { consent }), ...(work && { work }) };
    // A la propia persona le devolvemos también sus facts ocultos, pero nunca `work` ni `consent`.
    const { work: _w, consent: _c, ...saved } = await store.upsertAttendee(me);
    res.json(saved);
  });

  // Chat "Pregúntale a Coincide": la IA ve `work` de los demás, pero solo sus facts visibles.
  r.post("/events/:code/ask", async (req, res) => {
    const { meId, history } = req.body as { meId: string; history: AskTurn[] };
    const all = await store.listAttendees(req.params.code);
    const me = all.find((a) => a.id === meId);
    if (!me) return res.status(404).json({ error: "No te encuentro en este evento" });
    // Si piden datos de contacto o personales de alguien, la pregunta no llega a la IA.
    const last = history?.at(-1);
    if (last?.role === "user" && asksForPii(last.content)) return res.json({ reply: PII_REFUSAL, people: [], via: "privacidad" });
    try {
      res.json(await ai.ask(me, all.filter((a) => a.id !== meId).map(withVisibleFacts), history ?? []));
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "No he podido buscar ahora mismo" });
    }
  });

  // Un turno del onboarding por chat. No guarda nada: el perfil se guarda cuando la persona lo confirma (PUT).
  r.post("/events/:code/onboard", async (req, res) => {
    const { name, history, facts } = req.body as { name?: string; history?: OnboardTurn[]; facts?: Fact[] };
    if (!name || history?.at(-1)?.role !== "user" || !history.at(-1)?.content.trim()) return res.status(400).json({ error: "Falta tu respuesta" });
    const room = (await store.listAttendees(req.params.code)).filter((a) => !a.demoMe);
    const known = new Set(room.flatMap((a) => a.facts.filter((f) => f.visible).map((f) => f.label)));
    try {
      const out = await ai.onboard(name, history.slice(-24), facts ?? [], [...known]);
      // Un fact nunca lleva un dato personal, ni tapado ("Escribo en [perfil]").
      res.json({ ...out, facts: out.facts.filter((f) => !hasPlaceholder(f.label)) });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "No he podido responder. Inténtalo otra vez." });
    }
  });

  // Devuelve el perfil de demo a como venía, sin tocar al resto de la sala.
  r.post("/events/:code/restore-demo-me", async (req, res) => {
    const orig = await store.restoreDemoMe(req.params.code);
    if (!orig) return res.status(404).json({ error: "Este evento no tiene perfil de demo" });
    res.json(publicView(orig));
  });

  return r;
}
