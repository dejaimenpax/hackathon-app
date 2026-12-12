import { Router } from "express";
import { PRESENCE_SOURCES, type PresenceSource, type Zone } from "../../shared/domain.ts";
import { matchFacts, roomTopics } from "../../shared/matching/index.ts";
import { matchCards } from "../match-cards.ts";
import type { PresenceTracker } from "../presence/index.ts";
import { publicView } from "../privacy.ts";
import type { Store } from "../store/types.ts";

const HALF_HOUR = 30 * 60_000;

/**
 * Mundo físico: zonas con etiqueta (NFC o QR), quién está dónde y la pantalla de la sala.
 * Privacidad: nadie ve la zona de otra persona salvo que coincida con ella y esté en esa misma zona;
 * la pantalla y los recuentos solo dan números y temas, nunca nombres.
 */
export function presenceRouter({ store, presence }: { store: Store; presence: PresenceTracker }) {
  const r = Router();

  async function room(code: string) {
    const ev = await store.getEvent(code);
    if (!ev) return null;
    const [attendees, here] = await Promise.all([store.listAttendees(code), presence.list(code)]);
    const zones = ev.zones ?? [];
    const zoneIds = new Set(zones.map((z) => z.id));
    const active = here.filter((p) => zoneIds.has(p.zoneId));
    const count = (zoneId: string) => active.filter((p) => p.zoneId === zoneId).length;
    return { ev, zones, attendees, active, count };
  }

  // Zonas del evento con cuánta gente hay ahora en cada una (y, con ?me=id, en cuál estoy yo).
  r.get("/events/:code/zones", async (req, res) => {
    const x = await room(req.params.code);
    if (!x) return res.status(404).json({ error: "Evento no encontrado" });
    const mine = x.active.find((p) => p.attendeeId === req.query.me);
    res.json({ event: { code: x.ev.code, name: x.ev.name }, zones: x.zones.map((z) => ({ ...z, count: x.count(z.id) })), myZone: mine?.zoneId ?? null });
  });

  // Una zona vista por una persona (?me=id): con quién de los que están aquí coincide.
  // Reciprocidad: los nombres solo se ven si tú también has fichado en esta zona; antes, solo cuántos.
  r.get("/events/:code/zones/:zoneId", async (req, res) => {
    const x = await room(req.params.code);
    const zone = x?.zones.find((z) => z.id === req.params.zoneId);
    if (!x || !zone) return res.status(404).json({ error: "Esta zona no existe en el evento" });
    const me = x.attendees.find((a) => a.id === req.query.me);
    const mine = me && x.active.find((p) => p.attendeeId === me.id);
    const hereIds = new Set(x.active.filter((p) => p.zoneId === zone.id && p.attendeeId !== me?.id).map((p) => p.attendeeId));
    const others = x.attendees.filter((a) => hereIds.has(a.id));
    const cards = me ? matchCards(me, others) : [];
    const checkedInHere = mine?.zoneId === zone.id;
    res.json({
      event: { code: x.ev.code, name: x.ev.name },
      zone,
      total: hereIds.size,
      matching: cards.length,
      people: checkedInHere ? cards : [],
      me: me ? { id: me.id, name: me.name, photo: me.photo, presence: mine ?? null } : null,
    });
  });

  // Señal de un sensor o de la propia persona: "estoy en esta zona".
  r.post("/events/:code/presence", async (req, res) => {
    const { attendeeId, zoneId, source = "manual" } = (req.body ?? {}) as { attendeeId?: string; zoneId?: string; source?: PresenceSource };
    const x = await room(req.params.code);
    if (!x) return res.status(404).json({ error: "Evento no encontrado" });
    if (!x.zones.some((z) => z.id === zoneId)) return res.status(400).json({ error: "Esta zona no existe en el evento" });
    if (!PRESENCE_SOURCES.includes(source) || source === "demo") return res.status(400).json({ error: "Origen de la señal no válido" });
    if (!x.attendees.some((a) => a.id === attendeeId)) return res.status(404).json({ error: "No te encuentro en este evento" });
    res.json(await presence.checkIn(x.ev.code, attendeeId!, zoneId!, source));
  });

  // "Me voy de aquí".
  r.delete("/events/:code/presence/:attendeeId", async (req, res) => {
    res.json({ ok: await presence.checkOut(req.params.code, req.params.attendeeId) });
  });

  // Pantalla de la sala (para proyectar): recuentos por zona, temas y quedadas. Sin nombres.
  r.get("/events/:code/screen", async (req, res) => {
    const x = await room(req.params.code);
    if (!x) return res.status(404).json({ error: "Evento no encontrado" });
    const presentIds = new Set(x.active.map((p) => p.attendeeId));
    const present = x.attendees.filter((a) => presentIds.has(a.id)).map(publicView);
    let pairs = 0;
    present.forEach((a, i) => present.slice(i + 1).forEach((b) => { if (matchFacts(a.facts, b).length) pairs++; }));

    const topics = roomTopics(x.attendees.map(publicView), 3);
    res.json({
      event: { code: x.ev.code, name: x.ev.name },
      present: present.length,
      pairs,
      zones: x.zones.map((z) => ({ id: z.id, name: z.name, count: x.count(z.id) })),
      topics: topics.slice(0, 6).map(({ label, category, count }) => ({ label, category, count })),
      meetups: meetups(topics.slice(0, 4), x.zones),
    });
  });

  return r;
}

/** Quedadas por tema: se reparten entre los puntos de encuentro, a la próxima media hora y escalonadas. */
function meetups(topics: ReturnType<typeof roomTopics>, zones: Zone[], now = Date.now()) {
  const spots = zones.filter((z) => z.meetingPoint);
  if (!spots.length) return [];
  const first = Math.ceil((now + 10 * 60_000) / HALF_HOUR) * HALF_HOUR; // al menos 10 minutos para llegar
  return topics.map((t, i) => ({
    label: t.label,
    category: t.category,
    count: t.count,
    zone: { id: spots[i % spots.length].id, name: spots[i % spots.length].name },
    at: new Date(first + Math.floor(i / spots.length) * HALF_HOUR).toISOString(),
  }));
}

