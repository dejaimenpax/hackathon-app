import { Router } from "express";
import { randomUUID } from "node:crypto";
import type { Attendee, Fact } from "../../shared/domain.ts";
import { slugify } from "../../shared/text.ts";
import type { AiProvider, AskTurn } from "../ai/index.ts";
import { publicView, withVisibleFacts } from "../privacy.ts";
import type { Store } from "../store/types.ts";

/** Eventos y asistentes: /api/events/... */
export function eventsRouter({ store, ai }: { store: Store; ai: AiProvider }) {
  const r = Router();

  r.get("/events/:code", async (req, res) => {
    const ev = await store.getEvent(req.params.code);
    if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
    const attendees = (await store.listAttendees(ev.code)).map(publicView);
    res.json({ event: ev, attendees });
  });

  r.post("/events", async (req, res) => {
    const { name, organizer, date, venue, city } = req.body ?? {};
    if (!name) return res.status(400).json({ error: "Falta el nombre" });
    let code = slugify(String(name)) || "evento";
    while (await store.getEvent(code)) code += "-" + Math.floor(Math.random() * 90 + 10);
    res.json(await store.saveEvent({ code, name, organizer: organizer ?? "", date: date ?? "", venue: venue ?? "", city }));
  });

  // Crear o actualizar mi perfil en un evento
  r.put("/events/:code/attendees{/:id}", async (req, res) => {
    const ev = await store.getEvent(req.params.code);
    if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
    const { name, photo, facts } = req.body as { name: string; photo: string; facts: Fact[] };
    if (!name?.trim()) return res.status(400).json({ error: "Falta el nombre" });
    const me: Attendee = { id: req.params.id ?? randomUUID(), eventCode: ev.code, name: name.trim(), photo: photo ?? "", facts: facts ?? [] };
    res.json(await store.upsertAttendee(me));
  });

  // Chat "Pregúntale a Coincide": la IA ve `work` de los demás, pero solo sus facts visibles.
  r.post("/events/:code/ask", async (req, res) => {
    const { meId, history } = req.body as { meId: string; history: AskTurn[] };
    const all = await store.listAttendees(req.params.code);
    const me = all.find((a) => a.id === meId);
    if (!me) return res.status(404).json({ error: "No te encuentro en este evento" });
    try {
      res.json(await ai.ask(me, all.filter((a) => a.id !== meId).map(withVisibleFacts), history ?? []));
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "No he podido buscar ahora mismo" });
    }
  });

  return r;
}
