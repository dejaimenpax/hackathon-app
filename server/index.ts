import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomUUID } from "node:crypto";
import { isRecommended, RECO, type Attendee, type ChatMessage, type Consent, type EventInfo, type Intent, type MatchView, type Pro, type Why } from "../src/lib/types.ts";
import { claudeEnabled, claudeKey, extractFacts, MODEL, onboardTurn, setClaudeOff, usage, writeWhy, type Turn } from "./claude.ts";
import { personaReply, type Line, type Persona, type Reply } from "./chat.ts";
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
  /** Mensajes 1 a 1 entre invitados. El organizador solo ve cuántas conversaciones hay. */
  messages?: ChatMessage[];
  /** Hasta cuándo ha leído cada persona cada conversación: lecturas[yo][otra] = fecha. */
  reads?: Record<string, Record<string, string>>;
  /** Respuestas simuladas ya generadas con Claude (se conservan al reiniciar la demo). */
  chatCache?: Record<string, Reply>;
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
db.messages ??= [];
db.reads ??= {};
db.chatCache ??= {};
const save = () => fs.writeFileSync(DB, JSON.stringify(db));
const companyList = () => Object.entries(db.companies).map(([id, c]) => ({ id, nombre: c.nombre }));

const ALL: Consent = { linkedin: true, luma: true, chat: true, personal: true, messages: true };
/** Recibir mensajes está activo salvo que la persona lo apague (los perfiles antiguos no lo traen). */
const consentOf = (a: Attendee): Consent => ({ ...ALL, ...a.consent });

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
const privateView = (a: Attendee): Attendee => ({ ...a, consent: consentOf(a), points: pointsOf(a.id) });

const pointsOf = (id: string) => db.meetings.filter((m) => m.a === id || m.b === id).length * 10;
const metWith = (id: string) => new Set(db.meetings.flatMap((m) => (m.a === id ? [m.b] : m.b === id ? [m.a] : [])));
/** La sala: quien ha hecho el onboarding. El perfil de demo solo aparece si es el tuyo. */
const room = (code: string, meId?: string) => db.attendees.filter((a) => a.eventCode === code && (!a.demoMe || a.id === meId));
const pin = () => String(Math.floor(1000 + Math.random() * 9000));
const ctx = () => buildCtx(db.relations, db.names, db.companies, db.attendees);

const app = express();
app.use(express.json({ limit: "4mb" }));

app.get("/api/health", (_req, res) => res.json({ ok: true, claude: claudeEnabled(), hasKey: claudeKey(), model: MODEL, usage }));

/** Solo para presentar: enseñar el modo respaldo sin quitar la clave. No se guarda. */
app.post("/api/demo/claude", (req, res) => {
  setClaudeOff(req.body?.off === true);
  res.json({ claude: claudeEnabled(), hasKey: claudeKey() });
});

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
  const { input, key } = whyInput(me, other);
  const hit = db.cache[key];
  if (hit && (hit.via === "claude" || !claudeEnabled())) return res.json(hit);
  const out = await writeWhy(input);
  if (out.via === "claude") { db.cache[key] = out; save(); }
  res.json(out);
});

function whyInput(me: Attendee, other: Attendee, m: MatchView = pair(me, other, ctx())) {
  const input = {
    meName: me.name, otherName: other.name,
    reasons: m.reasons.slice(0, 3).map((r) => r.texto), reverse: m.reverse.slice(0, 2).map((r) => r.texto),
    shared: m.shared.slice(0, 2).map((s) => s.text),
    contestar: consentOf(other).chat ? other.intent?.queLeHaceContestar : undefined,
  };
  return { input, key: createHash("sha1").update(JSON.stringify(input)).digest("hex") };
}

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
    // Mensajes: solo cuántas conversaciones y cuánta gente escribe. Nunca el contenido.
    conversations: new Set(msgsIn(code).map((m) => pairKey(m.from, m.to))).size,
    peopleWriting: new Set(msgsIn(code).map((m) => m.from)).size,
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
  // Vuelve al estado inicial (sin perfiles nuevos, encuentros ni mensajes), pero conserva los textos de Claude ya pagados.
  const cache = db.cache, chatCache = db.chatCache;
  fs.copyFileSync(SEED, DB);
  db = load();
  db.cache = { ...db.cache, ...cache };
  db.messages = [];
  db.reads = {};
  db.chatCache = { ...chatCache };
  typing.clear();
  epoch++;
  save();
  res.json({ ok: true });
});

/* ---------- Perfil: puntos y encuentros confirmados ---------- */

app.get("/api/events/:code/profile/:meId", (req, res) => {
  const me = db.attendees.find((a) => a.id === req.params.meId && a.eventCode === req.params.code);
  if (!me) return res.status(404).json({ error: "No te encuentro en este evento" });
  const c = ctx();
  const meetings = db.meetings
    .filter((m) => m.eventCode === req.params.code && (m.a === me.id || m.b === me.id))
    .sort((x, y) => y.at.localeCompare(x.at))
    .flatMap((m) => {
      const other = db.attendees.find((a) => a.id === (m.a === me.id ? m.b : m.a));
      if (!other) return [];
      const p = pair(me, other, c);
      // El porqué que ya se le enseñó (si Claude lo redactó); si no, el primer motivo calculado.
      const cached = db.cache[whyInput(me, other, p).key];
      const why = cached?.porque ?? p.reasons[0]?.texto ?? p.shared[0]?.text ?? "Coincidíais en el evento.";
      return [{ other: publicView(other), at: m.at, why, via: cached?.via }];
    });
  res.json({ points: pointsOf(me.id), meetings });
});

/* ---------- Mensajes 1 a 1 ---------- */

const pairKey = (a: string, b: string) => [a, b].sort().join("|");
const msgsIn = (code: string) => db.messages!.filter((m) => m.eventCode === code);
const thread = (code: string, a: string, b: string) => msgsIn(code).filter((m) => (m.from === a && m.to === b) || (m.from === b && m.to === a));
/** Conversaciones con "escribiendo…" en marcha (solo en memoria): clave evento|quien escribe|a quien. */
const typing = new Set<string>();

/** A quién te deja escribir Coincide: lo que te recomienda (como en tu sala) y con quien ya te has visto. */
function contactsOf(me: Attendee) {
  const met = metWith(me.id);
  const reco = rank(me, room(me.eventCode, me.id), ctx(), met).filter(isRecommended).slice(0, RECO.max);
  return { reco, met };
}
function canWrite(me: Attendee, other: Attendee): { ok: boolean; why?: string } {
  const name = other.name.split(" ")[0];
  if (consentOf(me).messages === false) return { ok: false, why: "Tienes apagado recibir mensajes. Actívalo en tu perfil para escribir." };
  if (consentOf(other).messages === false) return { ok: false, why: `${name} no recibe mensajes. Búscale en la sala.` };
  const { reco, met } = contactsOf(me);
  const startedByOther = thread(me.eventCode, me.id, other.id).some((m) => m.from === other.id);
  if (met.has(other.id) || reco.some((m) => m.id === other.id) || startedByOther) return { ok: true };
  return { ok: false, why: "Solo puedes escribir a quien Coincide te recomienda o a quien ya has saludado." };
}
const unreadFrom = (meId: string, otherId: string, code: string) => {
  const since = db.reads![meId]?.[otherId] ?? "";
  return thread(code, meId, otherId).filter((m) => m.from === otherId && m.at > since).length;
};

app.get("/api/events/:code/inbox/:meId", (req, res) => {
  const code = req.params.code;
  const me = db.attendees.find((a) => a.id === req.params.meId && a.eventCode === code);
  if (!me) return res.status(404).json({ error: "No te encuentro en este evento" });
  const mine = msgsIn(code).filter((m) => m.from === me.id || m.to === me.id);
  const last = new Map<string, ChatMessage>();
  for (const m of mine) last.set(m.from === me.id ? m.to : m.from, m);
  const conversations = [...last].flatMap(([id, m]) => {
    const other = db.attendees.find((a) => a.id === id);
    return other ? [{ other: publicView(other), last: m, unread: unreadFrom(me.id, id, code), typing: typing.has(`${code}|${id}|${me.id}`) }] : [];
  }).sort((x, y) => y.last.at.localeCompare(x.last.at));
  // Sugerencias para escribir: tus recomendaciones y encuentros que aceptan mensajes y con quien aún no hablas.
  const { reco, met } = contactsOf(me);
  const contacts = [...new Set([...met, ...reco.map((m) => m.id)])]
    .filter((id) => !last.has(id))
    .flatMap((id) => {
      const other = db.attendees.find((a) => a.id === id);
      if (!other || consentOf(other).messages === false) return [];
      const m = reco.find((r) => r.id === id);
      return [{ other: publicView(other), reason: m?.reasons[0]?.corto ?? m?.shared[0]?.text ?? "Ya os habéis visto", met: met.has(id) }];
    });
  res.json({ conversations, contacts, unread: conversations.reduce((s, c) => s + c.unread, 0) });
});

app.get("/api/events/:code/chat/:meId/:otherId", (req, res) => {
  const { code, meId, otherId } = req.params;
  const me = db.attendees.find((a) => a.id === meId && a.eventCode === code);
  const other = db.attendees.find((a) => a.id === otherId && a.eventCode === code);
  if (!me || !other || me.id === other.id) return res.status(404).json({ error: "No encuentro a esa persona" });
  const msgs = thread(code, me.id, other.id);
  if (req.query.read === "1" && msgs.length) {
    const at = msgs[msgs.length - 1].at;
    if ((db.reads![me.id]?.[other.id] ?? "") < at) { (db.reads![me.id] ??= {})[other.id] = at; save(); }
  }
  const p = pair(me, other, ctx());
  res.json({
    other: publicView(other),
    messages: msgs,
    typing: typing.has(`${code}|${other.id}|${me.id}`),
    allowed: canWrite(me, other),
    met: metWith(me.id).has(other.id),
    reason: p.reasons[0]?.corto ?? p.shared[0]?.text ?? null,
    simulated: !!other.seed,
  });
});

app.post("/api/events/:code/chat/:meId/:otherId", (req, res) => {
  const { code, meId, otherId } = req.params;
  const me = db.attendees.find((a) => a.id === meId && a.eventCode === code);
  const other = db.attendees.find((a) => a.id === otherId && a.eventCode === code);
  if (!me || !other || me.id === other.id) return res.status(404).json({ error: "No encuentro a esa persona" });
  const text = String(req.body?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
  if (!text) return res.status(400).json({ error: "Escribe algo" });
  const ok = canWrite(me, other);
  if (!ok.ok) return res.status(403).json({ error: ok.why });
  const msg: ChatMessage = { id: randomUUID(), eventCode: code, from: me.id, to: other.id, text, at: new Date().toISOString() };
  db.messages!.push(msg);
  save();
  // En la demo solo hay un humano: los invitados del seed contestan interpretados (Claude o reglas).
  if (other.seed) simulateReply(code, other, me);
  res.json(msg);
});

/** Lo que la persona interpretada ha compartido, igual que lo vería quien le escribe. */
function personaOf(other: Attendee, me: Attendee): Persona {
  const v = publicView(other);
  const p = pair(me, other, ctx());
  const ev = db.events[other.eventCode];
  return {
    id: other.id, name: other.name, event: ev?.name ?? "", venue: ev?.venue ?? "", otherName: me.name,
    motivos: [...p.reverse.slice(0, 2).map((r) => `A ti te aporta: ${r.corto}`), ...p.reasons.slice(0, 2).map((r) => `A ${me.name.split(" ")[0]} le aportas: ${r.corto}`), ...p.shared.slice(0, 2).map((s) => `En común: ${s.text}`)],
    facts: v.facts.map((f) => [f.label, f.year, f.detail].filter(Boolean).join(", ")),
    pro: v.pro ? `${v.pro.rol} · ${v.pro.sector}` : undefined,
    busca: v.intent ? [v.intent.objetivos.join(", "), v.intent.busca].filter(Boolean).join(". ") : undefined,
    ayuda: v.intent?.puedeAyudar,
    contestar: v.intent?.queLeHaceContestar,
    hint: v.findHint,
  };
}

let epoch = 0; // sube al reiniciar la demo: una respuesta en curso ya no se guarda
const running = new Map<string, boolean>(); // conversación -> ¿ha llegado otro mensaje mientras contestaba?
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function simulateReply(code: string, persona: Attendee, me: Attendee) {
  const k = `${code}|${persona.id}|${me.id}`;
  if (running.has(k)) { running.set(k, true); return; }
  running.set(k, false);
  const born = epoch;
  try {
    do {
      running.set(k, false);
      await wait(700); // lo lee
      typing.add(k);
      const started = Date.now();
      const lines: Line[] = thread(code, me.id, persona.id).map((m) => ({ mine: m.from === persona.id, text: m.text }));
      const p = personaOf(persona, me);
      // Misma persona, mismos datos y misma conversación: misma respuesta, sin volver a pagar.
      const key = createHash("sha1").update(JSON.stringify({ p, lines: lines.slice(-12) })).digest("hex");
      const hit = db.chatCache![key];
      const out = hit && claudeEnabled() ? hit : await personaReply(p, lines); // con Claude apagado, siempre respaldo
      if (out.via === "claude") db.chatCache![key] = out;
      await wait(Math.max(0, Math.min(1200 + out.text.length * 25, 3500) - (Date.now() - started))); // "escribiendo…"
      if (born !== epoch) break; // reiniciada la demo mientras tanto
      db.messages!.push({ id: randomUUID(), eventCode: code, from: persona.id, to: me.id, text: out.text, at: new Date().toISOString(), simulated: true, via: out.via });
      typing.delete(k);
      save();
    } while (running.get(k));
  } catch (e) {
    console.error("[chat]", e);
  } finally {
    typing.delete(k);
    running.delete(k);
  }
}

if (process.env.NODE_ENV === "production") {
  const dist = path.join(here, "..", "dist");
  app.use(express.static(dist));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

const port = Number(process.env.PORT ?? 8787);
app.listen(port, () => console.log(`Coincide API en http://localhost:${port} · Claude: ${claudeEnabled() ? MODEL : "no (modo reglas)"}`));
