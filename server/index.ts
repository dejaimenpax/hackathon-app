import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import type { Attendee, EventInfo, Fact } from "../src/lib/types.ts";
import { claudeEnabled, extractFacts, icebreaker } from "./claude.ts";
import { ask, type AskTurn } from "./ask.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const SEED = path.join(here, "data", "seed.json");
const DB = path.join(here, "data", "db.json");

interface Db {
  events: Record<string, EventInfo>;
  attendees: Attendee[];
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
const publicView = ({ work: _w, ...a }: Attendee): Attendee => ({ ...a, facts: a.facts.filter((f) => f.visible) });

const app = express();
app.use(express.json({ limit: "4mb" }));

app.get("/api/health", (_req, res) => res.json({ ok: true, claude: claudeEnabled() }));

app.get("/api/events/:code", (req, res) => {
  const ev = db.events[req.params.code];
  if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
  const attendees = db.attendees.filter((a) => a.eventCode === ev.code).map(publicView);
  res.json({ event: ev, attendees });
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
  const { name, photo, facts } = req.body as { name: string; photo: string; facts: Fact[] };
  if (!name?.trim()) return res.status(400).json({ error: "Falta el nombre" });
  const id = req.params.id ?? randomUUID();
  const me: Attendee = { id, eventCode: ev.code, name: name.trim(), photo: photo ?? "", facts: facts ?? [] };
  const i = db.attendees.findIndex((a) => a.id === id && a.eventCode === ev.code);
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
