import { Router } from "express";
import { randomUUID } from "node:crypto";
import type { Attendee, Meeting, Note, Search, Step } from "../src/lib/types.ts";
import { addDays, isDay } from "./debrief.ts";
import type { PeopleDb } from "./people.ts";

/** Lo tuyo, guardado aparte mientras enseñas un escenario. */
export interface Saved { scene: string; me: Attendee; meetings: Meeting[]; searches: Search[]; guest?: Attendee }
export interface SceneDb extends PeopleDb { saved?: Record<string, Saved> }

// Personas de la sala de demo que salen en los escenarios.
const CAMILLE = "R183", JOAQUIN = "R081", CLARA = "R056";

/** Escenarios para enseñar la demo (idea de la rama de Jaime). Solo tocan al perfil de demo. */
export function sceneRoutes(getDb: () => SceneDb, save: () => void, seedMe: (code: string) => Attendee | undefined, pub: (a: Attendee) => Attendee) {
  const r = Router();

  r.get("/:code/scene", (req, res) => res.json({ active: getDb().saved?.[req.params.code]?.scene ?? null }));

  r.post("/:code/scene/:scene", (req, res) => {
    const { code, scene } = req.params;
    const db = getDb(), seed = seedMe(code);
    const i = db.attendees.findIndex((a) => a.id === seed?.id && a.eventCode === code);
    if (!seed || i < 0) return res.status(404).json({ error: "Este evento no tiene perfil de demo" });
    const id = seed.id, saved = db.saved?.[code];
    const myMeeting = (m: Meeting) => m.eventCode === code && m.ids.includes(id);
    const mySearch = (s: Search) => s.eventCode === code && [s.from, s.to].includes(id);
    // Con dos móviles, Clara la lleva otra persona. Al cambiar de escenario vuelve a quedar como estaba.
    const freeGuest = () => {
      const g = saved?.guest, k = db.attendees.findIndex((a) => a.id === g?.id && a.eventCode === code);
      if (!g || k < 0) return;
      db.attendees[k] = { ...g, pin: db.attendees[k].pin };
      db.meetings = (db.meetings ?? []).filter((m) => !(m.eventCode === code && m.ids.includes(g.id)));
      db.searches = (db.searches ?? []).filter((s) => !(s.eventCode === code && [s.from, s.to].includes(g.id)));
    };
    const put = (me: Attendee, meetings: Meeting[], searches: Search[]) => {
      db.attendees[i] = me;
      db.meetings = [...(db.meetings ?? []).filter((m) => !myMeeting(m)), ...meetings];
      db.searches = [...(db.searches ?? []).filter((s) => !mySearch(s)), ...searches];
    };

    if (scene === "mio") {
      if (saved) { freeGuest(); put(saved.me, saved.meetings, saved.searches); delete db.saved![code]; save(); }
      return res.json({ me: pub(db.attendees[i]), active: null });
    }

    const today: string = isDay(req.body?.today) ? req.body.today : new Date().toISOString().slice(0, 10);
    const now = new Date().toISOString();
    const step = (s: Pick<Step, "text" | "owner" | "due" | "theirs">): Step => ({ id: randomUUID(), done: false, ...s });
    const met = (at: string, note?: Note): Meeting => ({ eventCode: code, ids: [id, CAMILLE], at, notes: note ? { [id]: note } : {} });
    const yesterday = () => met(`${addDays(today, -1)}T12:00:00.000Z`, {
      summary: "Hablasteis del Primavera Sound de 2024 y de los grupos que volveríais a ver.", topics: ["Primavera Sound", "Conciertos"],
      steps: [
        step({ text: "Mandarle tu lista de canciones", owner: "me", due: today }),
        step({ text: "Pasarte sus fotos del concierto", owner: "other", due: today, theirs: "Pasarle a Sergio tus fotos del concierto" }),
      ],
    });
    const search = (from: string, to: string, status: Search["status"], messages: Search["messages"] = []): Search => ({ eventCode: code, from, to, at: now, status, messages });

    const SCENES: Record<string, () => { facts?: Attendee["facts"]; meetings?: Meeting[]; searches?: Search[] }> = {
      antes: () => ({ facts: [] }),
      nuevo: () => ({ facts: [] }),
      sala: () => ({}),
      persona: () => ({}),
      "te-buscan": () => ({ searches: [search(CLARA, id, "pending")] }),
      encontraros: () => ({ searches: [search(id, JOAQUIN, "accepted", [{ from: JOAQUIN, at: now, simulated: true, text: "Hola, Sergio. Estoy al lado de la entrada. ¿Dónde estás tú?" }])] }),
      dos: () => ({}),
      hablado: () => ({ meetings: [met(now)] }),
      recordatorio: () => ({ meetings: [yesterday()] }),
      "otra-persona": () => ({ meetings: [yesterday()] }),
    };
    if (!Object.hasOwn(SCENES, scene)) return res.status(404).json({ error: "No conozco ese escenario" });
    const s = SCENES[scene]();
    freeGuest();
    const mine = db.attendees[i];
    (db.saved ??= {})[code] = saved ? { ...saved, scene } : { scene, me: mine, meetings: (db.meetings ?? []).filter(myMeeting), searches: (db.searches ?? []).filter(mySearch) };
    db.saved[code].guest = scene === "dos" ? structuredClone(db.attendees.find((a) => a.id === CLARA && a.eventCode === code)) : undefined;
    const { noFind: _, ...clean } = seed;
    put({ ...clean, pin: mine.pin, facts: s.facts ?? seed.facts }, s.meetings ?? [], s.searches ?? []);
    save();
    res.json({ me: pub(db.attendees[i]), active: scene });
  });
  return r;
}
