import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { P10, P22, P23, type Category, type Fact } from "../src/lib/types.ts";

// Sonnet para conversación y redacción: rápido y barato. Se cambia con CLAUDE_MODEL.
export const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";

let client: Anthropic | null = null;
/** Hay clave de Claude configurada. */
export const claudeKey = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
/** Interruptor de la demo para enseñar el modo respaldo sin tocar la clave (no se guarda: vuelve a encendido al reiniciar). */
let forcedOff = false;
export const setClaudeOff = (off: boolean) => { forcedOff = off; };
export function claudeEnabled() {
  return !forcedOff && claudeKey();
}
export function getClient() {
  // Las claves de usuario (sk-ant-usr…) no van atadas a un workspace: hay que indicarlo en cada petición.
  const ws = process.env.ANTHROPIC_WORKSPACE_ID;
  return (client ??= new Anthropic(ws ? { defaultHeaders: { "anthropic-workspace-id": ws } } : {}));
}

/** Respuestas cortas y estructuradas: esfuerzo bajo y, en Sonnet 5.5, sin pensamiento extendido. */
export function fast() {
  return {
    model: MODEL,
    ...(MODEL.startsWith("claude-sonnet-5-5") ? { thinking: { type: "between_tools" as const } } : {}),
  };
}

/** Contador de uso para saber cuánto gastan las pruebas (se ve en /api/health). */
export const usage = { calls: 0, input: 0, output: 0, cacheRead: 0, usd: 0 };
export function track(u: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null } | undefined, what: string) {
  if (!u) return;
  const opus = MODEL.includes("opus");
  const [inP, outP, readP] = opus ? [4, 20, 0.2] : [2, 10, 0.1];
  const created = u.cache_creation_input_tokens ?? 0, read = u.cache_read_input_tokens ?? 0;
  const usd = (u.input_tokens * inP + created * inP * 1.25 + read * readP + u.output_tokens * outP) / 1e6;
  usage.calls++; usage.input += u.input_tokens + created; usage.output += u.output_tokens; usage.cacheRead += read; usage.usd += usd;
  console.log(`[claude] ${what}: in ${u.input_tokens}+${created} cache ${read} out ${u.output_tokens} · ${usd.toFixed(4)} USD (total ${usage.usd.toFixed(3)} USD en ${usage.calls} llamadas)`);
}

const CATS = ["evento", "origen", "vivido", "viaje", "hobby", "estudios", "otro"] as const;
const FactSchema = z.object({ category: z.enum(CATS), label: z.string(), year: z.number().int().nullable() });

const FACT_RULES = `- Categorías: evento (un evento concreto al que fue: torneo, festival, congreso, maratón...), origen (de dónde es), vivido (ciudad o país donde vivió), viaje (sitio que visitó), hobby (afición o deporte), estudios (Erasmus, intercambio, colegio o programa concreto), otro.
- label corto y canónico, en español, con mayúscula inicial y sin año: "Mutua Madrid Open", "Londres", "Pádel", "Erasmus en Bolonia".
- year solo si la persona lo dice o se deduce sin duda; si no, null.
- Si un fact equivale a uno de la lista de facts que ya existen en el evento, usa exactamente ese label para que coincidan.
- Nada que la persona no haya dicho.`;

const ExtractSchema = z.object({ facts: z.array(FactSchema) });

const EXTRACT_SYSTEM = `Eres el asistente de onboarding de Coincide, una app para eventos profesionales que ayuda a la gente a encontrarse por cosas personales que tienen en común.

Del texto de la persona, saca "facts": hechos concretos y personales que puedan coincidir con los de otra persona. Reglas:
${FACT_RULES}
- No incluyas el puesto, la empresa, el sueldo ni si busca trabajo.
- Máximo 10 facts.`;

export async function extractFacts(text: string, known: string[]) {
  if (!claudeEnabled()) return { facts: ruleExtract(text), via: "reglas" };
  try {
    const res = await getClient().messages.parse({
      ...fast(),
      max_tokens: 2000,
      output_config: { effort: "low", format: zodOutputFormat(ExtractSchema) },
      system: EXTRACT_SYSTEM,
      messages: [{ role: "user", content: `Facts que ya existen en el evento: ${known.slice(0, 200).join(" · ") || "(ninguno)"}\n\nTexto de la persona:\n"""${text.slice(0, 4000)}"""` }],
    });
    track(res.usage, "facts");
    if (res.stop_reason === "refusal" || !res.parsed_output) return { facts: ruleExtract(text), via: "reglas" };
    return { facts: res.parsed_output.facts.map(toFact("claude")), via: "claude" };
  } catch (e) {
    console.error("[claude] facts:", (e as Error).message);
    return { facts: ruleExtract(text), via: "reglas" };
  }
}

/* ---------- Onboarding conversacional ---------- */

export interface Turn { q: string; a: string }
export interface OnboardInput {
  name: string;
  pro?: { rol: string; sector: string; area: string; trayectoria?: string } | null;
  transcript: Turn[];
  adaptiveAsked: number;
  known: { label: string; category: Category }[];
  companies: { id: string; nombre: string }[];
}
export interface OnboardDraft {
  objetivos: string[];
  busca: string;
  puedeAyudar: string[];
  temaMentoria: string;
  contratando: string;
  empresasObjetivo: { id?: string; nombre: string }[];
  sectoresInteres: string[];
  facts: Fact[];
  resumen: string;
}
export interface OnboardOut { draft: OnboardDraft; next: { question: string; why: string } | null; via: "claude" | "reglas" }

const MAX_ADAPTIVE = 3;

const OnboardSchema = z.object({
  objetivos: z.array(z.enum(P10)),
  busca: z.string(),
  puedeAyudar: z.array(z.enum(P22)),
  temaMentoria: z.string(),
  contratando: z.enum(P23),
  empresasInteres: z.array(z.string()),
  sectoresInteres: z.array(z.string()),
  facts: z.array(FactSchema),
  resumen: z.string(),
  siguientePregunta: z.string().nullable(),
  motivo: z.string(),
});

const ONBOARD_SYSTEM = `Eres Coincide, el asistente que entrevista a cada asistente de un evento profesional (dentro de Luma) para recomendarle a quién conocer. Emparejamos por dos cosas: sinergias profesionales (qué busca uno frente a lo que el otro es u ofrece, empresas a las que quiere llegar, sector) y cosas personales en común para romper el hielo (sitios, eventos, aficiones).

Recibes el perfil profesional si la persona lo ha compartido (en la demo viene de un dataset, como si fuera su LinkedIn) y la conversación hasta ahora. Devuelve:
- objetivos: lo que busca en el evento, solo valores de la lista permitida que la persona haya dicho o se deduzcan sin duda.
- busca: una frase en primera persona con a quién quiere conocer, con sus palabras (sirve para emparejar por palabras clave). Vacío si no lo ha dicho.
- puedeAyudar: en qué puede ayudar a otros, solo valores permitidos. "Mentoría en mi campo" si ofrece contar su experiencia.
- temaMentoria: el tema concreto en el que puede orientar, en pocas palabras. Vacío si no lo ha dicho.
- contratando: "Sí, ahora mismo" o "Sí, en los próximos 6 meses" solo si lo dice; si no, "No".
- empresasInteres: empresas, fondos u organizaciones concretas que nombra como objetivo, tal cual.
- sectoresInteres: sectores que le interesan (no el suyo, salvo que diga que busca gente de su sector).
- facts: hechos personales para coincidencias. Reglas:
${FACT_RULES}
- resumen: 1 o 2 frases en segunda persona ("Buscas…, puedes ayudar con…") que la persona revisará. Sin inventar.
- siguientePregunta: tras las preguntas fijas haces entre 1 y ${MAX_ADAPTIVE} preguntas adaptativas, una cada vez, sobre lo que más falta para emparejar bien: a qué empresas o sectores quiere llegar, qué perfil exacto busca, en qué puede ayudar, o algo personal si no ha dado ninguno. Una sola pregunta, corta (máximo 20 palabras), en español de España, tuteando, apoyándote en lo que ya ha dicho. Nada de cargos ni de datos sensibles. Si ya hay suficiente o ya has hecho las ${MAX_ADAPTIVE}, null.
- motivo: qué dato te falta y por qué preguntas eso, en una frase corta que verá la persona ("Aún no sé a qué empresas quieres llegar"). Si siguientePregunta es null, explica por qué ya basta.

Responde solo con lo que la persona ha dicho o está en su perfil. No inventes.`;

const fmt = (t: Turn[]) => t.map((x, i) => `P${i + 1}: ${x.q}\nR${i + 1}: ${x.a}`).join("\n\n");

export async function onboardTurn(input: OnboardInput): Promise<OnboardOut> {
  const rules = () => ruleOnboard(input);
  if (!claudeEnabled()) return rules();
  try {
    const res = await getClient().messages.parse({
      ...fast(),
      max_tokens: 2000,
      output_config: { effort: "low", format: zodOutputFormat(OnboardSchema) },
      system: [{ type: "text", text: ONBOARD_SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [{
        role: "user",
        content: `Nombre: ${input.name}
Perfil profesional: ${input.pro ? `${input.pro.rol} · ${input.pro.sector} (${input.pro.area}). ${input.pro.trayectoria ?? ""}` : "no lo ha compartido"}
Preguntas adaptativas hechas: ${input.adaptiveAsked} de ${MAX_ADAPTIVE}
Facts personales que ya existen en el evento: ${input.known.slice(0, 120).map((k) => k.label).join(" · ")}

Conversación:
${fmt(input.transcript).slice(0, 6000)}`,
      }],
    });
    track(res.usage, "onboarding");
    const o = res.parsed_output;
    if (res.stop_reason === "refusal" || !o) return rules();
    let next = o.siguientePregunta && input.adaptiveAsked < MAX_ADAPTIVE ? { question: o.siguientePregunta, why: o.motivo } : null;
    if (!next && input.adaptiveAsked === 0) next = rules().next; // al menos una adaptativa
    return {
      draft: {
        objetivos: o.objetivos, busca: o.busca, puedeAyudar: o.puedeAyudar, temaMentoria: o.temaMentoria, contratando: o.contratando,
        empresasObjetivo: resolveCompanies(o.empresasInteres, input.companies), sectoresInteres: o.sectoresInteres,
        facts: o.facts.map(toFact("claude")), resumen: o.resumen,
      },
      next, via: "claude",
    };
  } catch (e) {
    console.error("[claude] onboarding:", (e as Error).message);
    return rules();
  }
}

/** Empresas dichas en la conversación -> empresas del kit (para cruzarlas con historiales). */
export function resolveCompanies(names: string[], companies: { id: string; nombre: string }[]) {
  const n = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, "").trim();
  return names.filter((x) => x.trim()).map((x) => {
    const k = n(x);
    const hit = companies.find((c) => n(c.nombre) === k) ?? companies.find((c) => n(c.nombre).length > 4 && (k.includes(n(c.nombre)) || n(c.nombre).includes(k)));
    return hit ? { id: hit.id, nombre: hit.nombre } : { nombre: x.trim() };
  });
}

// ---- Sin clave o si falla la API: palabras clave y preguntas por huecos ----
const OBJ_RULES: [RegExp, string][] = [
  [/invers|inversor|ronda|serie a|financiaci|levantar/, "Levantar inversión"],
  [/contrat|fichar|head of|incorporar|busco (un|una) (perfil|responsable|director)/, "Contratar talento"],
  [/cliente/, "Conseguir clientes"],
  [/mentor/, "Encontrar mentor/a"],
  [/cambiar de trabajo|nuevo trabajo|empleo|cambio de trabajo/, "Cambiar de trabajo"],
  [/cambiar de sector/, "Cambiar de sector"],
  [/socio|cofundador/, "Encontrar cofundador/a o socios"],
  [/partner|proveedor|alianza/, "Encontrar proveedores o partners"],
  [/aprender/, "Aprender de gente de mi sector"],
  [/visibilidad|darme a conocer/, "Ganar visibilidad"],
  [/entrevista/, "Preparar entrevistas con alguien de dentro"],
];
const HELP_RULES: [RegExp, string][] = [
  [/mentor|contar|consejo|experiencia|orientar|aprendido/, "Mentoría en mi campo"],
  [/presentar|contactos|mi red|conectar/, "Presentar a gente de mi red"],
  [/\bcv\b|portfolio|perfil/, "Revisar CV, portfolio o perfil"],
  [/entrevista/, "Preparar entrevistas"],
  [/contrat|trabajo|encargo|proyectos/, "Dar trabajo o encargos"],
  [/invert|asesor|business angel/, "Invertir o asesorar a startups"],
];
const lower = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function ruleOnboard(input: OnboardInput): OnboardOut {
  const [a1 = "", a2 = "", a3 = ""] = input.transcript.map((t) => t.a);
  const extra = input.transcript.slice(3).map((t) => t.a).join(". ");
  const all = lower(input.transcript.map((t) => t.a).join(" "));
  const objetivos = OBJ_RULES.filter(([r]) => r.test(lower(`${a1} ${extra}`))).map(([, v]) => v);
  const puedeAyudar = HELP_RULES.filter(([r]) => r.test(lower(a2))).map(([, v]) => v);
  const contratando = /estoy contratando|contratando ahora|busco (un|una) head|fichar/.test(all) ? "Sí, ahora mismo" : "No";
  if (contratando.startsWith("Sí") && !objetivos.includes("Contratar talento")) objetivos.push("Contratar talento");
  if (contratando.startsWith("Sí") && !puedeAyudar.includes("Dar trabajo o encargos")) puedeAyudar.push("Dar trabajo o encargos");
  const empresas = input.companies.filter((c) => c.nombre.length > 4 && all.includes(lower(c.nombre))).slice(0, 5);
  // Primero, lo que ya existe en la sala dicho tal cual (así coincide); después, patrones.
  const personal = `${a3}. ${extra}`;
  const lp = lower(personal);
  const snapped: Fact[] = [];
  for (const k of input.known) {
    const at = lp.indexOf(lower(k.label));
    if (k.label.length < 4 || at < 0 || snapped.some((f) => lower(f.label) === lower(k.label))) continue;
    const y = lp.slice(at, at + k.label.length + 25).match(/\b(19[5-9]\d|20[0-3]\d)\b/);
    snapped.push({ id: `k${snapped.length}-${Date.now().toString(36)}`, category: k.category, label: k.label, year: y ? Number(y[1]) : null, visible: true, source: "usuario" });
  }
  const facts = [...snapped, ...ruleExtract(personal).filter((f) => !snapped.some((s) => lower(f.label).includes(lower(s.label)) || lower(s.label).includes(lower(f.label))))].slice(0, 10);
  const draft: OnboardDraft = {
    objetivos: [...new Set(objetivos)], busca: a1.trim(), puedeAyudar: [...new Set(puedeAyudar)], temaMentoria: a2.trim().slice(0, 120),
    contratando, empresasObjetivo: empresas.map((c) => ({ id: c.id, nombre: c.nombre })), sectoresInteres: [], facts,
    resumen: [objetivos.length && `Buscas: ${[...new Set(objetivos)].join(", ").toLowerCase()}.`, puedeAyudar.length && `Puedes ayudar con: ${[...new Set(puedeAyudar)].join(", ").toLowerCase()}.`].filter(Boolean).join(" "),
  };
  const asked = input.transcript.slice(3).map((t) => t.q);
  const gaps: { question: string; why: string }[] = [];
  if (!empresas.length) gaps.push({ question: "¿Hay alguna empresa, fondo o sector concreto al que te gustaría llegar?", why: "Aún no sé a qué empresas quieres llegar." });
  if (!facts.length) gaps.push({ question: "¿De dónde eres o en qué ciudades has vivido?", why: "No tengo nada personal para romper el hielo." });
  if (!objetivos.length) gaps.push({ question: "Si hoy conocieras a una sola persona, ¿qué perfil tendría?", why: "No tengo claro qué buscas." });
  const next = input.adaptiveAsked < 2 ? gaps.find((g) => !asked.includes(g.question)) ?? null : null;
  return { draft, next, via: "reglas" };
}

/* ---------- "Deberías conocer a X porque…" ---------- */

export interface WhyInput {
  meName: string;
  otherName: string;
  reasons: string[];
  reverse: string[];
  shared: string[];
  contestar?: string;
}
const WhySchema = z.object({ porque: z.string(), frase: z.string() });
const WHY_SYSTEM = `Eres Coincide. Escribes, para una persona en un evento profesional, por qué debería conocer a otra asistente y cómo empezar a hablar. Recibes motivos ya calculados (profesionales, personales y lo que la otra persona gana); no añadas ninguno.
- porque: empieza por "Deberías conocer a <nombre> porque", máximo 40 palabras, en español de España, tuteando. Junta el mejor motivo profesional con el mejor gancho personal si existen.
- frase: lo que dirías al acercarte, máximo 25 palabras, natural, que empiece por el gancho personal si lo hay y lleve a lo profesional, y que termine en pregunta. Si te dan qué le hace contestar a la otra persona, tenlo en cuenta en el tono.
- No inventes datos. Sin listas, sin comillas, sin emojis ni exclamaciones. No uses las palabras match, networking ni sinergias.`;

export async function writeWhy(w: WhyInput): Promise<{ porque: string; frase: string; via: "claude" | "reglas" }> {
  const rules = () => ruleWhy(w);
  if (!claudeEnabled() || (!w.reasons.length && !w.shared.length)) return rules();
  try {
    const res = await getClient().messages.parse({
      ...fast(),
      max_tokens: 1000,
      output_config: { effort: "low", format: zodOutputFormat(WhySchema) },
      system: [{ type: "text", text: WHY_SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [{
        role: "user",
        content: `Yo: ${w.meName}. La otra persona: ${w.otherName}.
Motivos profesionales (de más a menos peso):
${w.reasons.map((r) => `- ${r}`).join("\n") || "- (ninguno)"}
Cosas personales en común:
${w.shared.map((r) => `- ${r}`).join("\n") || "- (ninguna)"}
Lo que ${w.otherName} gana hablando conmigo:
${w.reverse.map((r) => `- ${r}`).join("\n") || "- (nada concreto)"}
${w.contestar ? `Qué le hace contestar a ${w.otherName}: ${w.contestar}` : ""}`,
      }],
    });
    track(res.usage, "porqué");
    if (res.stop_reason === "refusal" || !res.parsed_output) return rules();
    return { ...res.parsed_output, via: "claude" };
  } catch (e) {
    console.error("[claude] porqué:", (e as Error).message);
    return rules();
  }
}

const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
function ruleWhy(w: WhyInput) {
  const first = w.otherName.split(" ")[0];
  const pro = w.reasons[0], per = w.shared[0];
  const porque = `Deberías conocer a ${first} porque ${[pro && lc(pro), per && lc(per)].filter(Boolean).join(", y además ") || "coincidís en este evento"}.`;
  const frase = per
    ? `Hola, ${first}. He visto en Coincide que ${lc(per)}. ¿Cómo lo viviste?`
    : `Hola, ${first}. Coincide me ha dicho que nos viene bien hablar: ${lc(pro ?? "tenemos cosas en común")}. ¿Tienes cinco minutos?`;
  return { porque, frase, via: "reglas" as const };
}

/* ---------- Comunes ---------- */

const toFact = (source: Fact["source"]) => (f: { category: Category; label: string; year: number | null }, i: number): Fact => ({
  id: `${Date.now().toString(36)}-${i}`,
  category: f.category,
  label: f.label,
  year: f.year,
  visible: true,
  source,
});

// Modo sin clave: patrones simples en español.
function ruleExtract(text: string): Fact[] {
  const out: { category: Category; label: string; year: number | null }[] = [];
  const sentences = text.split(/[.\n;]+|(?:,|\s+y)\s+(?:(?:el|este) año pasado\s+|en \d{4}\s+)?(?:me\s+)?(?=(?:estuve|fui|viv[ií]|he vivido|soy|me gusta|me encanta|juego|hago|hice|he estado|nac[ií]|practico)\b)/i);
  const cap = (s: string) => s.trim().replace(/^(el|la|los|las)\s+/i, "").replace(/^\w/, (c) => c.toUpperCase());
  const yearOf = (s: string) => {
    const m = s.match(/\b(19[5-9]\d|20[0-3]\d)\b/);
    return m ? Number(m[1]) : null;
  };
  const clean = (s: string) => cap(s.replace(/\b(en|el año)?\s*(19|20)\d{2}\b/g, "").replace(/\s+/g, " ").trim());
  for (const raw of sentences) {
    const s = raw.trim();
    let m;
    if ((m = s.match(/\b(?:soy de|nac[ií] en)\s+(.+)/i))) out.push({ category: "origen", label: clean(m[1]), year: null });
    else if ((m = s.match(/\b(?:viv[ií]|he vivido|estuve viviendo)\s+(?:\w+\s+a[ñn]os\s+)?en\s+(.+)/i))) out.push({ category: "vivido", label: clean(m[1]), year: yearOf(s) });
    else if ((m = s.match(/\berasmus\s+(?:en\s+)?(.+)/i))) out.push({ category: "estudios", label: `Erasmus en ${clean(m[1])}`, year: yearOf(s) });
    else if ((m = s.match(/\b(?:estuve en|fui a|fui al|he ido a|he estado en)\s+(.+)/i))) {
      const label = clean(m[1].replace(/^l\s+/, "").replace(/^(la final del?|la final de la)\s+/i, ""));
      const isEvent = /open|festival|summit|congreso|marat[oó]n|final|concierto|mundial|cool|sound|f1|gran premio|feria|world/i.test(label);
      out.push({ category: isEvent ? "evento" : "viaje", label, year: yearOf(s) });
    } else if ((m = s.match(/\b(?:me gusta(?:n)?|me encanta(?:n)?|juego al?|practico|hago)\s+(.+)/i)))
      for (const h of m[1].split(/\s+y\s+|,/)) if (h.trim()) out.push({ category: "hobby", label: clean(h.replace(/^(el|la|jugar al?)\s+/i, "").replace(/\s+(siempre que puedo|cuando puedo|los fines de semana|todo lo que puedo)$/i, "")), year: null });
  }
  return out.filter((f) => f.label.length > 1 && f.label.length < 40).slice(0, 10).map(toFact("usuario"));
}
