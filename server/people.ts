import { Router } from "express";
import { randomInt } from "node:crypto";
import { matchFacts } from "../src/lib/match.ts";
import { POINTS, type Attendee, type Meeting, type Note, type PeopleResponse, type Search, type Step } from "../src/lib/types.ts";
import { addDays, cleanNote, debrief, isDay } from "./debrief.ts";

export interface PeopleDb { attendees: Attendee[]; meetings?: Meeting[]; searches?: Search[]; saved?: Record<string, { guest?: Attendee }> }

/** Con dos móviles, un asistente de demo lo lleva una persona: ni contesta solo ni enseña su código a los demás. */
export const isGuest = (db: PeopleDb, code: string, id: string) => db.saved?.[code]?.guest?.id === id;

const EMPTY: Note = { summary: "", topics: [], steps: [] };

/** Pasos que ha apuntado la otra persona y le tocan a esta, vistos desde su lado. */
const receivedFrom = (n?: Note): Step[] => (n?.steps ?? []).filter((s) => s.owner !== "me" && !s.dropped)
  .map((s) => ({ id: s.id, text: s.theirs || s.text, owner: s.owner === "other" ? "me" : "both", due: s.theirDue ?? s.due, done: s.done }));

export const metIds = (db: PeopleDb, code: string, id: string) =>
  new Set((db.meetings ?? []).filter((m) => m.eventCode === code && m.ids.includes(id)).map((m) => m.ids.find((x) => x !== id)!));

const findReceived = (m: Meeting | undefined, from: string, id: string) =>
  m?.notes[from]?.steps.find((s) => s.id === id && s.owner !== "me" && !s.dropped);

/** Con quién has hablado: código, notas, próximos pasos y puntos. Las notas son de quien las escribe. */
export function peopleRoutes(getDb: () => PeopleDb, save: () => void) {
  const r = Router();
  const tries = new Map<string, { n: number; until: number }>(); // frena a quien prueba códigos a ciegas

  const find = (code: string, id: unknown) => getDb().attendees.find((a) => a.eventCode === code && a.id === id);
  const all = () => (getDb().meetings ??= []);
  const meeting = (code: string, a: string, b: string) => all().find((m) => m.eventCode === code && m.ids.includes(a) && m.ids.includes(b));
  const pinOf = (a: Attendee) => {
    if (!a.pin) { a.pin = String(randomInt(1000, 10000)); save(); }
    return a.pin;
  };
  const day = (v: unknown) => (isDay(v) ? v : new Date().toISOString().slice(0, 10));

  function view(code: string, me: Attendee, today: string): PeopleResponse {
    const people = all().filter((m) => m.eventCode === code && m.ids.includes(me.id)).flatMap((m) => {
      const other = find(code, m.ids.find((x) => x !== me.id));
      if (!other) return [];
      const facts = other.facts.filter((f) => f.visible);
      const mine = m.notes[me.id];
      const note = mine ? { ...mine, steps: mine.steps.map(({ theirDue: _, ...s }) => s) } : null;
      return [{ id: other.id, name: other.name, photo: other.photo, at: m.at, common: matchFacts(me.facts, { ...other, facts })[0]?.text ?? "", note, received: receivedFrom(m.notes[other.id]) }];
    }).sort((a, b) => b.at.localeCompare(a.at));
    const reminders = people.flatMap((p) => [...(p.note?.steps ?? []).filter((s) => !s.dropped).map((s) => ({ ...s, received: false })), ...p.received.map((s) => ({ ...s, received: true }))]
      .filter((s) => !s.done && s.due <= today).map((s) => ({ ...s, personId: p.id, name: p.name, photo: p.photo, late: s.due < today })))
      .sort((a, b) => a.due.localeCompare(b.due));
    const points = people.reduce((n, p) => n + POINTS.meet + (p.note ? POINTS.note : 0) + ([...(p.note?.steps ?? []), ...p.received].some((s) => s.done) ? POINTS.step : 0), 0);
    return { pin: pinOf(me), points, people, reminders };
  }

  r.get("/:code/people/:meId", (req, res) => {
    const me = find(req.params.code, req.params.meId);
    if (!me) return res.status(404).json({ error: "No te encuentro en este evento" });
    res.json(view(req.params.code, me, day(req.query.today)));
  });

  // "Ya hemos hablado": hace falta el código que la otra persona tiene en su perfil.
  r.post("/:code/people/:meId/:otherId", (req, res) => {
    const { code, meId, otherId } = req.params;
    const me = find(code, meId), other = find(code, otherId);
    if (!me || !other || me === other) return res.status(404).json({ error: "No encuentro a esa persona en este evento" });
    const first = other.name.split(" ")[0];
    if (!meeting(code, meId, otherId)) {
      const k = `${code}/${meId}/${otherId}`, t = tries.get(k);
      if (t && t.until > Date.now()) return res.status(429).json({ error: "Demasiados intentos. Espera un minuto y vuelve a probar." });
      if (String(req.body?.pin ?? "") !== pinOf(other)) {
        const n = (t?.n ?? 0) + 1;
        tries.set(k, n >= 5 ? { n: 0, until: Date.now() + 60_000 } : { n, until: 0 });
        return res.status(400).json({ error: `Ese no es el código de ${first}. Pídeselo otra vez.` });
      }
      tries.delete(k);
      all().push({ eventCode: code, ids: [meId, otherId], at: new Date().toISOString(), notes: {} });
      save();
    }
    res.json(view(code, me, day(req.body?.today)));
  });

  // Un turno de la charla. No guarda nada hasta que la persona lo confirma.
  r.post("/:code/people/:meId/:otherId/debrief", async (req, res) => {
    const { code, meId, otherId } = req.params;
    const me = find(code, meId), other = find(code, otherId);
    const m = meeting(code, meId, otherId);
    if (!me || !other || !m) return res.status(404).json({ error: "Primero confirma con su código que habéis hablado" });
    const { history, note, today } = req.body ?? {};
    if (!Array.isArray(history) || history.at(-1)?.role !== "user" || !String(history.at(-1)?.content ?? "").trim()) return res.status(400).json({ error: "Falta tu respuesta" });
    try {
      res.json(await debrief(me.name, other.name, history.slice(-12), cleanNote(note ?? EMPTY, note ?? EMPTY, day(today)), day(today), receivedFrom(m.notes[otherId])));
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "No he podido responder. Inténtalo otra vez." });
    }
  });

  r.put("/:code/people/:meId/:otherId/note", (req, res) => {
    const { code, meId, otherId } = req.params;
    const me = find(code, meId), m = meeting(code, meId, otherId);
    if (!me || !m) return res.status(404).json({ error: "Primero confirma con su código que habéis hablado" });
    const today = day(req.body?.today);
    const sent = req.body?.note ?? EMPTY;
    const n = cleanNote(sent, sent, today); // los pasos llegan ya con su id
    if (!n.summary && !n.steps.length) return res.status(400).json({ error: "No hay nada que guardar todavía" });
    // Lo que haya hecho la otra persona con un paso (hecho, eliminado, otro día) manda sobre el borrador.
    const stored = new Map((m.notes[meId]?.steps ?? []).map((s) => [s.id, s]));
    n.steps = n.steps.map(({ dropped: _, ...s }) => {
      const was = stored.get(s.id);
      return { ...s, done: was?.done ?? s.done, ...(was?.dropped && { dropped: true }), ...(was?.theirDue && was.due === s.due && { theirDue: was.theirDue }) };
    });
    m.notes[meId] = n;
    save();
    res.json(view(code, me, today));
  });

  // Marcar un paso como hecho o dejarlo para mañana.
  r.patch("/:code/people/:meId/:otherId/steps/:stepId", (req, res) => {
    const { code, meId, otherId, stepId } = req.params;
    const me = find(code, meId);
    const m = meeting(code, meId, otherId);
    const own = m?.notes[meId]?.steps.find((s) => s.id === stepId);
    const step = own ?? findReceived(m, otherId, stepId);
    if (!me || !step) return res.status(404).json({ error: "No encuentro ese paso" });
    const today = day(req.body?.today);
    if (typeof req.body?.done === "boolean") step.done = req.body.done;
    if (req.body?.snooze) step[own ? "due" : "theirDue"] = addDays(today, 1);
    save();
    res.json(view(code, me, today));
  });

  // "No es verdad": quita de mi perfil un paso que apuntó la otra persona. A ella le sale como eliminado.
  r.delete("/:code/people/:meId/:otherId/steps/:stepId", (req, res) => {
    const { code, meId, otherId, stepId } = req.params;
    const me = find(code, meId), step = findReceived(meeting(code, meId, otherId), otherId, stepId);
    if (!me || !step) return res.status(404).json({ error: "No encuentro ese paso" });
    step.dropped = true;
    save();
    res.json(view(code, me, day(req.query.today)));
  });

  // --- Solo para la maqueta: los asistentes de demo no tienen móvil donde enseñar su código.
  r.get("/:code/demo-pin/:id", (req, res) => {
    const a = find(req.params.code, req.params.id);
    if (!a?.seed || isGuest(getDb(), req.params.code, a.id)) return res.status(404).json({ error: "No es una persona de demo" });
    res.json({ pin: pinOf(a) });
  });
  r.delete("/:code/people/:meId", (req, res) => {
    const { code, meId } = req.params;
    const me = find(code, meId);
    if (!me?.demoMe) return res.status(404).json({ error: "Solo se puede con el perfil de demo" });
    getDb().meetings = all().filter((m) => !(m.eventCode === code && m.ids.includes(meId)));
    getDb().searches = (getDb().searches ?? []).filter((s) => !(s.eventCode === code && [s.from, s.to].includes(meId)));
    save();
    res.json(view(code, me, day(req.query.today)));
  });
  return r;
}
