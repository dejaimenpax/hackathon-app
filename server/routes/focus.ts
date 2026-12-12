import { Router } from "express";
import { normalize, roomTopics } from "../../shared/matching/index.ts";
import type { AiProvider } from "../ai/index.ts";
import { matchCards } from "../match-cards.ts";
import { meetups } from "../meetups.ts";
import type { PresenceTracker } from "../presence/index.ts";
import { publicView, withVisibleFacts } from "../privacy.ts";
import type { Store } from "../store/types.ts";

/** Minutos por conversación: unos 8 hablando y 2 para moverte y encontrar a la siguiente persona. */
export const MIN_PER_TALK = 10;
const MAX_TALKS = 6;

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

/**
 * Foco: ayudas para quien tiene poco tiempo y poca atención. Un plan con quién hablar y de qué,
 * y notas dictadas que se resumen solas. Nada de esto se guarda en el servidor.
 */
export function focusRouter({ store, ai, presence }: { store: Store; ai: AiProvider; presence: PresenceTracker }) {
  const r = Router();

  // Plan para el tiempo que tengo. `skip`: con quién ya he hablado o a quién he descartado.
  r.post("/events/:code/plan", async (req, res) => {
    const { meId, minutes: m, goal, skip } = (req.body ?? {}) as { meId?: string; minutes?: number; goal?: string; skip?: string[] };
    const ev = await store.getEvent(req.params.code);
    if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
    const [all, here] = await Promise.all([store.listAttendees(ev.code), presence.list(ev.code)]);
    const me = all.find((a) => a.id === meId);
    if (!me) return res.status(404).json({ error: "No te encuentro en este evento" });

    const minutes = clamp(Math.round(Number(m) || 30), MIN_PER_TALK, 240);
    const slots = clamp(Math.floor(minutes / MIN_PER_TALK), 1, MAX_TALKS);
    const skipIds = new Set(Array.isArray(skip) ? skip : []);
    const others = all.filter((a) => a.id !== me.id && !skipIds.has(a.id)).map(withVisibleFacts);
    let plan;
    try {
      plan = await ai.plan(me, others, { minutes, slots, goal: typeof goal === "string" ? goal.slice(0, 500) : undefined });
    } catch (e) {
      console.error(e);
      return res.status(500).json({ error: "No he podido preparar tu plan ahora mismo" });
    }

    // Dónde está cada persona, solo si coincidís y los dos habéis fichado en la misma zona (reciprocidad).
    const zones = ev.zones ?? [];
    const mine = here.find((p) => p.attendeeId === me.id && zones.some((z) => z.id === p.zoneId));
    const myZone = mine && zones.find((z) => z.id === mine.zoneId);
    const cards = new Map(matchCards(me, others).map((c) => [c.id, c]));
    const byId = new Map(others.map((a) => [a.id, publicView(a)]));
    const steps = plan.people.flatMap(({ id, reason, opener }) => {
      const a = byId.get(id);
      if (!a) return [];
      const card = cards.get(id);
      const together = !!(myZone && card && here.some((p) => p.attendeeId === id && p.zoneId === myZone.id));
      return [{ id, name: a.name, photo: a.photo, common: card?.common ?? [], reason, opener, nearby: together ? myZone.name : null }];
    });

    // Conversaciones en grupo: los temas de la sala que van contigo y la próxima quedada de uno de ellos.
    const mineKeys = new Set(me.facts.filter((f) => f.visible).map((f) => normalize(f.label)));
    const topics = roomTopics(all.map(publicView), 3);
    const meetup = meetups(topics.slice(0, 4), zones).find((x) => mineKeys.has(normalize(x.label))) ?? null;
    res.json({
      event: { code: ev.code, name: ev.name },
      brief: plan.brief,
      via: plan.via,
      minutes,
      perTalk: MIN_PER_TALK,
      steps,
      topics: topics.filter((t) => mineKeys.has(t.key)).slice(0, 3).map(({ label, category, count }) => ({ label, category, count })),
      meetup,
    });
  });

  // Nota dictada tras una conversación -> resumen. La nota se queda en el dispositivo; aquí solo se resume.
  r.post("/notes", async (req, res) => {
    const { text, about } = (req.body ?? {}) as { text?: string; about?: string };
    if (typeof text !== "string" || !text.trim()) return res.status(400).json({ error: "La nota está vacía" });
    try {
      res.json(await ai.summarizeNote(text.slice(0, 4000), typeof about === "string" ? about.slice(0, 80) : undefined));
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "No he podido resumir la nota" });
    }
  });

  return r;
}
