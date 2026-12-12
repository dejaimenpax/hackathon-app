// "La sala, antes y ahora": el mapa de relaciones del panel del organizador.
// - Antes: relaciones que ya existían (relaciones.json del kit) entre invitados que comparten su LinkedIn
//   (su red de contactos va con el LinkedIn; quien no ha hecho el onboarding no ha dado permiso y no se dibuja).
// - Ahora: encuentros confirmados en el evento (los de la demo en directo y los simulados del seed).
// Los nodos se agrupan por lo que busca y ofrece cada uno (solo si comparte sus respuestas) y se colocan
// con un layout de fuerzas pequeño y determinista (semilla fija): sale igual en cada recarga.
// Privacidad: ningún nodo lleva nombre salvo quien ha activado "Aparecer con mi nombre en el mapa de la sala".
// Nunca se envía el contenido de notas ni mensajes, ni ids reales: los nodos se numeran.
import { isRecommended, RECO, type Attendee, type Consent } from "../src/lib/types.ts";
import { rank, type Ctx, type Relation } from "./encaje.ts";

export interface Meeting { a: string; b: string; at: string; eventCode: string; simulated?: boolean }

export const GROUPS = [
  { key: "inversion", label: "Inversión" },
  { key: "contratar", label: "Contratar" },
  { key: "clientes", label: "Clientes y socios" },
  { key: "trabajo", label: "Cambio de trabajo" },
  { key: "sector", label: "Cambio de sector" },
  { key: "mentoria", label: "Aprender y mentoría" },
  { key: "privado", label: "No ha contado qué busca" },
  { key: "pendiente", label: "Aún sin onboarding" },
] as const;
export type GroupKey = (typeof GROUPS)[number]["key"];

const TRABAJO = ["Cambiar de trabajo", "Preparar entrevistas con alguien de dentro", "Volver al mercado laboral", "Mudarme de ciudad o país"];
// Aprender de su sector, mentor y conocer gente o ganar visibilidad: en la sala son el mismo grupo.
const MENTORIA = ["Encontrar mentor/a", "Aprender de gente de mi sector", "Conocer gente en mi ciudad", "Ganar visibilidad"];
const CLIENTES = ["Conseguir clientes", "Encontrar proveedores o partners", "Encontrar cofundador/a o socios"];

/**
 * Grupo por lo que busca y ofrece (P10, P22, P23): primero quien invierte o levanta inversión, luego quien
 * contrata, quien busca clientes o socios y, si no, su primer objetivo. Sin sus respuestas compartidas, no se le agrupa.
 */
export function groupOf(a: Attendee, consent: Consent): GroupKey {
  const i = consent.chat ? a.intent : undefined;
  if (!i || (!i.objetivos.length && !i.puedeAyudar.length)) return "privado";
  const o = i.objetivos;
  if (o.includes("Levantar inversión") || i.puedeAyudar.includes("Invertir o asesorar a startups")) return "inversion";
  if (i.contratando.startsWith("Sí") || o.includes("Contratar talento")) return "contratar";
  if (o.some((x) => CLIENTES.includes(x))) return "clientes";
  for (const x of o) {
    if (TRABAJO.includes(x)) return "trabajo";
    if (x === "Cambiar de sector") return "sector";
    if (MENTORIA.includes(x)) return "mentoria";
  }
  return i.puedeAyudar.includes("Dar trabajo o encargos") ? "contratar" : "mentoria";
}

/* ---------- Determinismo ---------- */

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
const SEED = "coincide-sala-v1";

/* ---------- Encuentros simulados para la demo ---------- */

/**
 * Encuentros entre invitados del seed que encajan según encaje.ts: solo parejas que Coincide le
 * recomienda a alguno de los dos (entre sus 12), elegidas de mayor a menor puntuación con un poco de
 * azar fijo y como mucho 3 por persona. Deterministas: siempre los mismos para los mismos datos.
 */
export function simulateMeetings(people: Attendee[], ctx: Ctx, code: string, target = 28, now = Date.now()): Meeting[] {
  const seeds = people.filter((a) => a.seed && !a.demoMe);
  const cand = new Map<string, number>();
  for (const a of seeds) {
    for (const m of rank(a, seeds, ctx).filter(isRecommended).slice(0, RECO.max)) {
      const k = [a.id, m.id].sort().join("|");
      cand.set(k, Math.max(cand.get(k) ?? 0, m.score));
    }
  }
  const r = rng(hash(SEED));
  const pool = [...cand].sort((x, y) => x[0].localeCompare(y[0])).map(([k, s]) => ({ k, w: s * (0.6 + r() * 0.8) }));
  const deg = new Map<string, number>();
  const d = (id: string) => deg.get(id) ?? 0;
  // Quien aún no ha saludado a nadie tiene algo más de prioridad: en una sala real la gente reparte sus saludos.
  const weight = ({ k, w }: { k: string; w: number }) => { const [a, b] = k.split("|"); return w * (d(a) ? 1 : 1.35) * (d(b) ? 1 : 1.35); };
  const out: Meeting[] = [];
  while (out.length < target) {
    let best = -1;
    for (let i = 0; i < pool.length; i++) {
      const [a, b] = pool[i].k.split("|");
      if (d(a) >= 3 || d(b) >= 3) continue;
      if (best < 0 || weight(pool[i]) > weight(pool[best])) best = i;
    }
    if (best < 0) break;
    const [{ k }] = pool.splice(best, 1);
    const [a, b] = k.split("|");
    deg.set(a, d(a) + 1); deg.set(b, d(b) + 1);
    out.push({ a, b, at: "", eventCode: code, simulated: true });
  }
  // Repartidos en las dos últimas horas, del más antiguo al más reciente.
  out.forEach((m, i) => { m.at = new Date(now - (130 - i * 4 - Math.floor(r() * 3)) * 60000).toISOString(); });
  return out;
}

/* ---------- Layout ---------- */

/** Posiciones locales de un grupo (centro en 0,0; distancia típica entre vecinos ≈ 1). Fuerzas simples, semilla fija. */
function layoutGroup(ids: string[], links: [string, string][], key: string) {
  const n = ids.length;
  const r = rng(hash(SEED + key));
  const golden = Math.PI * (3 - Math.sqrt(5));
  // Arranque en espiral (girasol) con un poco de ruido: sin solapes desde el principio.
  const p = ids.map((_, i) => {
    const rad = 0.62 * Math.sqrt(i + 0.5), th = i * golden;
    return { x: rad * Math.cos(th) + (r() - 0.5) * 0.1, y: rad * Math.sin(th) + (r() - 0.5) * 0.1 };
  });
  const idx = new Map(ids.map((id, i) => [id, i]));
  const L = links.flatMap(([a, b]) => (idx.has(a) && idx.has(b) ? [[idx.get(a)!, idx.get(b)!] as const] : []));
  for (let it = 0; it < 260; it++) {
    const cool = 1 - it / 260;
    const f = p.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = p[i].x - p[j].x, dy = p[i].y - p[j].y;
      const d2 = Math.max(dx * dx + dy * dy, 0.01), d = Math.sqrt(d2);
      const rep = 0.09 / d2 + (d < 1 ? (1 - d) * 0.5 : 0); // repulsión + separación mínima
      f[i].x += (dx / d) * rep; f[i].y += (dy / d) * rep; f[j].x -= (dx / d) * rep; f[j].y -= (dy / d) * rep;
    }
    for (const [i, j] of L) { // muelles suaves para quien ya se conocía
      const dx = p[j].x - p[i].x, dy = p[j].y - p[i].y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      const s = (d - 1.1) * 0.06;
      f[i].x += (dx / d) * s; f[i].y += (dy / d) * s; f[j].x -= (dx / d) * s; f[j].y -= (dy / d) * s;
    }
    for (let i = 0; i < n; i++) { // gravedad al centro del grupo
      f[i].x -= p[i].x * 0.05; f[i].y -= p[i].y * 0.05;
      const m = Math.hypot(f[i].x, f[i].y), cap = 0.25 * cool + 0.02;
      const k = m > cap ? cap / m : 1;
      p[i].x += f[i].x * k; p[i].y += f[i].y * k;
    }
  }
  const cx = p.reduce((s, q) => s + q.x, 0) / (n || 1), cy = p.reduce((s, q) => s + q.y, 0) / (n || 1);
  const pos = p.map((q) => ({ x: +(q.x - cx).toFixed(3), y: +(q.y - cy).toFixed(3) }));
  const radius = Math.max(0.5, ...pos.map((q) => Math.hypot(q.x, q.y)));
  return { pos, radius: +radius.toFixed(3) };
}

/* ---------- El mapa ---------- */

export interface MapNode {
  i: number; g: GroupKey; x: number; y: number;
  /** Solo si la persona ha activado "Aparecer con mi nombre en el mapa de la sala". */
  name?: string;
  onboarded: boolean; meetings: number; island: boolean; bridge: boolean;
}
export interface MapLink { a: number; b: number; simulated?: boolean; cross?: boolean; opened?: boolean }

interface Input {
  people: Attendee[];
  guests: { id: string; name: string }[];
  relations: Relation[];
  meetings: Meeting[];
  consentOf: (a: Attendee) => Consent;
}

export function buildMap({ people, guests, relations, meetings, consentOf }: Input) {
  const kitOf = (a: Attendee) => a.pro?.kitId ?? a.id;
  const byKit = new Map<string, Attendee>();
  for (const a of people) if (consentOf(a).linkedin) byKit.set(kitOf(a), a);
  const group = new Map<string, GroupKey>(people.map((a) => [a.id, groupOf(a, consentOf(a))]));

  // Antes: relaciones del kit entre dos invitados que comparten su LinkedIn.
  const seen = new Set<string>();
  const before: [string, string][] = [];
  for (const r of relations) {
    const a = byKit.get(r.a), b = byKit.get(r.b);
    if (!a || !b || a.id === b.id) continue;
    const k = [a.id, b.id].sort().join("|");
    if (!seen.has(k)) { seen.add(k); before.push([a.id, b.id]); }
  }
  // A qué grupos conocía ya cada persona (por sus relaciones previas en la sala).
  const knownGroups = new Map<string, Set<GroupKey>>();
  for (const [a, b] of before) for (const [x, y] of [[a, b], [b, a]]) {
    if (!knownGroups.has(x)) knownGroups.set(x, new Set());
    knownGroups.get(x)!.add(group.get(y)!);
  }
  const knowsInto = (id: string, g: GroupKey) => knownGroups.get(id)?.has(g) ?? false;

  // Ahora: encuentros entre personas del mapa.
  const ids = new Set(people.map((a) => a.id));
  const now = meetings.filter((m) => ids.has(m.a) && ids.has(m.b));
  const grouped = (id: string) => group.get(id) !== "privado";
  const links = now.map((m) => {
    const ga = group.get(m.a)!, gb = group.get(m.b)!;
    const cross = ga !== gb && grouped(m.a) && grouped(m.b);
    // "Une grupos que antes no se hablaban": ninguno de los dos conocía a nadie del grupo del otro.
    const opened = cross && !knowsInto(m.a, gb) && !knowsInto(m.b, ga);
    return { m, cross, opened };
  });
  const deg = new Map<string, number>();
  for (const { m } of links) { deg.set(m.a, (deg.get(m.a) ?? 0) + 1); deg.set(m.b, (deg.get(m.b) ?? 0) + 1); }
  // Puentes: sus encuentros llegan a gente de dos o más grupos distintos del suyo y al menos uno abre un grupo nuevo.
  const reach = new Map<string, Set<GroupKey>>();
  for (const { m, cross } of links) if (cross) for (const [x, y] of [[m.a, m.b], [m.b, m.a]]) {
    if (!reach.has(x)) reach.set(x, new Set());
    reach.get(x)!.add(group.get(y)!);
  }
  const isBridge = (id: string) => (reach.get(id)?.size ?? 0) >= 2 && links.some(({ m, opened }) => opened && (m.a === id || m.b === id));

  // Nodos: invitados con onboarding por grupo y, aparte, los inscritos que aún no lo han hecho.
  const members = new Map<GroupKey, string[]>();
  for (const a of [...people].sort((x, y) => x.id.localeCompare(y.id))) {
    const g = group.get(a.id)!;
    if (!members.has(g)) members.set(g, []);
    members.get(g)!.push(a.id);
  }
  const guestIds = guests.map((g) => `guest:${g.id}`).sort();
  if (guestIds.length) members.set("pendiente", guestIds);

  const nodes: MapNode[] = [];
  const index = new Map<string, number>();
  const groups = GROUPS.filter((g) => members.has(g.key)).map((g) => {
    const list = members.get(g.key)!;
    const lay = layoutGroup(list, before, g.key);
    list.forEach((id, k) => {
      const a = people.find((p) => p.id === id);
      const met = deg.get(id) ?? 0;
      index.set(id, nodes.length);
      nodes.push({
        i: nodes.length, g: g.key, ...lay.pos[k],
        name: a && consentOf(a).mapName ? a.name : undefined,
        onboarded: !!a, meetings: met, island: !!a && met === 0, bridge: !!a && isBridge(id),
      });
    });
    return { key: g.key, label: g.label, n: list.length, radius: lay.radius, onboarded: g.key !== "pendiente" };
  });

  const linkOut: MapLink[] = links.map(({ m, cross, opened }) => ({
    a: index.get(m.a)!, b: index.get(m.b)!,
    ...(m.simulated ? { simulated: true } : {}), ...(cross ? { cross: true } : {}), ...(opened ? { opened: true } : {}),
  }));
  const label = (k: GroupKey) => GROUPS.find((g) => g.key === k)!.label;
  const openedPairs = new Map<string, number>();
  for (const { m, opened } of links) if (opened) {
    const k = [label(group.get(m.a)!), label(group.get(m.b)!)].sort().join(" ↔ ");
    openedPairs.set(k, (openedPairs.get(k) ?? 0) + 1);
  }
  const onboarded = people.length;
  return {
    groups,
    nodes,
    before: before.map(([a, b]) => [index.get(a)!, index.get(b)!] as [number, number]),
    now: linkOut,
    summary: {
      registered: onboarded + guests.length,
      onboarded,
      guests: guests.length,
      before: before.length,
      /** Invitados con onboarding que no conocían a nadie de la sala antes del evento. */
      alone: people.filter((a) => !knownGroups.has(a.id)).length,
      meetings: links.length,
      live: links.filter(({ m }) => !m.simulated).length,
      simulated: links.filter(({ m }) => m.simulated).length,
      peopleMet: deg.size,
      islands: nodes.filter((n) => n.island).length,
      bridges: nodes.filter((n) => n.bridge).length,
      named: nodes.filter((n) => n.name).length,
      cross: links.filter((l) => l.cross).length,
      opened: links.filter((l) => l.opened).length,
      openedPairs: [...openedPairs].map(([pair, n]) => ({ pair, n })).sort((x, y) => y.n - x.n || x.pair.localeCompare(y.pair)),
    },
  };
}
export type SalaMap = ReturnType<typeof buildMap>;
