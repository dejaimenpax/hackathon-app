import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import type { Attendee, Card, Category, EventInfo, Fact, Me } from "../src/lib/types.ts";
import { hintFor, matchFacts, normalize, rankAttendees, roomOf, weight, type Room } from "../src/lib/match.ts";
import { claudeEnabled, extractFacts, icebreaker } from "./claude.ts";
import { ask, type AskTurn } from "./ask.ts";
import { draftFromRegistration } from "./registration.ts";
import { bucket, can, cleanContact, contactView, type Action, type Contact, type Phase } from "../src/lib/phase.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const SEED = path.join(here, "data", "seed.json");
// DB_FILE permite levantar una segunda copia sin pisar la base de la primera.
const DB = process.env.DB_FILE ?? path.join(here, "data", "db.json");

interface Msg { from: string; text: string; at: number; simulated?: boolean }
/** Una solicitud de "Buscar". Al aceptarse se convierte en chat y, al encontrarse, en encuentro confirmado. */
interface Link {
  id: string;
  eventCode: string;
  from: string;
  to: string;
  status: "pending" | "accepted" | "declined";
  createdAt: number;
  /** El otro es un perfil de demo sin sesión abierta: acepta solo a los pocos segundos. */
  simulated?: boolean;
  acceptAt?: number;
  messages: Msg[];
  meet?: { code: string; holder: string; attempts: number; done: boolean };
  /** Fase en la que se creó: antes del evento hay como máximo una pareja por persona. */
  phase?: Phase;
  /** Quien dijo «No puedo ir»: a su pareja se le avisa. */
  droppedBy?: string;
  /** Contacto que comparte cada uno (por id). Datos personales: no se registran ni se envían a Claude. */
  contacts?: Record<string, Contact>;
}
interface Db { seedVersion?: number; events: Record<string, EventInfo>; attendees: Attendee[]; links: Link[] }

const readSeed = (): Db => JSON.parse(fs.readFileSync(SEED, "utf8"));
function load(): Db {
  // Si los datos de demo cambian (seedVersion), la base local se regenera desde seed.json.
  const seed = readSeed();
  let db = seed;
  if (fs.existsSync(DB)) {
    const cur = JSON.parse(fs.readFileSync(DB, "utf8"));
    if (cur.seedVersion === seed.seedVersion) db = cur;
  }
  db.links ??= [];
  fs.writeFileSync(DB, JSON.stringify(db, null, 2));
  return db;
}
let db = load();
const save = () => fs.writeFileSync(DB, JSON.stringify(db, null, 2));

const ONLINE_MS = 12_000;
const AUTO_ACCEPT_MS = 4_000;
const POINTS = 10;
const RAFFLE = 30;
const MAX_ATTEMPTS = 5;

const people = (code: string) => db.attendees.filter((a) => a.eventCode === code);
/** Solo cuenta quien ha aceptado y tiene algo visible. */
const ready = (a: Attendee) => !!a.seed || !!a.onboarded;
const listed = (a: Attendee) => !!a.consentAt && !a.dropped && ready(a) && !!a.name && a.facts.some((f) => f.visible);
const phaseOf = (code: string): Phase => db.events[code]?.phase ?? "antes";
const PHASE_ERR: Record<Action, string> = {
  propose: "Ahora no hay propuestas nuevas", request: "Ahora no se pueden enviar solicitudes",
  ask: "«Pregúntale a Coincide» solo funciona durante el evento", meet: "El código de encuentro solo funciona durante el evento",
  confirm: "La confirmación es antes del evento", contact: "El contacto se comparte después del evento",
  next: "El próximo evento se abre al terminar este",
};
/** El servidor hace cumplir lo que se puede hacer en cada fase, no solo la interfaz. */
function allowed(res: Response, code: string, action: Action) {
  if (can(phaseOf(code), action)) return true;
  res.status(403).json({ error: PHASE_ERR[action] });
  return false;
}
/** Antes del evento: la pareja (pendiente o aceptada) de esta persona, si la tiene. */
const pairBefore = (id: string) =>
  db.links.find((l) => l.phase === "antes" && l.status !== "declined" && (l.from === id || l.to === id));
// Próximo evento del mismo organizador: ficticio, para la demo.
const NEXT = { name: "Claude x Nova · Demo Day de primavera", date: "sábado, 20 de marzo de 2027", venue: "Oficina de Nova · Madrid", simulated: true };
const online = (a: Attendee) => !!a.lastSeen && Date.now() - a.lastSeen < ONLINE_MS;
const badges = (a: Attendee) => {
  const n = a.met?.length ?? 0;
  return [n >= 1 && "Primer encuentro", n >= 3 && "Buen conector"].filter(Boolean) as string[];
};
const roomFor = (code: string): Room => roomOf(people(code).filter(listed));
const visible = (a: Attendee) => ({ ...a, facts: a.facts.filter((f) => f.visible) });

function card(me: Attendee, other: Attendee, room = roomFor(me.eventCode)): Card {
  const top = matchFacts(me.facts, visible(other)).sort((x, y) => weight(y, room) - weight(x, room))[0];
  return { id: other.id, name: other.name, photo: other.photo, hint: top ? hintFor(top) : "Está en el evento", badges: badges(other) };
}

function privateView(a: Attendee): Me {
  const ev = db.events[a.eventCode];
  const points = a.points ?? 0;
  return {
    id: a.id, name: a.name, photo: a.photo, facts: a.facts, draft: a.draft ?? [], ready: ready(a),
    points, badges: badges(a), meetings: a.met?.length ?? 0, raffle: points >= RAFFLE, prize: ev?.prize ?? "",
  };
}

const pairOf = (l: Link, me: string) => (l.from === me ? l.to : l.from);
const linkBetween = (a: string, b: string) =>
  db.links.find((l) => l.status !== "declined" && ((l.from === a && l.to === b) || (l.from === b && l.to === a)));

const SIM_REPLY: Record<Phase, string> = {
  antes: "¿Nos vemos en el evento? Te busco en la entrada.",
  durante: "Estoy cerca de la entrada, ¿nos vemos allí?",
  despues: "¡Qué bien que coincidiéramos! A ver si repetimos.",
};

/** Avanza lo simulado: aceptaciones automáticas y la primera respuesta de un perfil de demo. */
function tick() {
  const now = Date.now();
  let changed = false;
  for (const l of db.links) {
    if (l.status === "pending" && l.simulated && now >= (l.acceptAt ?? 0)) { l.status = "accepted"; changed = true; }
    if (l.status !== "accepted" || !l.simulated || l.messages.some((m) => m.from === l.to)) continue;
    const last = l.messages.filter((m) => m.from === l.from).at(-1);
    if (last && now - last.at > 2500) {
      const them = db.attendees.find((a) => a.id === l.to);
      const me = db.attendees.find((a) => a.id === l.from);
      const shared = them && me ? matchFacts(them.facts, visible(me))[0]?.text : undefined;
      l.messages.push({
        from: l.to, at: now, simulated: true,
        text: `¡Hola! ${shared ? `Qué casualidad: ${shared.charAt(0).toLowerCase()}${shared.slice(1)}. ` : ""}${SIM_REPLY[phaseOf(l.eventCode)]}`,
      });
      changed = true;
    }
  }
  if (changed) save();
}

const app = express();
app.use(express.json({ limit: "10mb" })); // fotos y CV en PDF

type Authed = Response<unknown, { me: Attendee }>;
function auth(req: Request, res: Response, next: NextFunction) {
  const token = req.get("x-token");
  const me = token ? db.attendees.find((a) => a.token === token && a.eventCode === req.params.code) : undefined;
  if (!me) return res.status(401).json({ error: "Tu sesión ha caducado. Vuelve a entrar." });
  me.lastSeen = Date.now();
  res.locals.me = me;
  tick();
  next();
}
function myLink(req: Request, res: Authed) {
  const l = db.links.find((x) => x.id === req.params.id && x.eventCode === req.params.code);
  const me = res.locals.me;
  if (!l || (l.from !== me.id && l.to !== me.id)) { res.status(404).json({ error: "No existe esta conversación" }); return null; }
  return l;
}

app.get("/api/health", (_req, res) => res.json({ ok: true, claude: claudeEnabled() }));

// Público: solo datos del evento, cuántos hay y los perfiles de demo para la maqueta. Ningún fact.
app.get("/api/events/:code", (req, res) => {
  const ev = db.events[req.params.code];
  if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
  const all = people(ev.code);
  res.json({
    event: ev,
    count: all.filter(listed).length,
    demo: all.filter((a) => a.demoMe).map((a) => ({ id: a.id, name: a.name, photo: a.photo, registered: !!a.registration })),
  });
});

// Maqueta de inscripción: lo que rellenaron al apuntarse los perfiles de demo inscritos (ficticios).
// shortcut: sin auth porque son datos inventados de demo; nunca exponer así inscripciones reales.
app.get("/api/events/:code/demo/:id/registration", (req, res) => {
  const a = db.attendees.find((x) => x.id === req.params.id && x.eventCode === req.params.code && x.demoMe && x.registration);
  if (!a) return res.status(404).json({ error: "Ese perfil de demo no tiene inscripción" });
  res.json({ name: a.name, photo: a.photo, registration: a.registration });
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

/**
 * "Acepto y empiezo": guarda la fecha del consentimiento y devuelve el token secreto del perfil.
 * Con `as` se entra en un perfil de demo (simula la identidad que daría Luma); sin él se crea uno nuevo.
 */
app.post("/api/events/:code/session", async (req, res) => {
  const ev = db.events[req.params.code];
  if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
  if (req.body?.consent !== true) return res.status(400).json({ error: "Hace falta tu permiso" });
  const as = req.body?.as as string | undefined;
  let me = as ? db.attendees.find((a) => a.id === as && a.eventCode === ev.code && a.demoMe) : undefined;
  if (as && !me) return res.status(404).json({ error: "Ese perfil de demo no existe" });
  if (!me) {
    me = { id: randomUUID(), eventCode: ev.code, name: "", photo: "", facts: [] };
    db.attendees.push(me);
  }
  // Persona nueva o inscrita que hizo la prueba en Luma: lo que marcó pasa a su borrador para no repetirlo.
  const trial = !me.consentAt && (!as || me.registration) ? cleanFacts(req.body?.draft) : null;
  me.token ??= randomBytes(24).toString("base64url");
  // Inscrito en Luma: con el permiso ya dado, lo que rellenó al apuntarse se convierte en borrador.
  if (!me.consentAt && me.registration && !me.facts.length && !me.draft?.length) {
    try {
      me.draft = await draftFromRegistration(me.registration, topics(ev.code, 1).map((t) => `${t.label} (${t.category})`));
    } catch (e) {
      console.error(e);
    }
  }
  if (trial?.length) {
    const has = (f: Fact) => (me.draft ?? []).some((x) => x.category === f.category && normalize(x.label) === normalize(f.label));
    me.draft = [...(me.draft ?? []), ...trial.slice(0, 4).filter((f) => !has(f)).map((f) => ({ ...f, visible: false, from: "prueba" }))];
  }
  me.consentAt ??= new Date().toISOString();
  save();
  res.json({ id: me.id, token: me.token });
});

app.get("/api/events/:code/me", auth, (_req, res: Authed) => res.json(privateView(res.locals.me)));

const CATS = new Set<Category>(["evento", "origen", "vivido", "viaje", "hobby", "estudios", "otro"]);
function cleanFacts(input: unknown): Fact[] | null {
  if (!Array.isArray(input) || input.length > 60) return null;
  const out: Fact[] = [];
  for (const f of input) {
    if (!f || typeof f.label !== "string" || !f.label.trim() || !CATS.has(f.category)) return null;
    out.push({
      id: String(f.id ?? randomUUID()).slice(0, 40), category: f.category, label: f.label.trim().slice(0, 80),
      year: Number.isInteger(f.year) ? f.year : null, visible: f.visible !== false,
      ...(typeof f.detail === "string" && f.detail ? { detail: f.detail.slice(0, 140) } : {}),
      ...(["usuario", "claude", "dataset", "sintetico"].includes(f.source) ? { source: f.source } : {}),
    });
  }
  return out;
}

// Editar mi perfil: solo cambia lo que se manda. Puntos, conexiones, work, demoMe y seed no se tocan.
app.patch("/api/events/:code/me", auth, (req, res: Authed) => {
  const me = res.locals.me;
  const { name, photo, facts } = req.body ?? {};
  if (name !== undefined) {
    if (typeof name !== "string" || name.trim().length < 2) return res.status(400).json({ error: "Falta el nombre" });
    me.name = name.trim().slice(0, 60);
  }
  if (photo !== undefined) {
    if (typeof photo !== "string" || (photo && !/^(data:image\/|https:\/\/)/.test(photo))) return res.status(400).json({ error: "Foto no válida" });
    me.photo = photo;
  }
  if (facts !== undefined) {
    const clean = cleanFacts(facts);
    if (!clean) return res.status(400).json({ error: "Facts no válidos" });
    me.facts = clean;
  }
  // Guardar nombre y facts juntos es terminar el onboarding.
  if (name !== undefined && facts !== undefined && me.facts.some((f) => f.visible)) me.onboarded = true;
  save();
  res.json(privateView(me));
});

// Confirmar el borrador: lo activado pasa a mi perfil y el resto se borra.
app.post("/api/events/:code/me/draft", auth, (req, res: Authed) => {
  const me = res.locals.me;
  const keep = new Set<string>(Array.isArray(req.body?.keep) ? req.body.keep : []);
  const kept = (me.draft ?? []).filter((f) => keep.has(f.id)).map((f) => ({ ...f, visible: true }));
  const has = (f: Fact) => me.facts.some((x) => x.category === f.category && normalize(x.label) === normalize(f.label));
  me.facts = [...me.facts, ...kept.filter((f) => !has(f))];
  delete me.draft;
  // Con nombre (de Luma) y algo que usar, va directo a la propuesta.
  if (me.name && me.facts.some((f) => f.visible)) me.onboarded = true;
  save();
  res.json(privateView(me));
});

// Borrar mis datos. Un perfil de demo vuelve a su estado inicial.
app.delete("/api/events/:code/me", auth, (_req, res: Authed) => {
  const me = res.locals.me;
  db.links = db.links.filter((l) => l.from !== me.id && l.to !== me.id);
  const orig = readSeed().attendees.find((a) => a.id === me.id);
  db.attendees = db.attendees.filter((a) => a !== me);
  if (orig) db.attendees.push(orig);
  save();
  res.json({ ok: true });
});

// Sugerencias del onboarding: solo temas que comparten al menos 2 personas, sin nombres.
function topics(code: string, min = 2) {
  const map = new Map<string, { category: Category; label: string; n: number }>();
  for (const a of people(code).filter(listed))
    for (const f of new Map(a.facts.filter((f) => f.visible).map((f) => [f.category + normalize(f.label), f])).values()) {
      const k = f.category + normalize(f.label);
      map.set(k, { category: f.category, label: map.get(k)?.label ?? f.label, n: (map.get(k)?.n ?? 0) + 1 });
    }
  return [...map.values()].filter((t) => t.n >= min).sort((a, b) => b.n - a.n);
}
app.get("/api/events/:code/suggestions", (req, res) => {
  const out: Partial<Record<Category, string[]>> = {};
  for (const t of topics(req.params.code)) (out[t.category] ??= []).push(t.label);
  res.json(out);
});

// Datos agregados para la maqueta del organizador.
app.get("/api/events/:code/stats", (req, res) => {
  const ev = db.events[req.params.code];
  if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
  const all = people(ev.code).filter(listed);
  let pairs = 0;
  const withMatch = new Set<string>();
  const byTopic = new Map<string, Set<string>>();
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
    const ms = matchFacts(a.facts, visible(b));
    if (!ms.length) return;
    pairs++; withMatch.add(a.id).add(b.id);
    for (const m of ms) {
      if (!byTopic.has(m.theirs.label)) byTopic.set(m.theirs.label, new Set());
      byTopic.get(m.theirs.label)!.add(a.id).add(b.id);
    }
  }));
  const top = [...byTopic].map(([label, ids]) => ({ label, n: ids.size })).sort((x, y) => y.n - x.n).slice(0, 5);
  const evLinks = db.links.filter((l) => l.eventCode === ev.code);
  res.json({
    attendees: all.length, withMatch: withMatch.size, pairs, top,
    meetings: evLinks.filter((l) => l.meet?.done).length,
    raffle: people(ev.code).filter((a) => (a.points ?? 0) >= RAFFLE).length,
    prize: ev.prize ?? "",
    phase: phaseOf(ev.code),
    // Informe agregado: sin nombres ni parejas concretas. Confirmar no es asistir: no hay check-in.
    report: {
      registered: people(ev.code).length,
      confirmed: people(ev.code).filter((a) => a.confirmed).length,
      dropped: people(ev.code).filter((a) => a.dropped).length,
      pairsBefore: evLinks.filter((l) => l.phase === "antes" && l.status === "accepted").length,
      meetings: evLinks.filter((l) => l.meet?.done).length,
      contacts: evLinks.filter((l) => Object.keys(l.contacts ?? {}).length === 2).length,
      next: people(ev.code).filter((a) => a.nextEvent?.joined).length,
    },
  });
});

// shortcut: la maqueta del organizador no tiene login; con cuentas reales esto iría autenticado.
app.put("/api/events/:code/prize", (req, res) => {
  const ev = db.events[req.params.code];
  if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
  ev.prize = String(req.body?.prize ?? "").slice(0, 140);
  save();
  res.json({ prize: ev.prize });
});

// Control de demo: la fase del evento la cambia el organizador en la maqueta.
// shortcut: sin login de organizador, igual que el premio; con cuentas reales iría autenticado.
app.put("/api/events/:code/phase", (req, res) => {
  const ev = db.events[req.params.code];
  if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
  if (!["antes", "durante", "despues"].includes(req.body?.phase)) return res.status(400).json({ error: "Fase no válida" });
  ev.phase = req.body.phase;
  save();
  res.json({ phase: ev.phase });
});

// Página de Luma sin apuntarse: datos agregados reales de la sala, solo grupos de al menos 2 personas.
app.get("/api/events/:code/room", (req, res) => {
  if (!db.events[req.params.code]) return res.status(404).json({ error: "Evento no encontrado" });
  res.json({ count: people(req.params.code).filter(listed).length, groups: topics(req.params.code).slice(0, 5) });
});

// Prueba personal: "N personas comparten algo contigo". Sin nombres ni pistas, y con N en tramos.
app.post("/api/events/:code/preview", (req, res) => {
  if (!db.events[req.params.code]) return res.status(404).json({ error: "Evento no encontrado" });
  const facts = cleanFacts(req.body?.facts);
  if (!facts || facts.length > 4) return res.status(400).json({ error: "Marca hasta 4 cosas" });
  const n = people(req.params.code).filter((a) => listed(a) && matchFacts(facts, visible(a)).length > 0).length;
  res.json({ atLeast: bucket(n) });
});

/** Candidatos a proponer: con consentimiento, sin conexión ni solicitud previa conmigo. */
function candidatesFor(me: Attendee) {
  const busy = new Set(db.links.filter((l) => l.from === me.id || l.to === me.id).map((l) => pairOf(l, me.id)));
  const before = phaseOf(me.eventCode) === "antes";
  return people(me.eventCode).filter((a) => a.id !== me.id && listed(a) && !busy.has(a.id) && !me.met?.includes(a.id) && !(before && pairBefore(a.id)));
}

// Una persona cada vez, elegida por coincidencia ponderada por rareza.
app.get("/api/events/:code/proposal", auth, (req, res: Authed) => {
  const me = res.locals.me;
  // Después no hay propuestas; antes, una sola pareja por persona.
  if (!can(phaseOf(me.eventCode), "propose") || me.dropped || (phaseOf(me.eventCode) === "antes" && pairBefore(me.id)))
    return res.json({ person: null, left: 0 });
  const skip = new Set(String(req.query.skip ?? "").split(",").filter(Boolean));
  const room = roomFor(me.eventCode);
  const ranked = rankAttendees(me.facts, candidatesFor(me).map(visible), room).filter((r) => r.matches.length);
  const next = ranked.find((r) => !skip.has(r.attendee.id));
  const full = next && db.attendees.find((a) => a.id === next.attendee.id)!;
  res.json({ person: full ? card(me, full, room) : null, left: ranked.length });
});

// Se consulta cada 2-3 s: avisos recibidos, estado de mis búsquedas y mis conexiones.
app.get("/api/events/:code/inbox", auth, (_req, res: Authed) => {
  const me = res.locals.me;
  const room = roomFor(me.eventCode);
  const byId = (id: string) => db.attendees.find((a) => a.id === id)!;
  const mine = db.links.filter((l) => l.from === me.id || l.to === me.id);
  const phase = phaseOf(me.eventCode);
  const pair = pairBefore(me.id);
  res.json({
    me: privateView(me),
    phase,
    // «¿Confirmas que vas?»: cuántas personas que van comparten algo contigo (en tramos) y tu pareja, si la tienes.
    reminder: phase === "antes" ? {
      confirmed: !!me.confirmed, dropped: !!me.dropped,
      atLeast: bucket(people(me.eventCode).filter((a) => a.id !== me.id && listed(a) && matchFacts(me.facts, visible(a)).length > 0).length),
      pair: pair?.status === "accepted" ? byId(pairOf(pair, me.id)).name : null,
    } : null,
    // Su pareja de antes dijo «No puedo ir»: se le avisa y puede buscar a otra persona.
    cancelled: phase === "antes" && !pair
      ? mine.filter((l) => l.droppedBy && l.droppedBy !== me.id).map((l) => byId(l.droppedBy!).name.split(" ")[0]).slice(-1) : [],
    incoming: mine.filter((l) => l.to === me.id && l.status === "pending").map((l) => ({ id: l.id, from: card(me, byId(l.from), room) })),
    // "Ahora no" nunca se le dice al que buscó: lo ve como "closed" y se le ofrece otra persona.
    outgoing: mine.filter((l) => l.from === me.id).map((l) => ({
      id: l.id, to: card(me, byId(l.to), room), simulated: !!l.simulated,
      status: l.status === "declined" ? "closed" : l.status,
    })),
    links: mine.filter((l) => l.status === "accepted").map((l) => {
      const other = byId(pairOf(l, me.id));
      // Tras la aceptación mutua sí se puede ver lo que compartís (para el resumen de después).
      const top = matchFacts(me.facts, visible(other)).sort((x, y) => weight(y, room) - weight(x, room))[0];
      return { id: l.id, partner: card(me, other, room), met: !!l.meet?.done, last: l.messages.at(-1)?.text ?? "", shared: top?.text ?? "", before: l.phase === "antes" };
    }),
  });
});

app.post("/api/events/:code/requests", auth, (req, res: Authed) => {
  const me = res.locals.me;
  if (!allowed(res, me.eventCode, "request")) return;
  if (me.dropped) return res.status(400).json({ error: "Has liberado tu plaza" });
  const to = db.attendees.find((a) => a.id === req.body?.to && a.eventCode === me.eventCode);
  if (!to || to.id === me.id || !listed(to)) return res.status(404).json({ error: "No encuentro a esa persona" });
  if (!listed(me)) return res.status(400).json({ error: "Completa tu perfil antes de buscar" });
  const existing = linkBetween(me.id, to.id);
  if (existing) return res.json({ id: existing.id });
  if (phaseOf(me.eventCode) === "antes" && (pairBefore(me.id) || pairBefore(to.id)))
    return res.status(409).json({ error: "Antes del evento solo hay una pareja por persona" });
  const simulated = !to.token || (!!to.seed && !online(to));
  const l: Link = {
    id: randomUUID(), eventCode: me.eventCode, from: me.id, to: to.id, status: "pending",
    createdAt: Date.now(), messages: [], phase: phaseOf(me.eventCode), ...(simulated ? { simulated, acceptAt: Date.now() + AUTO_ACCEPT_MS } : {}),
  };
  db.links.push(l);
  save();
  res.json({ id: l.id, simulated });
});

app.post("/api/events/:code/requests/:id/respond", auth, (req, res: Authed) => {
  const l = myLink(req, res);
  if (!l) return;
  if (l.to !== res.locals.me.id || l.status !== "pending") return res.status(400).json({ error: "Esta solicitud ya no está pendiente" });
  l.status = req.body?.accept === true ? "accepted" : "declined";
  save();
  res.json({ id: l.id, status: l.status });
});

// El chat: solo para los dos participantes y tras aceptar. Aquí sí se ve todo lo que compartís.
app.get("/api/events/:code/links/:id", auth, (req, res: Authed) => {
  const l = myLink(req, res);
  if (!l) return;
  if (l.status !== "accepted") return res.status(403).json({ error: "Aún no habéis aceptado los dos" });
  const me = res.locals.me;
  const other = db.attendees.find((a) => a.id === pairOf(l, me.id))!;
  const shared = matchFacts(me.facts, visible(other)).sort((x, y) => weight(y, roomFor(me.eventCode)) - weight(x, roomFor(me.eventCode)));
  const m = l.meet;
  res.json({
    id: l.id,
    phase: phaseOf(me.eventCode),
    contact: contactView(l.contacts, me.id, other.id),
    partner: { id: other.id, name: other.name, photo: other.photo, badges: badges(other) },
    simulated: !!l.simulated,
    shared: shared.map((x) => ({ text: x.text, category: x.theirs.category, strong: x.strong, detail: x.theirs.detail ?? null })),
    messages: l.messages.map((x) => ({ mine: x.from === me.id, text: x.text, at: x.at, simulated: !!x.simulated })),
    meet: m && {
      done: m.done,
      // El código solo lo ve quien lo enseña; si el otro es simulado, se enseña marcado como demo.
      role: m.holder === me.id ? "show" : "enter",
      code: m.holder === me.id || l.simulated ? m.code : null,
      demo: !!l.simulated && m.holder !== me.id,
      attemptsLeft: MAX_ATTEMPTS - m.attempts,
    },
  });
});

app.post("/api/events/:code/links/:id/messages", auth, (req, res: Authed) => {
  const l = myLink(req, res);
  if (!l) return;
  const text = String(req.body?.text ?? "").trim().slice(0, 500);
  if (l.status !== "accepted" || !text) return res.status(400).json({ error: "No se puede enviar" });
  l.messages.push({ from: res.locals.me.id, text, at: Date.now() });
  save();
  res.json({ ok: true });
});

// "Ya estamos juntos": quien lo pulsa ve el código y el otro lo introduce (con un simulado, al revés).
app.post("/api/events/:code/links/:id/meet", auth, (req, res: Authed) => {
  const l = myLink(req, res);
  if (!l || !allowed(res, l.eventCode, "meet")) return;
  if (l.status !== "accepted") return res.status(400).json({ error: "Aún no habéis aceptado los dos" });
  if (!l.meet || (!l.meet.done && l.meet.attempts >= MAX_ATTEMPTS)) {
    const me = res.locals.me.id;
    l.meet = { code: String(randomInt(0, 10000)).padStart(4, "0"), holder: l.simulated ? pairOf(l, me) : me, attempts: 0, done: false };
    save();
  }
  res.json({ ok: true });
});

app.post("/api/events/:code/links/:id/meet/verify", auth, (req, res: Authed) => {
  const l = myLink(req, res);
  if (!l || !allowed(res, l.eventCode, "meet")) return;
  const me = res.locals.me;
  const m = l.meet;
  if (!m || m.done) return res.status(400).json({ error: "No hay ningún código pendiente" });
  if (m.holder === me.id) return res.status(400).json({ error: "El código lo introduce la otra persona" });
  if (m.attempts >= MAX_ATTEMPTS) return res.status(429).json({ error: "Demasiados intentos. Pedid un código nuevo." });
  m.attempts++;
  if (String(req.body?.code ?? "").trim() !== m.code) {
    save();
    return res.status(400).json({ error: `Código incorrecto. Te quedan ${MAX_ATTEMPTS - m.attempts} intentos.` });
  }
  m.done = true;
  // +10 a cada uno, una sola vez por pareja. Los puntos nunca bajan.
  const other = db.attendees.find((a) => a.id === pairOf(l, me.id))!;
  for (const [a, b] of [[me, other], [other, me]]) {
    if (a.met?.includes(b.id)) continue;
    a.met = [...(a.met ?? []), b.id];
    a.points = (a.points ?? 0) + POINTS;
  }
  save();
  res.json({ ok: true, points: me.points });
});

// Compartir contacto: cada uno elige qué comparte. El del otro solo se envía cuando los dos han compartido.
app.put("/api/events/:code/links/:id/contact", auth, (req, res: Authed) => {
  const l = myLink(req, res);
  if (!l || !allowed(res, l.eventCode, "contact")) return;
  if (l.status !== "accepted") return res.status(403).json({ error: "Aún no habéis aceptado los dos" });
  const c = cleanContact(req.body?.kind, req.body?.value);
  if (!c) return res.status(400).json({ error: "Revisa el formato del contacto" });
  const me = res.locals.me;
  l.contacts = { ...l.contacts, [me.id]: c };
  // Un perfil de demo sin sesión responde solo, con un contacto inventado y marcado como simulado.
  const other = pairOf(l, me.id);
  if (l.simulated && me.id === l.from && !l.contacts[other]) {
    const slug = normalize(db.attendees.find((a) => a.id === other)?.name ?? "demo").replace(/ /g, "-");
    l.contacts[other] = { kind: "linkedin", value: `https://www.linkedin.com/in/${slug}-demo`, simulated: true };
  }
  save();
  res.json(contactView(l.contacts, me.id, other));
});
app.delete("/api/events/:code/links/:id/contact", auth, (req, res: Authed) => {
  const l = myLink(req, res);
  if (!l) return;
  if (l.contacts) delete l.contacts[res.locals.me.id];
  save();
  res.json({ ok: true });
});

// «¿Confirmas que vas?»: sí, o «No puedo ir» (libera la plaza, deja de aparecer y avisa a su pareja).
app.post("/api/events/:code/me/confirm", auth, (req, res: Authed) => {
  const me = res.locals.me;
  if (!allowed(res, me.eventCode, "confirm")) return;
  if (req.body?.going === true) { me.confirmed = true; me.dropped = false; }
  else if (req.body?.going === false) {
    me.dropped = true; me.confirmed = false;
    for (const l of db.links)
      if ((l.from === me.id || l.to === me.id) && l.status !== "declined") { l.status = "declined"; l.droppedBy = me.id; }
  } else return res.status(400).json({ error: "Falta la respuesta" });
  save();
  res.json({ confirmed: me.confirmed, dropped: me.dropped });
});

// Próximo evento (ficticio) y, de las personas que he conocido, quién va: solo quien aceptó que se vea.
app.get("/api/events/:code/next", auth, (_req, res: Authed) => {
  const me = res.locals.me;
  const going = db.links.filter((l) => l.status === "accepted" && (l.from === me.id || l.to === me.id))
    .map((l) => db.attendees.find((a) => a.id === pairOf(l, me.id))!)
    .filter((a) => a.nextEvent?.joined && a.nextEvent.visible)
    .map((a) => ({ id: a.id, name: a.name, photo: a.photo }));
  res.json({ event: NEXT, joined: !!me.nextEvent?.joined, visible: me.nextEvent?.visible ?? true, going });
});
app.post("/api/events/:code/next", auth, (req, res: Authed) => {
  const me = res.locals.me;
  if (!allowed(res, me.eventCode, "next")) return;
  me.nextEvent = { joined: req.body?.join === true, visible: req.body?.visible !== false };
  save();
  res.json(me.nextEvent);
});

app.post("/api/events/:code/links/:id/icebreaker", auth, async (req, res: Authed) => {
  const l = myLink(req, res);
  if (!l) return;
  if (l.status !== "accepted") return res.status(403).json({ error: "Aún no habéis aceptado los dos" });
  const me = res.locals.me;
  const other = db.attendees.find((a) => a.id === pairOf(l, me.id))!;
  try {
    const room = roomFor(me.eventCode);
    const shared = matchFacts(me.facts, visible(other)).sort((x, y) => weight(y, room) - weight(x, room));
    res.json(await icebreaker({ otherName: other.name.split(" ")[0], shared: shared.map((m) => m.text) }));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "No se pudo generar" });
  }
});

// "Cuéntame" e "Importar": Claude saca los facts de lo que la persona cuenta o de su CV, LinkedIn, carta o portfolio.
app.post("/api/events/:code/extract", auth, async (req, res: Authed) => {
  // El texto o el PDF solo se usan para sacar facts: no se guardan.
  const text = String(req.body?.text ?? "").slice(0, 12000);
  const pdf = typeof req.body?.pdf === "string" ? req.body.pdf : undefined;
  if (pdf && (pdf.length > 8_000_000 || !/^[A-Za-z0-9+/=]+$/.test(pdf))) return res.status(400).json({ error: "PDF no válido o de más de 6 MB" });
  if (!text.trim() && !pdf) return res.json({ facts: [], via: "none" });
  try {
    res.json(await extractFacts(text, topics(res.locals.me.eventCode, 1).map((t) => `${t.label} (${t.category})`), pdf));
  } catch (e) {
    console.error(e);
    res.status(pdf && !claudeEnabled() ? 400 : 500).json({ error: pdf && !claudeEnabled() ? (e as Error).message : "No se pudo analizar" });
  }
});

app.post("/api/events/:code/ask", auth, async (req, res: Authed) => {
  const me = res.locals.me;
  if (!allowed(res, me.eventCode, "ask")) return;
  const { history } = req.body as { history: AskTurn[] };
  const room = roomFor(me.eventCode);
  const others = candidatesFor(me).map(visible);
  try {
    const out = await ask(me, others, (history ?? []).slice(-8), room);
    const byId = new Map(others.map((a) => [a.id, a]));
    res.json({
      reply: out.reply, via: out.via,
      people: out.people.filter((p) => byId.has(p.id)).slice(0, 3).map((p) => card(me, db.attendees.find((a) => a.id === p.id)!, room)),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "No he podido buscar ahora mismo" });
  }
});

// Vuelve al estado inicial: perfiles, solicitudes, chats, encuentros y puntos.
app.post("/api/reset-demo", (_req, res) => {
  db = { ...readSeed(), links: [] };
  save();
  res.json({ ok: true });
});

if (process.env.NODE_ENV === "production") {
  const dist = path.join(here, "..", "dist");
  app.use(express.static(dist));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

const port = Number(process.env.PORT ?? 8787);
app.listen(port, () => console.log(`Coincide API en http://localhost:${port} · Claude: ${claudeEnabled() ? "sí" : "no (modo reglas)"}`));
