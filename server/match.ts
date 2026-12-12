// Motor de sinergias profesionales: puntuación determinista, explicable punto a punto.
// Cada razón suma puntos fijos y lleva un texto con el dato que la justifica.
import type { Match, Person, Reason, Relation } from "../src/lib/types.ts";
import { card, companyName, getPerson, seed } from "./data.ts";

const STOP = new Set(
  `alguien algun alguna algunas algunos ante antes aqui asi aunque bien cada como con contra cual cuando del desde donde durante ella ellas ellos entre esta estas este esto estos hace hacer hasta hay mejor mismo mucho muy nada otra otras otro otros para pero poco porque puede pueda quien quiero sea ser sobre solo tambien tener tengo todo todos tras una unas uno unos que mas les los las por sus nos ese esa esos esas eso gente persona personas empresa empresas trabajo trabaja trabajar algo cosas sector area alguno ayudar ayude orientar orientarme decir conocer contactos contacto busco buscar queria quisiera gustaria seria estar sido tiene tienen haya hayan aqui alli mientras despues primero primera tecnica tecnicas tecnico tecnicos contratar contraten contrata conseguir consiga cuente cuenten cuenta pruebas prueba anos experiencia mundo dentro ciudad madrid barcelona valencia sevilla bilbao`.split(/\s+/),
);

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

const ACRONYMS = new Set(["cto", "ceo", "cpo", "cfo", "coo", "cmo", "pm", "qa", "ux", "ui", "ia", "ml", "sap", "rrhh", "seo", "sdr"]);

export function keywords(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of norm(text).split(/[^a-z0-9+]+/)) {
    // Siglas de puesto (CTO, CPO, PM, QA, UX...), también en plural ("CTOs").
    const acr = ACRONYMS.has(w) ? w : w.endsWith("s") && ACRONYMS.has(w.slice(0, -1)) ? w.slice(0, -1) : null;
    if (acr) {
      out.add(acr);
      continue;
    }
    if (w.length < 4 || STOP.has(w)) continue;
    out.add(w.slice(0, 6));
  }
  return out;
}

const RECRUITER = /selecci|recruit|talent|headhunt/i;
const isRecruiter = (p: Person) => RECRUITER.test(p.rol);
const wantsJob = (p: Person) =>
  p.objetivos.includes("Cambiar de trabajo") || p.situacion === "Buscando empleo" || p.situacion === "Empleado/a y buscando cambio";
const year = (ym: string) => (ym ? ym.slice(0, 4) : "hoy");

const relIndex = new Map<string, Relation[]>();
for (const r of seed.relations) {
  (relIndex.get(r.a) ?? relIndex.set(r.a, []).get(r.a)!).push(r);
  (relIndex.get(r.b) ?? relIndex.set(r.b, []).get(r.b)!).push(r);
}
const other = (r: Relation, id: string) => (r.a === id ? r.b : r.a);
const STALE = new Set(["Hace 6-12 meses", "Hace 1-3 años", "Hace más de 3 años"]);
const trustRank = (r: Relation) => (r.confianza === "Sí" ? 2 : r.confianza === "Quizá" ? 1 : 0) + (r.cercania !== "Débil" ? 1 : 0);

const first = (p: Person) => p.nombre.split(" ")[0];

/** Razones por las que `me` debería hablar con `c` (lo que `me` gana). */
export function reasonsFor(me: Person, c: Person): Reason[] {
  const out: Reason[] = [];
  const cur = c.historial.filter((h) => h.actual).map((h) => h.empresa_id);

  // 1. Trabaja o trabajó en una empresa a la que quieres llegar (P26 + historial).
  for (const t of me.empresasObjetivo) {
    if (!t) continue;
    const job = c.historial.find((h) => h.empresa_id === t);
    if (!job) continue;
    const n = companyName(t);
    if (job.actual) out.push({ kind: "empresa_objetivo", puntos: 40, texto: `Trabaja en ${n}, una de tus empresas objetivo (${job.puesto})`, puente: n });
    else out.push({ kind: "empresa_objetivo", puntos: 18, texto: `Trabajó en ${n}, una de tus empresas objetivo (${year(job.inicio)}–${year(job.fin)})`, puente: n });
  }

  // 2. Conoce a alguien que trabaja hoy en una de tus empresas objetivo (relaciones + historial).
  if (!out.some((r) => r.kind === "empresa_objetivo" && r.puntos === 40)) {
    for (const r of relIndex.get(c.id) ?? []) {
      const y = getPerson(other(r, c.id));
      if (!y || y.id === me.id) continue;
      const hit = y.historial.find((h) => h.actual && me.empresasObjetivo.includes(h.empresa_id));
      if (!hit) continue;
      const n = companyName(hit.empresa_id);
      const pts = c.puedeAyudar.includes("Presentar a gente de mi red") ? 16 : 9;
      out.push({
        kind: "puente_empresa",
        puntos: pts,
        texto: `Conoce a ${y.nombre}, que trabaja en ${n}${pts === 16 ? " y ofrece presentar a gente de su red" : ""}`,
        puente: n,
      });
      break;
    }
  }

  // 3. Contratación y selección.
  if (wantsJob(me)) {
    if (c.contratando.startsWith("Sí")) {
      const cuando = c.contratando.replace("Sí, ", "");
      const same = c.area === me.area;
      out.push({ kind: "contrata", puntos: same ? 24 : 12, texto: `Está contratando (${cuando})${same ? ` en tu área, ${c.area}` : ""}` });
    } else if (c.contratando.startsWith("No decido") && c.area === me.area) {
      out.push({ kind: "contrata", puntos: 8, texto: `Influye en las contrataciones de su equipo, en ${c.area}` });
    }
    if (isRecruiter(c)) out.push({ kind: "selecciona", puntos: 14, texto: `Se dedica a selección: ${c.rol}` });
  }

  // 4. Mentoría (P10 de uno con P22 del otro) y afinidad entre lo que buscas (P11) y lo que es la otra persona.
  const wantKw = keywords(me.busca);
  const theirKw = keywords(`${c.rol} ${c.sector} ${c.temaMentoria}`);
  const overlap = [...wantKw].filter((w) => theirKw.has(w));
  if (me.objetivos.some((o) => o === "Encontrar mentor/a" || o === "Aprender de gente de mi sector" || o === "Cambiar de sector")) {
    if (c.area === me.area || overlap.length >= 2) {
      out.push({ kind: "mentoria", puntos: 10 + Math.min(overlap.length, 3) * 3, texto: `Ofrece mentoría en «${c.temaMentoria}»` });
    }
  }
  if (overlap.length >= 2) {
    out.push({ kind: "afinidad", puntos: Math.min(overlap.length * 4, 16), texto: `Encaja con lo que buscas: «${clip(me.busca, 90)}»` });
  }
  if (me.objetivos.includes("Preparar entrevistas con alguien de dentro") && c.puedeAyudar.includes("Preparar entrevistas")) {
    const inside = cur.some((e) => me.empresasObjetivo.includes(e));
    out.push({ kind: "entrevistas", puntos: inside ? 14 : 6, texto: inside ? "Se ofrece a preparar entrevistas, y es de dentro" : "Se ofrece a preparar entrevistas" });
  }

  // 5. Negocio: clientes, socios, inversión, talento.
  if (me.objetivos.includes("Conseguir clientes") && c.objetivos.includes("Encontrar proveedores o partners"))
    out.push({ kind: "clientes", puntos: 14, texto: "Busca proveedores o partners, y tú buscas clientes" });
  if (me.objetivos.includes("Encontrar proveedores o partners") && c.objetivos.includes("Conseguir clientes"))
    out.push({ kind: "clientes", puntos: 10, texto: "Busca clientes, y tú buscas proveedores o partners" });
  if (me.objetivos.includes("Encontrar cofundador/a o socios") && c.objetivos.includes("Encontrar cofundador/a o socios"))
    out.push({ kind: "socios", puntos: 14, texto: "También busca cofundador/a o socios" });
  if (me.objetivos.includes("Levantar inversión") && c.puedeAyudar.includes("Invertir o asesorar a startups"))
    out.push({ kind: "inversion", puntos: 20, texto: "Invierte o asesora a startups" });
  if (me.objetivos.includes("Contratar talento") && wantsJob(c))
    out.push({ kind: "talento", puntos: c.area === me.area ? 16 : 8, texto: `Busca cambiar de trabajo (${c.rol})` });

  // 6. Camino cálido o reencuentro (relaciones).
  const mine = relIndex.get(me.id) ?? [];
  const direct = mine.find((r) => other(r, me.id) === c.id);
  if (direct) {
    if (STALE.has(direct.ultimoContacto))
      out.push({ kind: "reconectar", puntos: 10, texto: `Ya os conocéis (${direct.tipo.toLowerCase()}), pero el último contacto fue ${direct.ultimoContacto.toLowerCase()}` });
  } else {
    let best: { via: Person; score: number; r1: Relation; r2: Relation } | null = null;
    for (const r1 of mine) {
      const vid = other(r1, me.id);
      for (const r2 of relIndex.get(vid) ?? []) {
        if (other(r2, vid) !== c.id) continue;
        const via = getPerson(vid);
        if (!via) continue;
        const s = trustRank(r1) + trustRank(r2);
        if (!best || s > best.score) best = { via, score: s, r1, r2 };
      }
    }
    if (best) {
      out.push({
        kind: "camino_calido",
        puntos: best.score >= 2 ? 12 : 7,
        texto: `Os une ${best.via.nombre}: tú ${best.via.genero === "Mujer" ? "la" : "lo"} conoces (${best.r1.contexto}) y ${first(c)} también (${best.r2.contexto})`,
        puente: best.via.nombre,
      });
    }
  }

  // 7. Coincidisteis en una empresa (historial laboral).
  for (const a of me.historial) {
    if (!a.empresa_id) continue;
    const b = c.historial.find((h) => h.empresa_id === a.empresa_id);
    if (!b || me.empresasObjetivo.includes(a.empresa_id)) continue;
    const s1 = a.inicio, e1 = a.fin || "9999", s2 = b.inicio, e2 = b.fin || "9999";
    const n = companyName(a.empresa_id);
    if (s1 <= e2 && s2 <= e1) {
      const from = s1 > s2 ? s1 : s2;
      const to = e1 < e2 ? e1 : e2;
      out.push({ kind: "coincidieron", puntos: 12, texto: `Coincidisteis en ${n} (${year(from)}–${to === "9999" ? "hoy" : year(to)})`, puente: n });
    }
    else out.push({ kind: "coincidieron", puntos: 6, texto: `Los dos pasasteis por ${n}, en años distintos`, puente: n });
    break;
  }

  // 8. Ciudad, solo si es un objetivo explícito.
  if (me.objetivos.includes("Conocer gente en mi ciudad") && c.ciudad === me.ciudad)
    out.push({ kind: "ciudad", puntos: 6, texto: `Vive en ${c.ciudad}, como tú` });

  return out.sort((x, y) => y.puntos - x.puntos);
}

const sum = (rs: Reason[]) => rs.reduce((s, r) => s + r.puntos, 0);

/** Puntúa a todos los asistentes y devuelve las mejores sinergias, con la reciprocidad como desempate. */
export function rankMatches(me: Person, people: Person[], limit = 5): { matches: Match[]; evaluados: number } {
  const scored: Match[] = [];
  let evaluados = 0;
  for (const c of people) {
    if (c.id === me.id) continue;
    evaluados++;
    const reasons = reasonsFor(me, c);
    // Hace falta al menos una razón profesional; vivir en la misma ciudad no basta.
    if (!reasons.some((r) => r.kind !== "ciudad")) continue;
    const reverse = reasonsFor(c, me);
    const score = sum(reasons) + Math.min(Math.round(sum(reverse) * 0.3), 15);
    scored.push({ persona: card(c), score, reasons, reverse });
  }
  scored.sort((a, b) => b.score - a.score || a.persona.id.localeCompare(b.persona.id));
  return { matches: scored.slice(0, limit), evaluados };
}

export function pairMatch(me: Person, c: Person): Match {
  const reasons = reasonsFor(me, c);
  const reverse = reasonsFor(c, me);
  return { persona: card(c), score: sum(reasons) + Math.min(Math.round(sum(reverse) * 0.3), 15), reasons, reverse };
}

export function clip(s: string, n: number) {
  const t = s.trim();
  return t.length <= n ? t : t.slice(0, t.lastIndexOf(" ", n)).replace(/[,.;:]$/, "") + "…";
}

export { isRecruiter, wantsJob };
