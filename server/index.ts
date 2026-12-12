import "dotenv/config";
import express, { type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ChatTurn, Person, SuggestionsResponse } from "../src/lib/types.ts";
import { claudeEnabled, followUp, pitches, rehearse, usage } from "./claude.ts";
import { attendees, card, companyName, conversationsOf, getEvent, getPerson, resetDemo, saveState, seed, state } from "./data.ts";
import { pairMatch, rankMatches } from "./match.ts";

const app = express();
app.use(express.json({ limit: "256kb" }));

const force = (req: Request) => (req.query.respaldo === "1" || req.body?.respaldo ? ("respaldo" as const) : undefined);
const fail = (res: Response, code: number, error: string) => res.status(code).json({ error });

function ctx(req: Request, res: Response) {
  const ev = getEvent(String(req.params.ev));
  if (!ev) return void fail(res, 404, "Evento no encontrado");
  const me = getPerson(String(req.params.me));
  if (!me) return void fail(res, 404, "Persona no encontrada");
  return { ev, me };
}

/** Personas propuestas para la demo (las de sinergias más claras en cada evento). */
const DEMO: Record<string, string[]> = {
  "congreso-tech": ["R190", "R007", "R167"],
  "feria-empleo": ["R097", "R021", "R007"],
};

app.get("/api/health", (_req, res) => res.json({ ok: true, claude: claudeEnabled(), model: process.env.CLAUDE_MODEL || "claude-sonnet-5-5", usage }));

app.get("/api/bootstrap", (_req, res) => {
  res.json({
    claude: claudeEnabled(),
    stats: seed.stats,
    events: seed.events.map((e) => ({ ...e, asistentes: undefined, total: attendees(e).length, demo: DEMO[e.id].map((id) => ({ ...card(getPerson(id)!), objetivos: getPerson(id)!.objetivos })) })),
    custom: state.customPersons.map((p) => ({ ...card(p), objetivos: p.objetivos })),
  });
});

app.get("/api/events/:ev/people", (req, res) => {
  const ev = getEvent(req.params.ev);
  if (!ev) return fail(res, 404, "Evento no encontrado");
  res.json(attendees(ev).map((p) => ({ ...card(p), objetivos: p.objetivos })));
});

function meCard(me: Person) {
  return { ...card(me), objetivos: me.objetivos, busca: me.busca, empresasObjetivo: me.empresasObjetivo.map((id) => ({ id, nombre: companyName(id) })) };
}

app.get("/api/events/:ev/suggestions/:me", async (req, res) => {
  const c = ctx(req, res);
  if (!c) return;
  const people = attendees(c.ev);
  const { matches, evaluados } = rankMatches(c.me, people, 5);
  const byId = new Map(people.map((p) => [p.id, p]));
  const { pitches: ps, via } = await pitches(c.ev, c.me, matches, byId, force(req));
  const out: SuggestionsResponse = {
    event: c.ev,
    me: meCard(c.me),
    matches: matches.map((m, i) => ({ ...m, pitch: ps[i] })),
    via,
    evaluados,
  };
  res.json(out);
});

app.get("/api/events/:ev/pair/:me/:other", async (req, res) => {
  const c = ctx(req, res);
  if (!c) return;
  const other = getPerson(req.params.other);
  if (!other) return fail(res, 404, "Persona no encontrada");
  const m = pairMatch(c.me, other);
  // Reutiliza el texto ya generado para la lista de sugerencias (sin gastar otra llamada).
  const people = attendees(c.ev);
  const { matches } = rankMatches(c.me, people, 5);
  const { pitches: ps, via } = await pitches(c.ev, c.me, matches, new Map(people.map((p) => [p.id, p])), force(req));
  const idx = matches.findIndex((x) => x.persona.id === other.id);
  const pitch = idx >= 0 ? ps[idx] : null;
  res.json({
    event: c.ev,
    me: meCard(c.me),
    match: m,
    pitch,
    via: idx >= 0 ? via : "respaldo",
    conversation: conversationsOf(c.ev.id, c.me.id)[other.id] ?? null,
  });
});

app.post("/api/events/:ev/rehearse/:me/:other", async (req, res) => {
  const c = ctx(req, res);
  if (!c) return;
  const other = getPerson(req.params.other);
  if (!other) return fail(res, 404, "Persona no encontrada");
  const history = (Array.isArray(req.body?.history) ? req.body.history : []) as ChatTurn[];
  const clean = history
    .filter((h) => (h.role === "user" || h.role === "assistant") && typeof h.content === "string")
    .map((h) => ({ role: h.role, content: h.content.slice(0, 800) }));
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  res.flushHeaders();
  const via = await rehearse(c.ev, c.me, other, clean, (t) => res.write(t), force(req));
  // Marca final con la vía usada (el cliente la separa del texto).
  res.end(`\u001Evia=${via}`);
});

app.get("/api/events/:ev/conversations/:me", (req, res) => {
  const c = ctx(req, res);
  if (!c) return;
  res.json(conversationsOf(c.ev.id, c.me.id));
});

app.post("/api/events/:ev/conversations/:me/:other", (req, res) => {
  const c = ctx(req, res);
  if (!c) return;
  if (!getPerson(req.params.other)) return fail(res, 404, "Persona no encontrada");
  const all = conversationsOf(c.ev.id, c.me.id);
  const cur = all[req.params.other] ?? { otherId: req.params.other, hablado: false };
  const { hablado, notas, recordatorio, mensaje } = req.body ?? {};
  if (typeof hablado === "boolean") {
    cur.hablado = hablado;
    cur.at = hablado ? new Date().toISOString() : undefined;
  }
  if (typeof notas === "string") cur.notas = notas.slice(0, 2000);
  if (typeof mensaje === "string") cur.mensaje = mensaje.slice(0, 2000);
  if (typeof recordatorio === "string") cur.recordatorio = recordatorio || undefined;
  all[req.params.other] = cur;
  saveState();
  res.json(cur);
});

app.post("/api/events/:ev/followup/:me/:other", async (req, res) => {
  const c = ctx(req, res);
  if (!c) return;
  const other = getPerson(req.params.other);
  if (!other) return fail(res, 404, "Persona no encontrada");
  const notas = typeof req.body?.notas === "string" ? req.body.notas : "";
  const out = await followUp(c.ev, c.me, other, pairMatch(c.me, other), notas, force(req));
  const all = conversationsOf(c.ev.id, c.me.id);
  all[other.id] = { ...(all[other.id] ?? { otherId: other.id, hablado: true }), notas, mensaje: out.mensaje, mensajeVia: out.via };
  saveState();
  res.json(out);
});

// ---------------------------------------------------------------------------
// Vista B2B: organizador o empresa expositora
// ---------------------------------------------------------------------------
const topCache = new Map<string, number>();
function topScore(evId: string, p: Person, people: Person[]) {
  const k = `${evId}|${p.id}|${people.length}`;
  if (!topCache.has(k)) topCache.set(k, rankMatches(p, people, 1).matches[0]?.score ?? 0);
  return topCache.get(k)!;
}

app.get("/api/events/:ev/organizer", (req, res) => {
  const ev = getEvent(req.params.ev);
  if (!ev) return fail(res, 404, "Evento no encontrado");
  const people = attendees(ev);
  const N = people.length;
  const inRoom = new Set(people.map((p) => p.id));

  const demand = new Map<string, Person[]>();
  for (const p of people) for (const t of p.empresasObjetivo) (demand.get(t) ?? demand.set(t, []).get(t)!).push(p);
  const kitDemand = new Map<string, number>();
  for (const p of seed.persons) for (const t of p.empresasObjetivo) kitDemand.set(t, (kitDemand.get(t) ?? 0) + 1);
  const employees = (cid: string) => people.filter((p) => p.historial.some((h) => h.actual && h.empresa_id === cid));

  const companies = [...demand.entries()]
    .map(([id, ps]) => ({ id, nombre: companyName(id), interesados: ps.length, kit: kitDemand.get(id) ?? 0, enSala: employees(id).length }))
    .sort((a, b) => b.interesados - a.interesados || b.enSala - a.enSala || b.kit - a.kit);

  const selected = String(req.query.empresa || companies.find((c) => c.enSala > 0)?.id || companies[0]?.id || "");
  const co = seed.companies[selected];
  const interesados = (demand.get(selected) ?? []).map((p) => ({
    ...card(p),
    objetivos: p.objetivos,
    busca: p.busca,
    situacion: p.situacion,
    puedeAyudar: p.puedeAyudar,
  }));

  // Métricas del evento, calculadas en el momento sobre los asistentes simulados.
  const strong = people.filter((p) => topScore(ev.id, p, people) >= 40).length;
  let hablados = 0;
  let mensajes = 0;
  let recordatorios = 0;
  for (const [k, convs] of Object.entries(state.conversations)) {
    if (!k.startsWith(`${ev.id}|`)) continue;
    for (const cv of Object.values(convs)) {
      if (cv.hablado) hablados++;
      if (cv.mensaje) mensajes++;
      if (cv.recordatorio) recordatorios++;
    }
  }
  res.json({
    event: { ...ev, asistentes: undefined },
    N,
    metrics: {
      conSinergiaFuerte: strong,
      nombranEmpresa: people.filter((p) => p.empresasObjetivo.length > 0).length,
      quierenEmpresaEnSala: people.filter((p) => p.empresasObjetivo.some((t) => employees(t).some((e) => e.id !== p.id))).length,
      incomodos: people.filter((p) => p.comodidad <= 2).length,
      contratando: people.filter((p) => p.contratando.startsWith("Sí")).length,
      buscanCambio: people.filter((p) => p.objetivos.includes("Cambiar de trabajo")).length,
      hablados,
      mensajes,
      recordatorios,
    },
    companies: companies.slice(0, 12),
    selected: co
      ? {
          ...co,
          interesadosKit: kitDemand.get(selected) ?? 0,
          enSala: employees(selected).map(card),
          interesados,
          fueraDeSala: seed.persons.filter((p) => !inRoom.has(p.id) && p.empresasObjetivo.includes(selected)).length,
        }
      : null,
  });
});

// ---------------------------------------------------------------------------
// Perfil del presentador (no viene del kit) y reinicio de la demo
// ---------------------------------------------------------------------------
app.get("/api/companies", (req, res) => {
  const q = String(req.query.q || "").toLowerCase();
  const ev = getEvent(String(req.query.ev || ""));
  const pool = ev
    ? [...new Set(attendees(ev).flatMap((p) => p.historial.filter((h) => h.actual && h.empresa_id).map((h) => h.empresa_id)))]
    : Object.keys(seed.companies);
  res.json(
    pool
      .map((id) => seed.companies[id])
      .filter((c) => c && (!q || c.nombre.toLowerCase().includes(q) || c.descripcion.toLowerCase().includes(q)))
      .slice(0, 40)
      .map((c) => ({ id: c.id, nombre: c.nombre, descripcion: c.descripcion })),
  );
});

app.post("/api/profile", (req, res) => {
  const b = req.body ?? {};
  const str = (v: unknown, n = 300) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 10) : []);
  const nombre = str(b.nombre, 40);
  const rol = str(b.rol, 120);
  if (!nombre || !rol) return fail(res, 400, "Falta el nombre o el puesto");
  const id = `YO${state.customPersons.length + 1}`;
  const p: Person = {
    id,
    nombre,
    genero: "",
    ciudad: str(b.ciudad, 60) || "Madrid",
    sector: str(b.sector, 80),
    area: str(b.area, 80) || "Tecnología",
    rol,
    seniority: "",
    anos: 0,
    tipoEmpresa: "",
    trayectoria: "",
    cambios: "",
    situacion: list(b.objetivos).includes("Cambiar de trabajo") ? "Empleado/a y buscando cambio" : "Empleado/a por cuenta ajena",
    situacionDetalle: "",
    canales: [],
    reto: str(b.busca, 400),
    objetivos: list(b.objetivos),
    busca: str(b.busca, 400),
    frustracion: "",
    comodidad: 3,
    puedeAyudar: list(b.puedeAyudar).length ? list(b.puedeAyudar) : ["Mentoría en mi campo"],
    temaMentoria: str(b.temaMentoria, 200),
    contratando: str(b.contratando, 40) || "No",
    queLeHaceContestar: str(b.queLeHaceContestar, 300) || "Que vayan al grano y se note que han mirado mi perfil.",
    empresasObjetivo: list(b.empresasObjetivo).filter((x) => seed.companies[x]),
    historial: [],
    custom: true,
  };
  state.customPersons.push(p);
  saveState();
  res.json({ id });
});

app.post("/api/reset-demo", (_req, res) => {
  resetDemo();
  topCache.clear();
  res.json({ ok: true });
});

// En producción (npm run build && npm start) sirve también la web.
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, "..", "dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get("/{*splat}", (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

const PORT = Number(process.env.API_PORT || 8787);
app.listen(PORT, () => console.log(`API en http://localhost:${PORT} · Claude ${claudeEnabled() ? "activado" : "desactivado (modo respaldo)"}`));
