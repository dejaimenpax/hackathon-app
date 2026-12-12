// Por qué os puede venir bien hablar: puntuación determinista y explicable punto a punto.
// Cada motivo suma puntos fijos y lleva el dato que lo justifica. Combina lo profesional
// (qué busca uno frente a lo que el otro hace u ofrece, empresas a las que quiere llegar,
// caminos por la red) con lo personal en común (src/lib/match.ts).
// Solo usa lo que cada persona ha decidido compartir, y lo profesional solo si las dos lo comparten.
// Cada motivo tiene dos textos: `corto` (lista de la sala: sin cargo ni empresa de la otra persona)
// y `texto` (ficha: puede nombrar su empresa, solo si las dos han compartido su LinkedIn).
// Adaptado del motor de la etiqueta backup/jaime-rompehielos.
import { matchFacts } from "../src/lib/match.ts";
import type { Attendee, Consent, Intent, MatchView, Pro, Reason } from "../src/lib/types.ts";

export interface Relation {
  a: string;
  b: string;
  tipo: string;
  contexto: string;
  ultimoContacto: string;
  cercania: string;
  confianza: string;
}

export interface Ctx {
  relations: Relation[];
  names: Record<string, string>;
  companies: Record<string, { nombre: string; area: string }>;
  /** kitId -> empresas donde trabaja hoy (para "conoce a alguien en tu empresa objetivo"). */
  currentJobs: Record<string, string[]>;
}

const ALL: Consent = { linkedin: true, luma: true, chat: true, personal: true, messages: true, mapName: false };
const consent = (a: Attendee) => a.consent ?? ALL;

/** Vista de una persona con solo lo que ha compartido. */
interface Shared {
  id: string;
  kitId?: string;
  first: string;
  pro?: Pro;
  intent?: Intent;
  ciudad?: string;
  a: Attendee;
}
function shared(a: Attendee): Shared {
  const c = consent(a);
  return {
    id: a.id,
    kitId: c.linkedin ? a.pro?.kitId : undefined,
    first: a.name.split(" ")[0],
    pro: c.linkedin ? a.pro : undefined,
    intent: c.chat ? a.intent : undefined,
    ciudad: c.luma ? a.luma?.ciudad : undefined,
    a,
  };
}

export const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const STOP = new Set(
  `alguien algun alguna algunas algunos ante antes aqui asi aunque bien cada como con contra cual cuando del desde donde durante ella ellas ellos entre esta estas este esto estos hace hacer hasta hay mejor mismo mucho muy nada otra otras otro otros para pero poco porque puede pueda quien quiero sea ser sobre solo tambien tener tengo todo todos tras una unas uno unos que mas les los las por sus nos ese esa esos esas eso gente persona personas empresa empresas trabajo trabaja trabajar algo cosas sector area alguno ayudar ayude orientar orientarme decir conocer contactos contacto busco buscar queria quisiera gustaria seria estar sido tiene tienen haya hayan alli mientras despues primero primera tecnica tecnicas tecnico tecnicos contratar contraten contrata conseguir consiga cuente cuenten cuenta pruebas prueba anos experiencia mundo dentro ciudad madrid barcelona valencia sevilla bilbao espana bueno buena buenos`.split(/\s+/),
);
const ACRONYMS = new Set(["cto", "ceo", "cpo", "cfo", "coo", "cmo", "pm", "qa", "ux", "ui", "ia", "ml", "sap", "rrhh", "seo", "sdr"]);
// Sinónimos para que "head of sales" encuentre "director comercial" y "fondos" encuentre "private equity".
const SYN: Record<string, string[]> = {
  sales: ["ventas", "comerc"], ventas: ["comerc", "sales"], comerc: ["ventas", "sales"],
  fondos: ["invers", "equity", "capital"], invier: ["invers", "equity", "capital"], invers: ["equity", "capital", "fondos"],
  marketing: ["market", "growth"], creado: ["conten", "influe"], startu: ["fundad", "cofund"],
};

export function keywords(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of norm(text).split(/[^a-z0-9+]+/)) {
    const acr = ACRONYMS.has(w) ? w : w.endsWith("s") && ACRONYMS.has(w.slice(0, -1)) ? w.slice(0, -1) : null;
    if (acr) { out.add(acr); continue; }
    if (w.length < 4 || STOP.has(w)) continue;
    const k = w.slice(0, 6);
    out.add(k);
    for (const s of SYN[k] ?? []) out.add(s);
  }
  return out;
}

const RECRUITER = /selecci|recruit|talent|headhunt/i;
const INVESTOR = /private equity|venture|inversi|fondo de|business angel|capital riesgo/i;
const wantsJob = (i?: Intent) => !!i && (i.objetivos.includes("Cambiar de trabajo") || i.objetivos.includes("Volver al mercado laboral"));
const has = (i: Intent | undefined, o: string) => !!i?.objetivos.includes(o);
const offers = (i: Intent | undefined, o: string) => !!i?.puedeAyudar.includes(o);
const year = (ym: string) => (ym ? ym.slice(0, 4) : "hoy");
const STALE = new Set(["Hace 6-12 meses", "Hace 1-3 años", "Hace más de 3 años"]);
const trustRank = (r: Relation) => (r.confianza === "Sí" ? 2 : r.confianza === "Quizá" ? 1 : 0) + (r.cercania !== "Débil" ? 1 : 0);

export function clip(s: string, n: number) {
  const t = s.trim();
  return t.length <= n ? t : t.slice(0, t.lastIndexOf(" ", n)).replace(/[,.;:]$/, "") + "…";
}

/** ¿El historial de `pro` toca la empresa objetivo `t` (por id del kit o por nombre)? */
function jobAt(pro: Pro, t: { id?: string; nombre: string }) {
  const n = norm(t.nombre).trim();
  return pro.historial.find((h) => (t.id && h.empresaId === t.id) || (n.length > 2 && norm(h.empresa) === n));
}

export function buildCtx(relations: Relation[], names: Record<string, string>, companies: Ctx["companies"], people: Attendee[]): Ctx {
  const currentJobs: Record<string, string[]> = {};
  for (const a of people) if (a.pro?.kitId) currentJobs[a.pro.kitId] = a.pro.historial.filter((h) => h.actual && h.empresaId).map((h) => h.empresaId);
  return { relations, names, companies, currentJobs };
}

function relIndex(ctx: Ctx) {
  const idx = new Map<string, Relation[]>();
  for (const r of ctx.relations) {
    (idx.get(r.a) ?? idx.set(r.a, []).get(r.a)!).push(r);
    (idx.get(r.b) ?? idx.set(r.b, []).get(r.b)!).push(r);
  }
  return idx;
}
const otherEnd = (r: Relation, id: string) => (r.a === id ? r.b : r.a);
/** "le conoces de…" según el tipo de relación del kit. */
const HOW: Record<string, string> = {
  "Se conocieron en eventos o comunidades del sector": "de un evento del sector",
  "Amigos/as o conocidos/as de la ciudad": "de la ciudad",
  "Contacto online sin trato": "por LinkedIn, sin trato",
  "Recruiter y candidato/a": "de un proceso de selección",
  "Cliente o proveedor": "como cliente o proveedor",
  "Excompañeros/as": "de un trabajo anterior",
  "Compañeros/as de estudios": "de los estudios",
  "Compañeros/as de trabajo ahora": "del trabajo",
};
const how = (r: Relation) => HOW[r.tipo] ?? `(${r.contexto})`;

/** Motivos profesionales por los que a `me` le viene bien hablar con `c` (lo que `me` gana). */
function reasonsFor(me: Shared, c: Shared, ctx: Ctx, idx: Map<string, Relation[]>): Reason[] {
  const out: Reason[] = [];
  // Lo profesional solo cuenta si las dos personas comparten algo profesional (LinkedIn o la conversación).
  if (!(me.pro || me.intent) || !(c.pro || c.intent)) return out;
  const R = (kind: Reason["kind"], puntos: number, corto: string, texto = corto) => out.push({ kind, puntos, corto, texto });
  const mi = me.intent, ci = c.intent, cp = c.pro;

  // 1. Trabaja o trabajó en una empresa a la que quieres llegar (P26 + historial).
  if (mi && cp) for (const t of mi.empresasObjetivo) {
    const job = jobAt(cp, t);
    if (!job) continue;
    if (job.actual) R("empresa_objetivo", 40, `Está dentro de una de las empresas a las que quieres llegar`, `Trabaja en ${job.empresa}, una de las empresas a las que quieres llegar (${job.puesto})`);
    else R("empresa_objetivo", 18, `Conoce por dentro una de las empresas a las que quieres llegar`, `Trabajó en ${job.empresa}, una de las empresas a las que quieres llegar (${year(job.inicio)}–${year(job.fin)})`);
  }

  // 2. Conoce a alguien que trabaja hoy en una de tus empresas objetivo (relaciones + historial).
  if (mi?.empresasObjetivo.length && c.kitId && !out.some((r) => r.puntos === 40)) {
    const ids = new Set(mi.empresasObjetivo.map((t) => t.id).filter(Boolean));
    for (const r of idx.get(c.kitId) ?? []) {
      const y = otherEnd(r, c.kitId);
      if (y === me.kitId) continue;
      const hit = (ctx.currentJobs[y] ?? []).find((e) => ids.has(e));
      if (!hit) continue;
      const pts = offers(ci, "Presentar a gente de mi red") ? 16 : 9;
      const emp = ctx.companies[hit]?.nombre ?? hit;
      R("puente_empresa", pts, `Puede presentarte a alguien de ${emp}`, `Conoce a ${ctx.names[y] ?? "alguien"}, que trabaja en ${emp}${pts === 16 ? ", y se ofrece a presentar a gente de su red" : ""}`);
      break;
    }
  }

  // 3. Contratación y selección.
  if (wantsJob(mi) && ci) {
    const sameArea = !!cp && !!me.pro && cp.area === me.pro.area;
    if (ci.contratando.startsWith("Sí")) R("contrata", sameArea ? 24 : 12, `Busca gente para su equipo${sameArea ? " en tu campo" : ""}, y tú buscas un cambio`, `Está contratando (${ci.contratando.replace("Sí, ", "")})${sameArea ? `, en tu área: ${cp!.area}` : ""}`);
    else if (ci.contratando.startsWith("No decido") && sameArea) R("contrata", 8, "Influye en quién entra en su equipo, en tu campo", `Influye en las contrataciones de su equipo, en ${cp!.area}`);
    if (cp && RECRUITER.test(cp.rol)) R("selecciona", 14, "Se dedica a encontrar gente para empresas", `Se dedica a selección: ${cp.rol}`);
  }

  // 4. Lo que buscas (P11) frente a lo que es o sabe la otra persona; mentoría (P10 con P22).
  const wantKw = mi ? keywords(mi.busca) : new Set<string>();
  const theirKw = keywords(`${cp ? `${cp.rol} ${cp.sector}` : ""} ${ci?.temaMentoria ?? ""}`);
  const overlap = [...wantKw].filter((w) => theirKw.has(w));
  if (mi && (has(mi, "Encontrar mentor/a") || has(mi, "Aprender de gente de mi sector") || has(mi, "Cambiar de sector")) && ci?.temaMentoria) {
    const sameArea = !!cp && !!me.pro && cp.area === me.pro.area;
    if (sameArea || overlap.length >= 2) R("mentoria", 10 + Math.min(overlap.length, 3) * 3, `Puede orientarte: «${clip(ci.temaMentoria, 70)}»`);
  }
  if (mi && overlap.length >= 2) R("afinidad", Math.min(overlap.length * 4, 16), "Encaja con el perfil que buscas", `Encaja con el perfil que buscas: ${cp ? cp.rol.toLowerCase() : `orienta en «${clip(ci?.temaMentoria ?? "", 70)}»`}`);
  if (has(mi, "Preparar entrevistas con alguien de dentro") && offers(ci, "Preparar entrevistas")) {
    const inside = !!cp && cp.historial.some((h) => h.actual && mi!.empresasObjetivo.some((t) => jobAt({ ...cp, historial: [h] }, t)));
    R("entrevistas", inside ? 14 : 6, inside ? "Se ofrece a preparar entrevistas, y es de dentro" : "Se ofrece a preparar entrevistas");
  }

  // 5. Negocio: clientes, socios, inversión, talento.
  if (has(mi, "Conseguir clientes") && has(ci, "Encontrar proveedores o partners")) R("clientes", 14, "Busca proveedores, y tú buscas clientes");
  if (has(mi, "Encontrar proveedores o partners") && has(ci, "Conseguir clientes")) R("clientes", 10, "Busca clientes, y tú buscas proveedores");
  if (has(mi, "Encontrar cofundador/a o socios") && has(ci, "Encontrar cofundador/a o socios")) R("socios", 14, "También busca con quién montar algo");
  if (has(mi, "Levantar inversión")) {
    if (offers(ci, "Invertir o asesorar a startups")) R("inversion", 20, "Invierte o asesora a startups, y tú buscas inversión");
    else if (cp && INVESTOR.test(`${cp.rol} ${cp.sector}`)) R("inversion", 18, "Trabaja en inversión, y tú buscas inversión", `Trabaja en inversión (${cp.rol.toLowerCase()}), y tú buscas inversión`);
  }
  if (has(mi, "Contratar talento") && wantsJob(ci)) {
    const sameArea = !!cp && !!me.pro && cp.area === me.pro.area;
    const fits = !!cp && !!mi && [...keywords(cp.rol)].some((w) => wantKw.has(w));
    const pts = fits ? 16 : sameArea ? 12 : 4;
    R("talento", pts, `Busca un cambio${fits ? " y encaja con quien quieres contratar" : sameArea ? " en tu campo" : ""}, y tú estás contratando`, `Quiere cambiar de trabajo${cp ? ` (hoy: ${cp.rol.toLowerCase()})` : ""}, y tú estás contratando`);
  }

  // 6. Sector que te interesa (dicho en la conversación) frente a su sector.
  if (mi?.sectoresInteres.length && cp) {
    const s = mi.sectoresInteres.find((x) => { const n = norm(x); return n.length > 3 && (norm(cp.sector).includes(n) || norm(cp.area).includes(n) || n.includes(norm(cp.sector))); });
    if (s) R("sector", 10, "Trabaja en un sector que te interesa", `Trabaja en ${cp.sector.toLowerCase()}, un sector que te interesa`);
  }

  // 7. Camino cálido o reencuentro (relaciones del kit).
  if (me.kitId && c.kitId) {
    const mine = idx.get(me.kitId) ?? [];
    const direct = mine.find((r) => otherEnd(r, me.kitId!) === c.kitId);
    if (direct) {
      const stale = STALE.has(direct.ultimoContacto);
      const texto = direct.tipo === "Contacto online sin trato"
        ? "Ya estáis conectados por LinkedIn, pero sin trato: hoy podéis poneros cara"
        : `Ya os conocéis ${how(direct)}${stale ? `, pero no habláis desde ${direct.ultimoContacto.toLowerCase()}` : ""}`;
      R("reconectar", stale ? 10 : 6, texto);
    } else {
      let best: { via: string; score: number; r1: Relation; r2: Relation } | null = null;
      for (const r1 of mine) {
        const v = otherEnd(r1, me.kitId);
        for (const r2 of idx.get(v) ?? []) {
          if (otherEnd(r2, v) !== c.kitId) continue;
          const s = trustRank(r1) + trustRank(r2);
          if (!best || s > best.score) best = { via: v, score: s, r1, r2 };
        }
      }
      if (best) R("camino_calido", best.score >= 2 ? 12 : 7, `Os une ${ctx.names[best.via] ?? "un contacto"}: tú le conoces ${how(best.r1)} y ${c.first}, ${how(best.r2)}`);
    }
  }

  // 8. Coincidisteis en una empresa (historial laboral).
  if (me.pro && cp) for (const a of me.pro.historial) {
    if (!a.empresaId) continue;
    const b = cp.historial.find((h) => h.empresaId === a.empresaId);
    if (!b) continue;
    const e1 = a.fin || "9999", e2 = b.fin || "9999";
    if (a.inicio <= e2 && b.inicio <= e1) {
      const from = a.inicio > b.inicio ? a.inicio : b.inicio, to = e1 < e2 ? e1 : e2;
      R("coincidieron", 12, `Trabajasteis a la vez en la misma empresa (${year(from)}–${to === "9999" ? "hoy" : year(to)})`, `Coincidisteis en ${a.empresa} (${year(from)}–${to === "9999" ? "hoy" : year(to)})`);
    } else R("coincidieron", 6, "Los dos pasasteis por la misma empresa, en años distintos", `Los dos pasasteis por ${a.empresa}, en años distintos`);
    break;
  }

  // 9. Ciudad (Luma), solo si es un objetivo explícito.
  if (has(mi, "Conocer gente en mi ciudad") && me.ciudad && c.ciudad === me.ciudad) R("ciudad", 6, `Vive en ${c.ciudad}, como tú`);

  return out.sort((x, y) => y.puntos - x.puntos);
}

const sum = (rs: Reason[]) => rs.reduce((s, r) => s + r.puntos, 0);
/** Peso de lo personal: una coincidencia fuerte (mismo sitio y año) vale 15 puntos. */
const PERSONAL_WEIGHT = 5;

export function pair(meA: Attendee, cA: Attendee, ctx: Ctx, idx = relIndex(ctx), metIds = new Set<string>()): MatchView {
  const me = shared(meA), c = shared(cA);
  const bothLinkedIn = !!me.pro && !!c.pro;
  const safe = (rs: Reason[]) => (bothLinkedIn ? rs : rs.map((r) => ({ ...r, texto: r.corto })));
  const reasons = safe(reasonsFor(me, c, ctx, idx));
  const reverse = safe(reasonsFor(c, me, ctx, idx));
  const personalOn = consent(meA).personal && consent(cA).personal;
  const shared_ = personalOn
    ? matchFacts(meA.facts, { ...cA, facts: cA.facts.filter((f) => f.visible) }).map((m) => ({ text: m.text, label: m.theirs.label, category: m.theirs.category, strong: m.strong, score: m.score }))
    : [];
  const proPoints = sum(reasons);
  const personalPoints = Math.round(shared_.reduce((s, m) => s + m.score, 0) * PERSONAL_WEIGHT);
  const reciprocity = Math.min(Math.round(sum(reverse) * 0.3), 15);
  return { id: cA.id, score: proPoints + personalPoints + reciprocity, proPoints, personalPoints, reciprocity, reasons, reverse, shared: shared_, met: metIds.has(cA.id) };
}

/** Toda la sala ordenada por lo bien que os puede venir hablar. */
export function rank(me: Attendee, others: Attendee[], ctx: Ctx, metIds = new Set<string>()): MatchView[] {
  const idx = relIndex(ctx);
  return others
    .filter((o) => o.id !== me.id)
    .map((o) => pair(me, o, ctx, idx, metIds))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

export { isRecommended as isMatch } from "../src/lib/types.ts";
