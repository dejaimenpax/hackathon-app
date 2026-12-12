import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomUUID } from "node:crypto";
import type { Attendee, Consent, EventInfo, Intent, MatchView, Pro, Why } from "../src/lib/types.ts";
import { claudeEnabled, extractFacts, MODEL, onboardTurn, usage, writeWhy, type Turn } from "./claude.ts";
import { ask, type AskTurn } from "./ask.ts";
import { buildCtx, isMatch, norm, pair, rank, type Relation } from "./encaje.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const SEED = path.join(here, "data", "seed.json");
const DB = path.join(here, "data", "db.json");

interface Meeting { a: string; b: string; at: string; eventCode: string }
interface Db {
  seedVersion: number;
  events: Record<string, EventInfo>;
  attendees: Attendee[];
  /** Inscritos en Luma que aún no han hecho el onboarding. */
  guests: Record<string, { id: string; name: string; ciudad: string }[]>;
  /** Perfiles del kit que se pueden "importar de LinkedIn" en la demo. */
  importable: Record<string, { name: string; ciudad: string; pro: Pro }>;
  relations: Relation[];
  names: Record<string, string>;
  companies: Record<string, { nombre: string; area: string }>;
  meetings: Meeting[];
  /** Textos de Claude ya generados: la demo no paga dos veces lo mismo. */
  cache: Record<string, Why>;
}

function load(): Db {
  // Si los datos de demo cambian (seedVersion), la base local se regenera desde seed.json.
  const seed = JSON.parse(fs.readFileSync(SEED, "utf8"));
  if (fs.existsSync(DB)) {
    const cur = JSON.parse(fs.readFileSync(DB, "utf8"));
    if (cur.seedVersion === seed.seedVersion) return cur;
  }
  fs.writeFileSync(DB, JSON.stringify(seed));
  return seed;
}
let db = load();
const save = () => fs.writeFileSync(DB, JSON.stringify(db));
const companyList = () => Object.entries(db.companies).map(([id, c]) => ({ id, nombre: c.nombre }));

const ALL: Consent = { linkedin: true, luma: true, chat: true, personal: true };
const consentOf = (a: Attendee) => a.consent ?? ALL;

/** Lo que ve otro asistente: solo lo que la persona ha compartido. Nunca el código de encuentro. */
function publicView(a: Attendee): Attendee {
  const c = consentOf(a);
  return {
    id: a.id, eventCode: a.eventCode, name: a.name, photo: a.photo, seed: a.seed, consent: c,
    facts: c.personal ? a.facts.filter((f) => f.visible) : [],
    pro: c.linkedin && a.pro ? { ...a.pro, kitId: undefined } : undefined,
    intent: c.chat ? a.intent : undefined,
    luma: c.luma ? a.luma : undefined,
    findHint: a.findHint,
    points: pointsOf(a.id),
  };
}
/** Mi perfil completo (incluye mi código para enseñarlo). */
const privateView = (a: Attendee): Attendee => ({ ...a, points: pointsOf(a.id) });

const pointsOf = (id: string) => db.meetings.filter((m) => m.a === id || m.b === id).length * 10;
const metWith = (id: string) => new Set(db.meetings.flatMap((m) => (m.a === id ? [m.b] : m.b === id ? [m.a] : [])));
/** La sala: quien ha hecho el onboarding. El perfil de demo solo aparece si es el tuyo. */
const room = (code: string, meId?: string) => db.attendees.filter((a) => a.eventCode === code && (!a.demoMe || a.id === meId));
const pin = () => String(Math.floor(1000 + Math.random() * 9000));
const ctx = () => buildCtx(db.relations, db.names, db.companies, db.attendees);

const app = express();
app.use(express.json({ limit: "4mb" }));

app.get("/api/health", (_req, res) => res.json({ ok: true, claude: claudeEnabled(), model: MODEL, usage }));

app.get("/api/events/:code", (req, res) => {
  const ev = db.events[req.params.code];
  if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
  const meId = typeof req.query.me === "string" ? req.query.me : undefined;
  res.json({ event: ev, attendees: room(ev.code, meId).map(publicView) });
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

/** Solo para presentar: el código de un asistente de demo (seed), porque no tenemos su móvil. */
app.get("/api/demo/pin/:id", (req, res) => {
  const a = db.attendees.find((x) => x.id === req.params.id && x.seed);
  if (!a) return res.status(404).json({ error: "Solo para asistentes de demo" });
  res.json({ meetCode: a.meetCode });
});

/** Perfil de demo precargado (red de seguridad para la presentación). */
app.get("/api/events/:code/demo-me", (req, res) => {
  const me = db.attendees.find((a) => a.demoMe && a.eventCode === req.params.code);
  if (!me) return res.status(404).json({ error: "Este evento no tiene perfil de demo" });
  res.json(privateView(me));
});

// Crear o actualizar mi perfil en un evento. Solo se guarda lo que la persona comparte.
app.put("/api/events/:code/attendees{/:id}", (req, res) => {
  const ev = db.events[req.params.code];
  if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
  const b = req.body as Partial<Attendee>;
  if (!b.name?.trim()) return res.status(400).json({ error: "Falta el nombre" });
  const consent = { ...ALL, ...b.consent };
  let id = req.params.id;
  const prev = id ? db.attendees.find((a) => a.id === id && a.eventCode === ev.code) : undefined;
  // Si vuelve a hacer el onboarding con el mismo LinkedIn, sustituye su perfil anterior (no duplica).
  if (!prev && b.pro?.kitId) {
    const same = db.attendees.find((a) => !a.seed && !a.demoMe && a.eventCode === ev.code && a.pro?.kitId === b.pro!.kitId);
    if (same) id = same.id;
  }
  id ??= randomUUID();
  const old = db.attendees.find((a) => a.id === id);
  const me: Attendee = {
    id, eventCode: ev.code, name: b.name.trim(), photo: b.photo ?? "", consent,
    facts: consent.personal ? b.facts ?? [] : [],
    pro: consent.linkedin ? b.pro : undefined,
    intent: consent.chat ? b.intent : undefined,
    luma: consent.luma ? b.luma : undefined,
    findHint: b.findHint?.trim() || undefined,
    meetCode: old?.meetCode ?? pin(),
    seed: old?.seed, demoMe: old?.demoMe,
  };
  const i = db.attendees.findIndex((a) => a.id === id);
  if (i >= 0) db.attendees[i] = me; else db.attendees.push(me);
  save();
  res.json(privateView(me));
});

/** "Importar de LinkedIn". En la demo no se lee LinkedIn: la URL se resuelve a un perfil del kit. */
app.post("/api/linkedin", (req, res) => {
  const url = String(req.body?.url ?? "").trim();
  if (!/linkedin\.com\/in\/[^/?#\s]+/i.test(url)) return res.status(400).json({ error: "Pega la URL de tu perfil, tipo linkedin.com/in/tu-nombre" });
  const slug = norm(decodeURIComponent(url.match(/linkedin\.com\/in\/([^/?#\s]+)/i)![1])).replace(/[^a-z0-9]/g, "");
  const entries = Object.entries(db.importable);
  const hit = entries.find(([kid]) => slug === kid.toLowerCase()) ?? entries.find(([, p]) => slug.startsWith(norm(p.name).replace(/[^a-z0-9]/g, "")))
    ?? entries.find(([kid]) => kid === "R017")!;
  const [kitId, p] = hit;
  res.json({ kitId, name: p.name, ciudad: p.ciudad, pro: { ...p.pro, kitId } });
});

app.post("/api/onboard", async (req, res) => {
  const { name, pro, transcript, adaptiveAsked, code } = req.body as { name: string; pro?: Pro | null; transcript: Turn[]; adaptiveAsked: number; code?: string };
  if (!transcript?.length) return res.status(400).json({ error: "Falta la conversación" });
  const seen = new Set<string>();
  const known = room(code ?? "nova-claude").flatMap((a) => a.facts).filter((f) => !seen.has(f.label) && seen.add(f.label)).map((f) => ({ label: f.label, category: f.category }));
  res.json(await onboardTurn({ name: name || "Asistente", pro: pro ?? null, transcript, adaptiveAsked: adaptiveAsked ?? 0, known, companies: companyList() }));
});

app.post("/api/extract", async (req, res) => {
  const { text, known } = req.body as { text: string; known?: string[] };
  if (!text?.trim()) return res.json({ facts: [], via: "none" });
  res.json(await extractFacts(text, known ?? []));
});

app.get("/api/events/:code/matches/:meId", (req, res) => {
  const me = db.attendees.find((a) => a.id === req.params.meId && a.eventCode === req.params.code);
  if (!me) return res.status(404).json({ error: "No te encuentro en este evento" });
  const matches = rank(me, room(req.params.code, me.id), ctx(), metWith(me.id));
  res.json({ matches, points: pointsOf(me.id), met: matches.filter((m) => m.met).length });
});

app.post("/api/events/:code/why", async (req, res) => {
  const { meId, otherId } = req.body as { meId: string; otherId: string };
  const me = db.attendees.find((a) => a.id === meId), other = db.attendees.find((a) => a.id === otherId);
  if (!me || !other) return res.status(404).json({ error: "No encuentro a esa persona" });
  const m: MatchView = pair(me, other, ctx());
  const input = {
    meName: me.name, otherName: other.name,
    reasons: m.reasons.slice(0, 3).map((r) => r.texto), reverse: m.reverse.slice(0, 2).map((r) => r.texto),
    shared: m.shared.slice(0, 2).map((s) => s.text),
    contestar: consentOf(other).chat ? other.intent?.queLeHaceContestar : undefined,
  };
  const key = createHash("sha1").update(JSON.stringify(input)).digest("hex");
  const hit = db.cache[key];
  if (hit && (hit.via === "claude" || !claudeEnabled())) return res.json(hit);
  const out = await writeWhy(input);
  if (out.via === "claude") { db.cache[key] = out; save(); }
  res.json(out);
});

/** Confirmar un encuentro con el código de 4 cifras que enseña la otra persona. */
app.post("/api/events/:code/meet", (req, res) => {
  const { meId, otherId, code } = req.body as { meId: string; otherId: string; code: string };
  const me = db.attendees.find((a) => a.id === meId), other = db.attendees.find((a) => a.id === otherId);
  if (!me || !other || me.id === other.id) return res.status(404).json({ error: "No encuentro a esa persona" });
  if (String(code).trim() !== other.meetCode) return res.status(400).json({ error: `Ese no es el código de ${other.name.split(" ")[0]}` });
  if (!db.meetings.some((m) => (m.a === me.id && m.b === other.id) || (m.a === other.id && m.b === me.id))) {
    db.meetings.push({ a: me.id, b: other.id, at: new Date().toISOString(), eventCode: req.params.code });
    save();
  }
  res.json({ ok: true, points: pointsOf(me.id), otherPoints: pointsOf(other.id) });
});

/** Métricas del organizador: todo calculado sobre la sala y siempre con su denominador. */
app.get("/api/events/:code/stats", (req, res) => {
  const code = req.params.code;
  const people = room(code);
  const n = people.length;
  const guests = db.guests[code]?.length ?? 0;
  const c = ctx();
  const pairs = new Map<string, { pro: boolean; personal: boolean }>();
  for (const a of people) {
    for (const m of rank(a, people, c).filter(isMatch).slice(0, 5)) {
      const k = [a.id, m.id].sort().join("|");
      const prev = pairs.get(k);
      pairs.set(k, { pro: (prev?.pro ?? false) || m.reasons.length > 0, personal: (prev?.personal ?? false) || m.shared.length > 0 });
    }
  }
  const proposed = [...pairs.values()];
  const meetings = db.meetings.filter((m) => m.eventCode === code);
  const chat = people.filter((a) => consentOf(a).chat && a.intent);
  const count = (lists: string[][]) => {
    const m = new Map<string, number>();
    for (const l of lists) for (const x of new Set(l)) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m].map(([label, k]) => ({ label, n: k })).sort((x, y) => y.n - x.n);
  };
  const consent = (k: keyof Consent) => people.filter((a) => consentOf(a)[k]).length;
  res.json({
    registered: n + guests,
    onboarded: n,
    consent: { linkedin: consent("linkedin"), luma: consent("luma"), chat: consent("chat"), personal: consent("personal") },
    proposed: proposed.length,
    proposedBoth: proposed.filter((p) => p.pro && p.personal).length,
    proposedPro: proposed.filter((p) => p.pro).length,
    proposedPersonal: proposed.filter((p) => p.personal).length,
    meetings: meetings.length,
    peopleMet: new Set(meetings.flatMap((m) => [m.a, m.b])).size,
    chatShared: chat.length,
    seeking: count(chat.map((a) => (a.intent as Intent).objetivos)).slice(0, 6),
    offering: count(chat.map((a) => (a.intent as Intent).puedeAyudar)).slice(0, 6),
    hiring: chat.filter((a) => a.intent!.contratando.startsWith("Sí")).length,
  });
});

app.post("/api/events/:code/ask", async (req, res) => {
  const { meId, history } = req.body as { meId: string; history: AskTurn[] };
  const all = room(req.params.code, meId);
  const me = all.find((a) => a.id === meId);
  if (!me) return res.status(404).json({ error: "No te encuentro en este evento" });
  try {
    const out = await ask(me, all.filter((a) => a.id !== meId).map(publicView), history ?? []);
    res.json(out);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "No he podido buscar ahora mismo" });
  }
});

app.post("/api/reset-demo", (_req, res) => {
  // Vuelve al estado inicial, pero conserva los textos de Claude ya pagados.
  const cache = db.cache;
  fs.copyFileSync(SEED, DB);
  db = load();
  db.cache = { ...db.cache, ...cache };
  save();
  res.json({ ok: true });
});

if (process.env.NODE_ENV === "production") {
  const dist = path.join(here, "..", "dist");
  app.use(express.static(dist));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

const port = Number(process.env.PORT ?? 8787);
app.listen(port, () => console.log(`Coincide API en http://localhost:${port} · Claude: ${claudeEnabled() ? MODEL : "no (modo reglas)"}`));
