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
import { extractNote, FOLLOW_VERSION, FUTURE_EVENTS, goesTo, writeFollowup, type Commitment, type FollowInput, type Followup, type NoteExtract } from "./after.ts";
import { buildCtx, isMatch, norm, pair, rank, type Relation } from "./encaje.ts";
import { buildMap, simulateMeetings, type Meeting } from "./sala.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const SEED = path.join(here, "data", "seed.json");
const DB = path.join(here, "data", "db.json");

/** Nota privada tras un encuentro: solo la ve quien la escribió (author). */
interface Note { eventCode: string; author: string; other: string; text: string; resumen: string; temas: string[]; compromisos: Commitment[]; via: "claude" | "reglas"; at: string }
/** Seguimiento enviado: por el chat de Coincide (real) o por LinkedIn o email (simulado en la demo). */
interface FollowSent { eventCode: string; from: string; to: string; channel: "chat" | "LinkedIn" | "email" | "copiado"; at: string }
/** Respuesta de un toque a "¿Te sirvió conocer a X?". */
interface Rating { eventCode: string; from: string; to: string; value: "si" | "algo" | "no"; at: string }
interface Reminder { eventCode: string; from: string; to: string; dueAt: string }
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
  /* Después del evento */
  notes?: Note[];
  followSent?: FollowSent[];
  ratings?: Rating[];
  reminders?: Reminder[];
  /** Extracciones de notas y mensajes de seguimiento ya generados (se conservan al reiniciar la demo). */
  noteCache?: Record<string, NoteExtract>;
  followCache?: Record<string, Followup>;
}

function load(): Db {
  // Si los datos de demo cambian (seedVersion), la base local se regenera desde seed.json,
  // pero conserva los textos de Claude ya generados (no se vuelven a pagar).
  const seed = JSON.parse(fs.readFileSync(SEED, "utf8"));
  if (fs.existsSync(DB)) {
    const cur = JSON.parse(fs.readFileSync(DB, "utf8"));
    if (cur.seedVersion === seed.seedVersion) return cur;
    for (const k of ["cache", "chatCache", "noteCache", "followCache"] as const) if (cur[k]) seed[k] = { ...seed[k], ...cur[k] };
  }
  fs.writeFileSync(DB, JSON.stringify(seed));
  return seed;
}
let db = load();
db.messages ??= [];
db.reads ??= {};
db.chatCache ??= {};
const initAfter = () => { db.notes ??= []; db.followSent ??= []; db.ratings ??= []; db.reminders ??= []; db.noteCache ??= {}; db.followCache ??= {}; };
initAfter();
const save = () => fs.writeFileSync(DB, JSON.stringify(db));
const ctx = () => buildCtx(db.relations, db.names, db.companies, db.attendees);
/** Encuentros simulados entre invitados del seed (para el mapa de la sala). Forman parte del estado inicial de la demo. */
function seedSimulated() {
  if (db.meetings.some((m) => m.simulated)) return;
  for (const code of Object.keys(db.events)) {
    const people = db.attendees.filter((a) => a.eventCode === code);
    if (people.some((a) => a.seed)) db.meetings.unshift(...simulateMeetings(people, ctx(), code));
  }
  save();
}
seedSimulated();
const companyList = () => Object.entries(db.companies).map(([id, c]) => ({ id, nombre: c.nombre }));

const ALL: Consent = { linkedin: true, luma: true, chat: true, personal: true, messages: true, mapName: false };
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
/** La sala que ve el organizador: la persona de demo cuenta en cuanto tiene algún encuentro (es quien presenta). */
const hostRoom = (code: string) => db.attendees.filter((a) => a.eventCode === code && (!a.demoMe || db.meetings.some((m) => m.eventCode === code && (m.a === a.id || m.b === a.id))));
const pin = () => String(Math.floor(1000 + Math.random() * 9000));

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
  const people = hostRoom(code);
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
  const live = meetings.filter((m) => !m.simulated);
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
    // Encuentros: los confirmados en directo y los simulados del seed (marcados). "Después del evento" solo usa los de directo.
    meetings: meetings.length,
    meetingsSimulated: meetings.length - live.length,
    peopleMet: new Set(meetings.flatMap((m) => [m.a, m.b])).size,
    live: { meetings: live.length, peopleMet: new Set(live.flatMap((m) => [m.a, m.b])).size },
    chatShared: chat.length,
    seeking: count(chat.map((a) => (a.intent as Intent).objetivos)).slice(0, 6),
    offering: count(chat.map((a) => (a.intent as Intent).puedeAyudar)).slice(0, 6),
    hiring: chat.filter((a) => a.intent!.contratando.startsWith("Sí")).length,
    // Mensajes: solo cuántas conversaciones y cuánta gente escribe. Nunca el contenido.
    conversations: new Set(msgsIn(code).map((m) => pairKey(m.from, m.to))).size,
    peopleWriting: new Set(msgsIn(code).map((m) => m.from)).size,
    // Después del evento: solo recuentos. Nunca el texto de las notas ni de los mensajes.
    after: afterStats(code, live.length),
  });
});

function afterStats(code: string, meetings: number) {
  const notes = db.notes!.filter((n) => n.eventCode === code);
  const commits = notes.flatMap((n) => n.compromisos);
  const sent = db.followSent!.filter((f) => f.eventCode === code);
  const ratings = db.ratings!.filter((r) => r.eventCode === code);
  const by = (v: Rating["value"]) => ratings.filter((r) => r.value === v).length;
  return {
    notes: notes.length,
    notePeople: new Set(notes.map((n) => n.author)).size,
    commitments: commits.length,
    commitmentsDone: commits.filter((c) => c.done).length,
    followups: new Set(sent.map((f) => `${f.from}|${f.to}`)).size,
    followupsChat: new Set(sent.filter((f) => f.channel === "chat").map((f) => `${f.from}|${f.to}`)).size,
    reminders: db.reminders!.filter((r) => r.eventCode === code).length,
    ratings: { n: ratings.length, possible: meetings * 2, si: by("si"), algo: by("algo"), no: by("no") },
  };
}

/** La sala, antes y ahora: mapa de relaciones para el organizador. Sin ids reales, sin nombres salvo permiso, sin notas ni mensajes. */
app.get("/api/events/:code/map", (req, res) => {
  const code = req.params.code;
  if (!db.events[code]) return res.status(404).json({ error: "Evento no encontrado" });
  res.json(buildMap({
    people: hostRoom(code), guests: db.guests[code] ?? [], relations: db.relations, consentOf,
    meetings: db.meetings.filter((m) => m.eventCode === code),
  }));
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
  const cache = db.cache, chatCache = db.chatCache, noteCache = db.noteCache, followCache = db.followCache;
  fs.copyFileSync(SEED, DB);
  db = load();
  db.cache = { ...db.cache, ...cache };
  db.messages = [];
  db.reads = {};
  db.chatCache = { ...chatCache };
  db.notes = []; db.followSent = []; db.ratings = []; db.reminders = [];
  db.noteCache = { ...noteCache }; db.followCache = { ...followCache };
  typing.clear();
  epoch++;
  seedSimulated(); // los encuentros simulados del mapa de la sala son parte del estado inicial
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
  const text = String(req.body?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 800);
  if (!text) return res.status(400).json({ error: "Escribe algo" });
  const ok = canWrite(me, other);
  if (!ok.ok) return res.status(403).json({ error: ok.why });
  res.json(postMessage(code, me, other, text));
});

function postMessage(code: string, me: Attendee, other: Attendee, text: string) {
  const msg: ChatMessage = { id: randomUUID(), eventCode: code, from: me.id, to: other.id, text, at: new Date().toISOString() };
  db.messages!.push(msg);
  save();
  // En la demo solo hay un humano: los invitados del seed contestan interpretados (Claude o reglas).
  if (other.seed) simulateReply(code, other, me);
  return msg;
}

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
    // Tras el seguimiento por el chat, la conversación ya es de después del evento.
    after: db.followSent!.some((f) => f.from === me.id && f.to === other.id && f.channel === "chat"),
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

/* ---------- Después del evento: notas, seguimiento, "volvéis a coincidir" ---------- */

const meetingOf = (code: string, a: string, b: string) => db.meetings.find((m) => m.eventCode === code && ((m.a === a && m.b === b) || (m.a === b && m.b === a)));
const noteOf = (code: string, author: string, other: string) => db.notes!.find((n) => n.eventCode === code && n.author === author && n.other === other);
/** Canal fuera de Coincide que la otra persona ha compartido: su LinkedIn o el email de su inscripción en Luma. */
const channelOf = (other: Attendee): "LinkedIn" | "email" | null => {
  const c = consentOf(other);
  return c.linkedin && other.pro ? "LinkedIn" : c.luma ? "email" : null;
};
const sha = (x: unknown) => createHash("sha1").update(JSON.stringify(x)).digest("hex");
const followKey = (input: FollowInput) => sha({ v: FOLLOW_VERSION, ...input });
/** La persona de demo tiene sus eventos futuros fijos aunque rehaga el onboarding con el mismo LinkedIn. */
const futureId = (a: Attendee) => (a.demoMe || a.pro?.kitId === "R017" ? "demo-natalia" : a.id);

function followInput(me: Attendee, other: Attendee, channel: FollowInput["channel"]): FollowInput {
  const n = noteOf(me.eventCode, me.id, other.id);
  const v = publicView(other);
  const p = pair(me, other, ctx());
  return {
    meName: me.name, otherName: other.name, channel,
    resumen: n?.resumen, temas: n?.temas ?? [],
    mine: n?.compromisos.filter((c) => c.owner === "me" && !c.done).map((c) => c.texto) ?? [],
    theirs: n?.compromisos.filter((c) => c.owner === "other" && !c.done).map((c) => c.texto) ?? [],
    contestar: v.intent?.queLeHaceContestar, shared: p.shared.slice(0, 2).map((s) => s.text), busca: v.intent?.busca,
  };
}

/** Guarda la nota del encuentro y extrae resumen, temas y compromisos (Claude o reglas). Privada: solo la ve su autor. */
async function saveNote(code: string, me: Attendee, other: Attendee, text: string, at = new Date().toISOString()) {
  const key = sha({ t: text, me: me.name, o: other.name });
  const hit = db.noteCache![key];
  const ex = hit && claudeEnabled() ? hit : await extractNote(text, me.name, other.name);
  if (ex.via === "claude") db.noteCache![key] = ex;
  const prev = noteOf(code, me.id, other.id);
  const note: Note = {
    eventCode: code, author: me.id, other: other.id, text, resumen: ex.resumen, temas: ex.temas, via: ex.via, at: prev?.at ?? at,
    compromisos: ex.compromisos.map((c, i) => {
      const was = prev?.compromisos.find((x) => x.texto === c.texto);
      return { id: `c${i}-${key.slice(0, 6)}`, texto: c.texto, owner: c.owner, done: was?.done ?? false, doneAt: was?.doneAt };
    }),
  };
  db.notes = db.notes!.filter((n) => n !== prev);
  db.notes.push(note);
  save();
  return note;
}

app.post("/api/events/:code/notes", async (req, res) => {
  const { code } = req.params;
  const { meId, otherId } = req.body as { meId: string; otherId: string };
  const text = String(req.body?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 2000);
  const me = db.attendees.find((a) => a.id === meId && a.eventCode === code), other = db.attendees.find((a) => a.id === otherId && a.eventCode === code);
  if (!me || !other) return res.status(404).json({ error: "No encuentro a esa persona" });
  if (!meetingOf(code, me.id, other.id)) return res.status(400).json({ error: "Primero confirmad el encuentro" });
  if (!text) return res.status(400).json({ error: "Cuéntame algo de lo que hablasteis" });
  res.json(await saveNote(code, me, other, text));
});

app.post("/api/events/:code/notes/:meId/:otherId/commitments/:cid", (req, res) => {
  const { code, meId, otherId, cid } = req.params;
  const c = noteOf(code, meId, otherId)?.compromisos.find((x) => x.id === cid);
  if (!c) return res.status(404).json({ error: "No encuentro ese compromiso" });
  c.done = req.body?.done !== false;
  c.doneAt = c.done ? new Date().toISOString() : undefined;
  save();
  res.json(c);
});

/** La pantalla del día siguiente: tus encuentros con tu nota, compromisos, seguimiento y eventos futuros en común. */
app.get("/api/events/:code/after/:meId", (req, res) => {
  const { code } = req.params;
  const me = db.attendees.find((a) => a.id === req.params.meId && a.eventCode === code);
  if (!me) return res.status(404).json({ error: "No te encuentro en este evento" });
  const myFuture = FUTURE_EVENTS.filter((e) => goesTo(futureId(me), e));
  const meetings = db.meetings
    .filter((m) => m.eventCode === code && (m.a === me.id || m.b === me.id))
    .sort((x, y) => x.at.localeCompare(y.at))
    .flatMap((m) => {
      const other = db.attendees.find((a) => a.id === (m.a === me.id ? m.b : m.a));
      if (!other) return [];
      const channel = channelOf(other);
      const note = noteOf(code, me.id, other.id);
      const sent = db.followSent!.filter((f) => f.eventCode === code && f.from === me.id && f.to === other.id).map((f) => f.channel);
      // Si el mensaje ya está generado para el estado actual de la nota, viene directo (no se vuelve a pagar).
      const cached = claudeEnabled() ? db.followCache![followKey(followInput(me, other, channel ?? "chat"))] : undefined;
      return [{
        other: publicView(other), at: m.at, note: note ?? null, channel, sent,
        followup: cached ?? null,
        rating: db.ratings!.find((r) => r.eventCode === code && r.from === me.id && r.to === other.id)?.value ?? null,
        reminder: db.reminders!.find((r) => r.eventCode === code && r.from === me.id && r.to === other.id)?.dueAt ?? null,
        together: myFuture.filter((e) => goesTo(futureId(other), e)),
        canChat: canWrite(me, other).ok,
        novaMember: !!other.seed,
      }];
    });
  res.json({ event: db.events[code], meetings, future: myFuture });
});

/** Redacta (o devuelve de caché) el mensaje de seguimiento para el canal que la otra persona ha compartido. */
app.post("/api/events/:code/followup", async (req, res) => {
  const { code } = req.params;
  const { meId, otherId } = req.body as { meId: string; otherId: string };
  const me = db.attendees.find((a) => a.id === meId && a.eventCode === code), other = db.attendees.find((a) => a.id === otherId && a.eventCode === code);
  if (!me || !other || !meetingOf(code, me.id, other.id)) return res.status(404).json({ error: "No encuentro ese encuentro" });
  const input = followInput(me, other, channelOf(other) ?? "chat");
  const key = followKey(input);
  const hit = db.followCache![key];
  if (hit && claudeEnabled()) return res.json(hit); // con Claude apagado se enseña el respaldo
  const out = await writeFollowup(input);
  if (out.via === "claude") { db.followCache![key] = out; save(); }
  res.json(out);
});

/** Enviar el seguimiento. Por el chat de Coincide es real; por LinkedIn o email, en la demo se simula (y la interfaz lo dice). */
app.post("/api/events/:code/followup/send", (req, res) => {
  const { code } = req.params;
  const { meId, otherId, channel } = req.body as { meId: string; otherId: string; channel: FollowSent["channel"] };
  const text = String(req.body?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 800);
  const me = db.attendees.find((a) => a.id === meId && a.eventCode === code), other = db.attendees.find((a) => a.id === otherId && a.eventCode === code);
  if (!me || !other || !meetingOf(code, me.id, other.id)) return res.status(404).json({ error: "No encuentro ese encuentro" });
  if (!["chat", "LinkedIn", "email", "copiado"].includes(channel)) return res.status(400).json({ error: "Canal desconocido" });
  if (channel === "chat") {
    if (!text) return res.status(400).json({ error: "El mensaje está vacío" });
    const ok = canWrite(me, other);
    if (!ok.ok) return res.status(403).json({ error: ok.why });
    // Se apunta antes de enviar: así la respuesta simulada ya sabe que es el seguimiento del día siguiente.
    db.followSent!.push({ eventCode: code, from: me.id, to: other.id, channel, at: new Date().toISOString() });
    postMessage(code, me, other, text);
  } else {
    db.followSent!.push({ eventCode: code, from: me.id, to: other.id, channel, at: new Date().toISOString() });
    save();
  }
  res.json({ ok: true, simulated: channel === "LinkedIn" || channel === "email" });
});

app.post("/api/events/:code/rating", (req, res) => {
  const { code } = req.params;
  const { meId, otherId, value } = req.body as { meId: string; otherId: string; value: Rating["value"] };
  if (!meetingOf(code, meId, otherId) || !["si", "algo", "no"].includes(value)) return res.status(400).json({ error: "No se ha podido guardar" });
  db.ratings = db.ratings!.filter((r) => !(r.eventCode === code && r.from === meId && r.to === otherId));
  db.ratings.push({ eventCode: code, from: meId, to: otherId, value, at: new Date().toISOString() });
  save();
  res.json({ ok: true });
});

/** Recordatorio único a 60 días, solo si quedan compromisos pendientes. */
app.post("/api/events/:code/reminder", (req, res) => {
  const { code } = req.params;
  const { meId, otherId, on } = req.body as { meId: string; otherId: string; on: boolean };
  const pending = noteOf(code, meId, otherId)?.compromisos.some((c) => !c.done);
  db.reminders = db.reminders!.filter((r) => !(r.eventCode === code && r.from === meId && r.to === otherId));
  if (on) {
    if (!pending) return res.status(400).json({ error: "No quedan compromisos pendientes" });
    db.reminders.push({ eventCode: code, from: meId, to: otherId, dueAt: new Date(Date.now() + 60 * 864e5).toISOString() });
  }
  save();
  res.json({ ok: true });
});

/* ---------- Demo: pasar al día siguiente ---------- */

const PRELOAD: { id: string; time: string; note?: string; chat?: [boolean, string][] }[] = [
  {
    id: "R037", time: "18:40",
    note: "Hemos hablado de la serie A de Cendivia y de si a Carla le compensa hacer el MBA. Le paso el contacto de Marta, la socia del fondo que lideró nuestra semilla, que hizo el MBA y se lo puede contar. Le mando el deck de la serie A. Carla me revisa el deck con ojos de fondo y me presenta a una compañera suya que estuvo en venture. Y quedamos en jugar al pádel cuando vaya a Barcelona.",
    chat: [[true, "¿En qué sala estás?"], [false, "Estoy junto a la mesa del café, con un blazer azul marino. ¿Te acercas?"], [true, "Te veo en 5 minutos"]],
  },
  { id: "R183", time: "19:15", note: "Hablamos del puesto de head of sales para España y del Mutua Madrid Open. Le mando la descripción del puesto. Camille me pasa su CV actualizado." },
  { id: "R171", time: "19:50" },
];
/** Lo de hoy pasa a ayer (misma hora). Idempotente en el mismo día. */
function shiftToYesterday(code: string) {
  const today = new Date().toDateString();
  const back = (iso: string) => (new Date(iso).toDateString() === today ? new Date(new Date(iso).getTime() - 864e5).toISOString() : iso);
  for (const m of db.meetings) if (m.eventCode === code) m.at = back(m.at);
  for (const n of db.notes!) if (n.eventCode === code) n.at = back(n.at);
  for (const m of db.messages!) if (m.eventCode === code) m.at = back(m.at);
}
const yesterdayAt = (hhmm: string) => {
  const d = new Date(Date.now() - 864e5);
  const [h, mi] = hhmm.split(":").map(Number);
  d.setHours(h, mi, 0, 0);
  return d;
};

/** Pasa la demo al día siguiente. Con preload, deja además a la persona de demo con tres encuentros de ayer (Carla V. con su nota). */
app.post("/api/demo/next-day", async (req, res) => {
  const code = String(req.body?.code ?? "nova-claude");
  const me = db.attendees.find((a) => a.demoMe && a.eventCode === code);
  if (!me) return res.status(404).json({ error: "Este evento no tiene perfil de demo" });
  shiftToYesterday(code);
  if (req.body?.preload) {
    for (const p of PRELOAD) {
      const other = db.attendees.find((a) => a.id === p.id && a.eventCode === code);
      if (!other) continue;
      const at = yesterdayAt(p.time);
      if (!meetingOf(code, me.id, other.id)) {
        db.meetings.push({ a: me.id, b: other.id, at: at.toISOString(), eventCode: code });
        if (p.chat && !thread(code, me.id, other.id).length)
          p.chat.forEach(([mine, text], i) => db.messages!.push({
            id: randomUUID(), eventCode: code, from: mine ? me.id : other.id, to: mine ? other.id : me.id, text,
            at: new Date(at.getTime() - (8 - i * 2) * 60000).toISOString(), ...(mine ? {} : { simulated: true, via: "reglas" as const }),
          }));
        if (p.chat) (db.reads![me.id] ??= {})[other.id] = new Date(at.getTime()).toISOString();
      }
      if (p.note && !noteOf(code, me.id, other.id)) await saveNote(code, me, other, p.note, new Date(at.getTime() + 5 * 60000).toISOString());
    }
  }
  save();
  res.json({ ok: true, demoMe: privateView(me) });
});

if (process.env.NODE_ENV === "production") {
  const dist = path.join(here, "..", "dist");
  app.use(express.static(dist));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

const port = Number(process.env.PORT ?? 8787);
app.listen(port, () => console.log(`Coincide API en http://localhost:${port} · Claude: ${claudeEnabled() ? MODEL : "no (modo reglas)"}`));
