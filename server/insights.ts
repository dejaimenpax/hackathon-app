import fs from "node:fs";
import { Router } from "express";
import { matchFacts, normalize, type Match } from "../src/lib/match.ts";
import type { Attendee, Insights } from "../src/lib/types.ts";
import type { PeopleDb } from "./people.ts";

// Parejas de la sala que ya se conocían, según las relaciones del kit de Nova. Solo se usan para contar.
const KNOWN = JSON.parse(fs.readFileSync(new URL("./data/known.json", import.meta.url), "utf8")) as [string, string][];
const MIN = 3; // un tema con menos gente señalaría a alguien
const key = (a: string, b: string) => [a, b].sort().join("|");

/** Número fijo entre 0 y 1 para cada texto: la simulación sale igual en cada recarga. */
function fixed(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

interface Pair { a: string; b: string; top: Match }
interface Talk { a: string; b: string; at: string; live: boolean; noted: boolean; steps: number; done: number }

// Cuándo habla la gente en la simulación: peso por hora, en hora de Madrid.
const HOURS: [string, number][] = [["2026-12-11T18", 3], ["2026-12-11T19", 6], ["2026-12-11T20", 8], ["2026-12-11T21", 4], ["2026-12-12T10", 2], ["2026-12-12T11", 5], ["2026-12-12T12", 3], ["2026-12-12T13", 4]];

/** Encuentros simulados entre asistentes de demo. No se guardan: solo existen en el panel de quien organiza. */
function simulate(pairs: Pair[], demo: Set<string>, taken: Set<string>): Talk[] {
  const quiet = (id: string) => fixed(`callado:${id}`) < 0.24;
  const deg = new Map<string, number>();
  const n = (id: string) => deg.get(id) ?? 0;
  const pool = pairs.filter((p) => demo.has(p.a) && demo.has(p.b) && !quiet(p.a) && !quiet(p.b) && !taken.has(key(p.a, p.b)))
    .map((p) => ({ ...p, w: p.top.score * (0.4 + fixed(key(p.a, p.b))) })).sort((x, y) => y.w - x.w);
  const total = HOURS.reduce((s, [, w]) => s + w, 0);
  return pool.filter((p) => { if (n(p.a) >= 3 || n(p.b) >= 3) return false; deg.set(p.a, n(p.a) + 1); deg.set(p.b, n(p.b) + 1); return true; }).slice(0, 34).map(({ a, b }) => {
    const k = key(a, b);
    let r = fixed(`hora:${k}`) * total;
    const hour = (HOURS.find(([, w]) => (r -= w) < 0) ?? HOURS[0])[0];
    const noted = fixed(`nota:${k}`) < 0.6, steps = noted ? (fixed(`pasos:${k}`) < 0.55 ? 1 : 2) : 0;
    return { a, b, at: hour, live: false, noted, steps, done: Array.from({ length: steps }, (_, i) => fixed(`hecho:${i}:${k}`) < 0.4).filter(Boolean).length };
  });
}

const madridHour = (iso: string) => new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(0, 13).replace(" ", "T");

/** Lo que ve quien organiza: recuentos. Nunca nombres, ni qué ha contado cada uno, ni de qué han hablado. */
export function insightRoutes(getDb: () => PeopleDb) {
  const r = Router();
  r.get("/:code/insights", (req, res) => {
    const { code } = req.params, db = getDb();
    const room: Attendee[] = db.attendees.filter((a) => a.eventCode === code).map((a) => ({ ...a, facts: a.facts.filter((f) => f.visible) }));
    if (!room.length) return res.status(404).json({ error: "Evento no encontrado" });
    const here = new Set(room.map((a) => a.id));

    const pairs: Pair[] = [];
    const topics = new Map<string, { label: string; ids: Set<string> }>();
    room.forEach((a, i) => room.slice(i + 1).forEach((b) => {
      const ms = matchFacts(a.facts, b);
      if (!ms.length) return;
      pairs.push({ a: a.id, b: b.id, top: ms[0] });
      for (const m of ms) {
        const t = topics.get(normalize(m.theirs.label)) ?? { label: m.theirs.label, ids: new Set<string>() };
        t.ids.add(a.id).add(b.id);
        topics.set(normalize(m.theirs.label), t);
      }
    }));

    const live: Talk[] = (db.meetings ?? []).filter((m) => m.eventCode === code && m.ids.every((id) => here.has(id))).map((m) => {
      const notes = Object.values(m.notes), steps = notes.flatMap((n) => n.steps).filter((s) => !s.dropped);
      return { a: m.ids[0], b: m.ids[1], at: madridHour(m.at), live: true, noted: notes.length > 0, steps: steps.length, done: steps.filter((s) => s.done).length };
    });
    const known = KNOWN.filter(([a, b]) => here.has(a) && here.has(b));
    const knownKeys = new Set(known.map(([a, b]) => key(a, b)));
    const demo = new Set(room.filter((a) => a.seed && !a.demoMe).map((a) => a.id));
    const talks = [...live, ...simulate(pairs, demo, new Set(live.map((t) => key(t.a, t.b))))];
    const met = new Set(talks.flatMap((t) => [t.a, t.b]));
    const knew = new Set(known.flat());

    // Grupos del mapa: cada persona, en el tema que la une a más gente de la sala.
    const ranked = [...topics.values()].filter((t) => t.ids.size >= MIN).sort((x, y) => y.ids.size - x.ids.size || x.label.localeCompare(y.label));
    const left = new Set(here);
    const groups: { label: string; ids: string[] }[] = [];
    for (const t of ranked) {
      const ids = [...t.ids].filter((id) => left.has(id));
      if (groups.length >= 6 || ids.length < MIN) continue;
      ids.forEach((id) => left.delete(id));
      groups.push({ label: t.label, ids });
    }
    if (left.size) groups.push({ label: "Otros temas", ids: [...left] });
    const order = groups.flatMap((g, i) => g.ids.sort((x, y) => fixed(x) - fixed(y)).map((id) => ({ id, g: i })));
    const index = new Map(order.map((n, i) => [n.id, i]));
    const link = (x: { a: string; b: string }): [number, number] => [index.get(x.a)!, index.get(x.b)!];
    const groupOf = new Map(order.map((n) => [n.id, n.g]));

    const slots = [...new Set([...HOURS.map(([h]) => h), ...talks.map((t) => t.at)])].sort();
    const out: Insights = {
      people: room.length,
      withMatch: new Set(pairs.flatMap((p) => [p.a, p.b])).size,
      pairs: pairs.length,
      known: known.length,
      alone: room.filter((a) => !knew.has(a.id)).length,
      talks: talks.length, live: live.length, simulated: talks.length - live.length,
      fresh: talks.filter((t) => !knownKeys.has(key(t.a, t.b))).length,
      met: met.size,
      crossed: talks.filter((t) => groupOf.get(t.a) !== groupOf.get(t.b)).length,
      noted: talks.filter((t) => t.noted).length,
      steps: talks.reduce((n, t) => n + t.steps, 0),
      done: talks.reduce((n, t) => n + t.done, 0),
      hours: slots.map((at) => ({ at, n: talks.filter((t) => t.at === at).length })),
      topics: ranked.slice(0, 8).map((t) => ({ label: t.label, people: t.ids.size, waiting: [...t.ids].filter((id) => !met.has(id)).length })),
      map: {
        groups: groups.map((g) => ({ label: g.label, n: g.ids.length, met: g.ids.filter((id) => met.has(id)).length })),
        nodes: order.map((n) => ({ g: n.g, met: met.has(n.id) })),
        before: known.map(([a, b]) => link({ a, b })), possible: pairs.map(link), now: talks.map(link),
      },
    };
    res.json(out);
  });
  return r;
}
