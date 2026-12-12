import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { rankAttendees } from "../src/lib/match.ts";
import type { Attendee, EventInfo, Fact, Meeting, Search } from "../src/lib/types.ts";
import { claudeEnabled, extractFacts, icebreaker } from "./claude.ts";
import { ask, type AskTurn } from "./ask.ts";
import { onboard, type OnboardTurn } from "./onboard.ts";
import { findRoutes } from "./find.ts";
import { insightRoutes } from "./insights.ts";
import { metIds, peopleRoutes } from "./people.ts";
import { previewRoutes } from "./preview.ts";
import { sceneRoutes, type Saved } from "./scenes.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const SEED = path.join(here, "data", "seed.json");
const DB = path.join(here, "data", "db.json");

interface Db {
  events: Record<string, EventInfo>;
  attendees: Attendee[];
  meetings?: Meeting[];
  searches?: Search[];
  saved?: Record<string, Saved>;
}

function load(): Db {
  // Si los datos de demo cambian (seedVersion), la base local se regenera desde seed.json.
  const seed = JSON.parse(fs.readFileSync(SEED, "utf8"));
  if (fs.existsSync(DB)) {
    const cur = JSON.parse(fs.readFileSync(DB, "utf8"));
    if (cur.seedVersion === seed.seedVersion) return cur;
  }
  fs.writeFileSync(DB, JSON.stringify(seed, null, 2));
  return seed;
}
let db = load();
const save = () => fs.writeFileSync(DB, JSON.stringify(db, null, 2));

// Nunca enviamos facts ocultos a otros asistentes.
const publicView = ({ work: _w, consent: _c, pin: _p, ...a }: Attendee): Attendee => ({ ...a, facts: a.facts.filter((f) => f.visible) });

const seedMe = (code: string) => (JSON.parse(fs.readFileSync(SEED, "utf8")) as Db).attendees.find((a) => a.demoMe && a.eventCode === code);

const app = express();
app.use(express.json({ limit: "4mb" }));

app.use("/api/events", peopleRoutes(() => db, save));
app.use("/api/events", findRoutes(() => db, save));
app.use("/api/events", insightRoutes(() => db));
app.use("/api/events", previewRoutes(() => db));
app.use("/api/events", sceneRoutes(() => db, save, seedMe, publicView));

app.get("/api/health", (_req, res) => res.json({ ok: true, claude: claudeEnabled() }));

app.get("/api/events/:code", (req, res) => {
  const ev = db.events[req.params.code];
  if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
  const attendees = db.attendees.filter((a) => a.eventCode === ev.code).map(publicView);
  res.json({ event: ev, attendees });
});

// API headless: las coincidencias de una persona, listas para pintar en cualquier plataforma.
app.get("/api/events/:code/matches/:id", (req, res) => {
  const ev = db.events[req.params.code];
  const all = db.attendees.filter((a) => a.eventCode === req.params.code);
  const me = all.find((a) => a.id === req.params.id);
  if (!ev || !me) return res.status(404).json({ error: "No te encuentro en este evento" });
  const met = metIds(db, ev.code, me.id);
  const people = rankAttendees(me.facts, all.filter((a) => a.id !== me.id).map(publicView))
    .filter((r) => r.matches.length)
    .map(({ attendee: a, matches }) => ({
      id: a.id, name: a.name, photo: a.photo, talked: met.has(a.id),
      common: matches.map((m) => ({ text: m.text, category: m.theirs.category, detail: m.theirs.detail })),
    }))
    .sort((a, b) => Number(a.talked) - Number(b.talked)); // primero, con quien aún no has hablado
  res.json({ event: { code: ev.code, name: ev.name }, attendee: { id: me.id, name: me.name, photo: me.photo }, total: people.length, people });
});

app.post("/api/events", (req, res) => {
  const { name, organizer, date, venue, city } = req.body ?? {};
  if (!name) return res.status(400).json({ error: "Falta el nombre" });
  let code = String(name).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "evento";
  while (db.events[code]) code += "-" + Math.floor(Math.random() * 90 + 10);
  db.events[code] = { code, name, organizer: organizer ?? "", date: date ?? "", venue: venue ?? "", city };
  save();
  res.json(db.events[code]);
});

// Crear o actualizar mi perfil en un evento
app.put("/api/events/:code/attendees{/:id}", (req, res) => {
  const ev = db.events[req.params.code];
  if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
  const { name, photo, facts, consent, noFind } = req.body as { name: string; photo: string; facts: Fact[]; noFind?: boolean; consent?: Attendee["consent"] };
  if (!name?.trim()) return res.status(400).json({ error: "Falta el nombre" });
  const id = req.params.id ?? randomUUID();
  const i = db.attendees.findIndex((a) => a.id === id && a.eventCode === ev.code);
  const me: Attendee = { ...db.attendees[i], id, eventCode: ev.code, name: name.trim(), photo: photo ?? "", facts: facts ?? [], ...(consent && { consent }), ...(typeof noFind === "boolean" && { noFind }) };
  if (i >= 0) db.attendees[i] = me; else db.attendees.push(me);
  save();
  res.json(me);
});

app.post("/api/extract", async (req, res) => {
  const { text, known } = req.body as { text: string; known?: string[] };
  if (!text?.trim()) return res.json({ facts: [], via: "none" });
  try {
    res.json(await extractFacts(text, known ?? []));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "No se pudo analizar el texto" });
  }
});

app.post("/api/icebreaker", async (req, res) => {
  try {
    res.json(await icebreaker(req.body));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "No se pudo generar" });
  }
});

app.post("/api/events/:code/ask", async (req, res) => {
  const { meId, history } = req.body as { meId: string; history: AskTurn[] };
  const all = db.attendees.filter((a) => a.eventCode === req.params.code);
  const me = all.find((a) => a.id === meId);
  if (!me) return res.status(404).json({ error: "No te encuentro en este evento" });
  try {
    const out = await ask(me, all.filter((a) => a.id !== meId).map((a) => ({ ...a, facts: a.facts.filter((f) => f.visible) })), history ?? []);
    res.json(out);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "No he podido buscar ahora mismo" });
  }
});

// Un turno del onboarding por chat. No guarda nada: el perfil se guarda cuando la persona lo confirma.
app.post("/api/events/:code/onboard", async (req, res) => {
  const { name, history, facts } = req.body as { name?: string; history?: OnboardTurn[]; facts?: Fact[] };
  if (!name || history?.at(-1)?.role !== "user" || !history.at(-1)?.content.trim()) return res.status(400).json({ error: "Falta tu respuesta" });
  const known = new Set(db.attendees.filter((a) => a.eventCode === req.params.code && !a.demoMe).flatMap((a) => a.facts.filter((f) => f.visible).map((f) => f.label)));
  try {
    res.json(await onboard(name, history.slice(-24), facts ?? [], [...known], req.body.edit === "fill" ? "fill" : req.body.edit === true, Array.isArray(req.body.skipped) ? req.body.skipped : [], Array.isArray(req.body.off) ? req.body.off : []));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "No he podido responder. Inténtalo otra vez." });
  }
});

// Devuelve el perfil de demo a como venía, sin tocar al resto de la sala.
app.post("/api/events/:code/restore-demo-me", (req, res) => {
  const orig = seedMe(req.params.code);
  const i = db.attendees.findIndex((a) => a.id === orig?.id);
  if (!orig || i < 0) return res.status(404).json({ error: "Este evento no tiene perfil de demo" });
  db.attendees[i] = orig;
  save();
  res.json(publicView(orig));
});

app.post("/api/reset-demo", (_req, res) => {
  fs.copyFileSync(SEED, DB);
  db = load();
  res.json({ ok: true });
});

if (process.env.NODE_ENV === "production") {
  const dist = path.join(here, "..", "dist");
  app.use(express.static(dist));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

const port = Number(process.env.PORT ?? 8787);
app.listen(port, () => console.log(`Coincide API en http://localhost:${port} · Claude: ${claudeEnabled() ? "sí" : "no (modo reglas)"}`));
