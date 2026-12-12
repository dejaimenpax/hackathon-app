import { Router } from "express";
import { normalize } from "../src/lib/match.ts";
import type { Attendee, Preview, PreviewKind } from "../src/lib/types.ts";
import type { PeopleDb } from "./people.ts";

const MIN = 3; // un tema con menos gente señalaría a alguien
const TOP = 5;
const STEPS = [3, 5, 8, 10, 15, 20, 25, 30, 40, 50, 75, 100];
/** Cifra en tramos y hacia abajo: marcar y desmarcar cosas no sirve para señalar a nadie. */
const atLeast = (n: number) => STEPS.filter((s) => s <= n).at(-1) ?? 0;

const KINDS: PreviewKind[] = ["area", "gusto", "vivido", "evento", "viaje"];

/** Lo que cada persona aporta a los recuentos. El sector sale de su inscripción; el cargo no se usa. */
function traits(a: Attendee) {
  const out = new Map<string, { kind: PreviewKind; label: string }>();
  const add = (kind: PreviewKind, label: string) => out.set(`${kind}:${normalize(label)}`, { kind, label });
  if (a.work?.area) add("area", a.work.area);
  for (const f of a.facts) {
    if (!f.visible) continue;
    if (f.category === "hobby" || f.category === "tema") add("gusto", f.label);
    else if (f.category === "vivido" || f.category === "evento" || f.category === "viaje") add(f.category, f.label);
  }
  return out;
}

/** Antes de apuntarse (idea de la rama ernesto2604): qué tiene la sala en común contigo, sin nombres ni fotos. */
export function previewRoutes(getDb: () => PeopleDb) {
  const r = Router();
  const read = (code: string) => {
    const room = getDb().attendees.filter((a) => a.eventCode === code && !a.demoMe).map(traits);
    const topics = new Map<string, { key: string; kind: PreviewKind; label: string; n: number }>();
    for (const t of room) for (const [key, v] of t) topics.set(key, { key, ...v, n: (topics.get(key)?.n ?? 0) + 1 });
    const all = [...topics.values()].filter((t) => t.n >= MIN).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
    return { room, shown: KINDS.flatMap((k) => all.filter((t) => t.kind === k).slice(0, TOP)) };
  };

  r.get("/:code/preview", (req, res) => {
    const { room, shown } = read(req.params.code);
    if (!room.length) return res.status(404).json({ error: "Evento no encontrado" });
    res.json({ people: room.length, topics: shown } satisfies Preview);
  });

  r.post("/:code/preview", (req, res) => {
    const { room, shown } = read(req.params.code);
    const ok = new Set(shown.map((t) => t.key));
    const keys = [...new Set(Array.isArray(req.body?.keys) ? (req.body.keys as unknown[]) : [])].filter((k): k is string => typeof k === "string" && ok.has(k));
    const hits = room.map((t) => keys.filter((k) => t.has(k)).length);
    res.json({ atLeast: atLeast(hits.filter((n) => n > 0).length), twice: atLeast(hits.filter((n) => n > 1).length) });
  });
  return r;
}
