// Integración con Claude. Todo tiene respaldo determinista: si no hay clave, la API falla
// o el modelo rechaza la petición, la app sigue funcionando y lo indica con via: "respaldo".
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { ChatTurn, EventInfo, Match, Person, Pitch, Reason, Via } from "../src/lib/types.ts";
import { companyName, currentCompany, getPerson, saveState, seed, state } from "./data.ts";
import { clip } from "./match.ts";

const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";
const MODEL_ENSAYO = process.env.CLAUDE_MODEL_ENSAYO || MODEL;

export function claudeEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY) && !process.env.CLAUDE_DISABLED;
}

let client: Anthropic | null = null;
function getClient() {
  if (!client) {
    const ws = process.env.ANTHROPIC_WORKSPACE_ID;
    // La clave del hackathon es de usuario (sk-ant-usr) y necesita la cabecera del workspace.
    client = new Anthropic({ maxRetries: 1, timeout: 45_000, defaultHeaders: ws ? { "anthropic-workspace-id": ws } : undefined });
  }
  return client;
}

/** Registro mínimo de uso para controlar el gasto de la demo (sin datos personales ni claves). */
export const usage = { calls: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, errors: 0 };
function track(u: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }) {
  usage.calls++;
  usage.input += u.input_tokens;
  usage.output += u.output_tokens;
  usage.cacheRead += u.cache_read_input_tokens ?? 0;
  usage.cacheWrite += u.cache_creation_input_tokens ?? 0;
  console.log(`[claude] llamada ${usage.calls}: in ${u.input_tokens} (caché ${u.cache_read_input_tokens ?? 0}) · out ${u.output_tokens}`);
}
function logError(where: string, e: unknown) {
  usage.errors++;
  const msg = e instanceof Anthropic.APIError ? `${e.status} ${e.name}` : e instanceof Error ? e.message : String(e);
  console.warn(`[claude] ${where}: ${msg} -> respaldo`);
}

const first = (p: Person) => p.nombre.split(" ")[0];
// Minúscula inicial salvo en siglas (CTO, QA...).
const lower1 = (s: string) => (/^[A-ZÁÉÍÓÚÑ]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

function profileFor(p: Person) {
  return {
    nombre: p.nombre,
    rol: p.rol,
    empresa_actual: currentCompany(p),
    area: p.area,
    sector: p.sector,
    ciudad: p.ciudad,
    seniority: p.seniority,
    objetivos: p.objetivos,
    que_busca: p.busca,
    reto: p.reto,
    puede_ayudar_en: p.puedeAyudar,
    tema_mentoria: p.temaMentoria,
    contratando: p.contratando,
    que_le_hace_contestar: p.queLeHaceContestar,
    empresas_objetivo: p.empresasObjetivo.map(companyName),
  };
}

// ---------------------------------------------------------------------------
// 1. Por qué hablar con cada persona y frase para empezar
// ---------------------------------------------------------------------------

const PitchSchema = z.object({
  sugerencias: z.array(
    z.object({
      id: z.string(),
      porque: z.string(),
      frase: z.string(),
      pista: z.string(),
    }),
  ),
});

const PITCH_SYSTEM = `Eres el motor de redacción de Rompehielos, una app para ferias de empleo, congresos y talleres que, antes y durante el evento, dice a cada asistente con quién de la sala le conviene hablar por motivos profesionales y cómo empezar la conversación.

El emparejamiento ya está hecho en código: recibes el perfil de la persona que usa la app ("yo") y, para cada sugerencia, la ficha de la otra persona y las razones calculadas con puntos. Tu trabajo es solo redactar, en español de España, tuteando, para cada sugerencia:

- "porque": dos frases como máximo dirigidas a "yo" que expliquen por qué merece la pena hablar con esa persona hoy. Usa las razones de más puntos y conéctalas con su objetivo concreto (que_busca, objetivos, empresas objetivo). Si hay algo que "yo" puede ofrecer a la otra persona (lo_que_gana_la_otra_persona, redactado desde el punto de vista de esa otra persona: ahí "tú" es la otra persona, "tus empresas objetivo" son las suyas y el sujeto de cada frase es "yo": por ejemplo "Conoce a X" significa que "yo" conoce a X), menciónalo en media frase: una conversación en la que ganan los dos funciona mejor.
- "frase": la primera frase que "yo" diría en persona al acercarse, de 15 a 35 palabras. Tiene que estar adaptada a lo que hace contestar a esa persona (que_le_hace_contestar): si valora que vayan al grano, al grano; si valora que se note que has leído su perfil, menciona un dato concreto suyo; si valora una pregunta concreta, termina con una pregunta concreta. Nada de "me encantaría conectar", "sinergias", "aportar valor" ni frases de LinkedIn. Sin emojis. No inventes datos que no estén en las fichas.
- "pista": de 4 a 9 palabras que resuman qué valora esa persona cuando alguien se le acerca, deducido solo de que_le_hace_contestar. Ejemplo: "Valora preguntas concretas, nada genérico".

Reglas:
- Usa exactamente los ids recibidos, en el mismo orden, uno por sugerencia.
- No cites puntuaciones ni hables de la app ni del algoritmo.
- Si una razón habla de alguien que hace de puente (un conocido en común o una empresa), puedes nombrarlo tal cual aparece.
- No inventes cargos, cifras, empresas, fechas ni anécdotas.`;

const inflight = new Map<string, Promise<{ pitches: Pitch[]; via: Via }>>();

export async function pitches(ev: EventInfo, me: Person, matches: Match[], people: Map<string, Person>, force?: "respaldo"): Promise<{ pitches: Pitch[]; via: Via }> {
  const fallback = () => ({ pitches: matches.map((m) => rulePitch(me, people.get(m.persona.id)!, m)), via: "respaldo" as Via });
  if (force === "respaldo" || !claudeEnabled() || matches.length === 0) return fallback();

  const key = `pitch-v3|${ev.id}|${me.id}|${matches.map((m) => m.persona.id).join(",")}|${me.custom ? JSON.stringify(profileFor(me)) : ""}`;
  const cached = state.cache[key] as Pitch[] | undefined;
  if (cached) return { pitches: cached, via: "claude" };
  // Dos pantallas pueden pedir lo mismo a la vez: una sola llamada.
  if (inflight.has(key)) return inflight.get(key)!;
  const p = generatePitches(ev, me, matches, people, key, fallback).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

async function generatePitches(ev: EventInfo, me: Person, matches: Match[], people: Map<string, Person>, key: string, fallback: () => { pitches: Pitch[]; via: Via }): Promise<{ pitches: Pitch[]; via: Via }> {

  const payload = {
    evento: { nombre: ev.nombre, tipo: ev.tipo, lugar: ev.lugar },
    yo: profileFor(me),
    sugerencias: matches.map((m) => {
      const p = people.get(m.persona.id)!;
      return {
        id: p.id,
        ficha: profileFor(p),
        razones: m.reasons.map((r) => `${r.texto} (${r.puntos} pts)`),
        lo_que_gana_la_otra_persona: m.reverse.map((r) => r.texto),
      };
    }),
  };
  try {
    const res = await getClient().messages.parse({
      model: MODEL,
      max_tokens: 3000,
      output_config: { effort: "low", format: zodOutputFormat(PitchSchema) },
      system: [{ type: "text", text: PITCH_SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: JSON.stringify(payload) }],
    });
    track(res.usage);
    const out = res.parsed_output;
    if (res.stop_reason === "refusal" || !out) return fallback();
    const byId = new Map(out.sugerencias.map((s) => [s.id, s]));
    const result = matches.map((m) => {
      const s = byId.get(m.persona.id);
      return s ? { id: m.persona.id, porque: s.porque, frase: s.frase, pista: s.pista } : rulePitch(me, people.get(m.persona.id)!, m);
    });
    state.cache[key] = result;
    saveState();
    return { pitches: result, via: "claude" as Via };
  } catch (e) {
    logError("pitches", e);
    return fallback();
  }
}

function hookFor(r: Reason | undefined, c: Person): string {
  if (!r) return `vi que trabajas como ${lower1(c.rol)}`;
  switch (r.kind) {
    case "empresa_objetivo":
      return `${r.puntos >= 40 ? "estás" : "estuviste"} en ${r.puente}, que es justo donde me gustaría trabajar`;
    case "puente_empresa":
      return `conoces gente de ${r.puente}, una empresa a la que quiero llegar`;
    case "contrata":
      return "estás buscando gente para tu equipo";
    case "selecciona":
      return "te dedicas a selección";
    case "mentoria":
      return `ofreces mentoría en «${lower1(c.temaMentoria)}»`;
    case "camino_calido":
      return `los dos conocemos a ${r.puente}`;
    case "coincidieron":
      return `los dos hemos pasado por ${r.puente}`;
    case "reconectar":
      return "hace tiempo que no hablábamos";
    case "clientes":
      return "buscas proveedores y partners";
    case "socios":
      return "tú también buscas socios";
    case "inversion":
      return "asesoras a startups";
    case "talento":
      return "estás pensando en cambiar de trabajo";
    default:
      return `trabajas como ${lower1(c.rol)}`;
  }
}

function rulePitch(me: Person, c: Person, m: Match): Pitch {
  const [r1, r2] = m.reasons;
  const ask = /concret|al grano|pregunt/i.test(c.queLeHaceContestar)
    ? "¿Te puedo hacer una pregunta concreta sobre eso?"
    : "¿Tienes cinco minutos ahora o en el próximo descanso?";
  return {
    id: c.id,
    porque: [r1?.texto, r2?.texto].filter(Boolean).join(". ") + (m.reverse[0] ? `. Y a cambio: ${lower1(m.reverse[0].texto)}.` : "."),
    frase: `Hola, ${first(c)}, soy ${first(me)}. Me acerco porque ${hookFor(r1, c)}. ${ask}`,
    pista: `«${clip(c.queLeHaceContestar, 70)}»`,
  };
}

// ---------------------------------------------------------------------------
// 2. Ensayo: la otra persona interpretada a partir de su fila del kit (streaming)
// ---------------------------------------------------------------------------

function roleSystem(ev: EventInfo, other: Person, me: Person) {
  const ficha = {
    ...profileFor(other),
    trayectoria: other.trayectoria,
    cambios_recientes: other.cambios,
    situacion: `${other.situacion}. ${other.situacionDetalle}`,
    mayor_frustracion: other.frustracion,
    comodidad_haciendo_networking_1a5: other.comodidad,
    personas_que_conoces: seed.relations
      .filter((r) => r.a === other.id || r.b === other.id)
      .slice(0, 12)
      .map((r) => {
        const p = getPerson(r.a === other.id ? r.b : r.a);
        return p ? `${p.nombre} (${p.rol}): ${r.tipo.toLowerCase()}, ${r.contexto}, relación ${r.cercania.toLowerCase()}` : null;
      })
      .filter(Boolean),
  };
  return [
    {
      type: "text" as const,
      text: `Vas a interpretar a una persona real (anonimizada) en un ensayo de conversación. Quien te habla está practicando cómo acercarse a ti en un evento profesional antes de hacerlo de verdad.

Reglas de interpretación:
- Hablas en primera persona, como la persona de la ficha. Nunca digas que eres una IA, un modelo o un personaje, ni hables de la ficha.
- No contradigas la ficha. Lo que no esté en ella, respóndelo de forma vaga y coherente, sin inventar datos concretos (empresas, cifras, nombres).
- No des la razón por educación. Si el mensaje es genérico, suena a plantilla o no se entiende qué quiere, reacciona como lo haría esa persona de verdad: con frialdad, con prisa o pidiendo que concrete. Si el mensaje encaja con lo que le hace contestar, ábrete y da algo útil.
- Respuestas cortas, de una a tres frases, como en una conversación de pie con ruido de fondo. Sin listas, sin emojis, sin markdown.
- Español de España, tuteando, con el tono que sugiere la ficha.
- Si la conversación llega a un buen punto, puedes proponer seguir por mensaje o quedar, como haría esa persona.`,
    },
    {
      type: "text" as const,
      text: `Evento: ${ev.nombre} (${ev.tipo}, ${ev.lugar}).
Quien se acerca: ${first(me)}, ${lower1(me.rol)}.

Tu ficha:
${JSON.stringify(ficha, null, 1)}`,
      cache_control: { type: "ephemeral" as const },
    },
  ];
}

/** Escribe la respuesta en `onText` trozo a trozo. Devuelve la vía usada. */
export async function rehearse(ev: EventInfo, me: Person, other: Person, history: ChatTurn[], onText: (t: string) => void, force?: "respaldo"): Promise<Via> {
  const fallback = () => {
    onText(ruleReply(other, history));
    return "respaldo" as Via;
  };
  if (force === "respaldo" || !claudeEnabled()) return fallback();
  const messages = history.slice(-12).map((h) => ({ role: h.role, content: h.content }));
  if (messages[0]?.role !== "user") return fallback();
  let wrote = false;
  try {
    const stream = getClient().messages.stream({
      model: MODEL_ENSAYO,
      max_tokens: 400,
      // Conversación rápida: esfuerzo bajo y sin razonamiento visible.
      thinking: { type: "between_tools" } as unknown as Anthropic.ThinkingConfigParam,
      output_config: { effort: "low" },
      system: roleSystem(ev, other, me),
      messages,
    });
    stream.on("text", (t) => {
      wrote = true;
      onText(t);
    });
    const final = await stream.finalMessage();
    track(final.usage);
    if (final.stop_reason === "refusal" && !wrote) return fallback();
    return "claude";
  } catch (e) {
    logError("ensayo", e);
    if (!wrote) return fallback();
    return "claude";
  }
}

function ruleReply(o: Person, history: ChatTurn[]): string {
  const turn = history.filter((h) => h.role === "user").length;
  const last = history.at(-1)?.content ?? "";
  const generic = last.trim().split(/\s+/).length < 6 || /conectar|sinergia|aportar valor/i.test(last);
  if (turn <= 1 && generic) return `Hola… perdona, ¿nos conocemos? Cuéntame qué buscas, que en diez minutos tengo una charla.`;
  const lines = [
    `Hola, sí, soy ${first(o)}. Ahora mismo trabajo como ${lower1(o.rol)}. Lo que más me cuesta es esto: ${lower1(clip(o.reto, 140))}`,
    `Si te soy sincero, lo que me hace contestar a alguien es ${lower1(clip(o.queLeHaceContestar, 140))}`,
    `Donde sí puedo echarte una mano es con ${lower1(clip(o.temaMentoria, 120))}.`,
    `Yo ahora mismo busco ${lower1(clip(o.busca, 140))}`,
    `Mira, pásame tu contacto y lo seguimos por mensaje, que me están esperando.`,
  ];
  return lines[Math.min(turn - 1, lines.length - 1)];
}

// ---------------------------------------------------------------------------
// 3. Después: mensaje de seguimiento
// ---------------------------------------------------------------------------

const FollowSchema = z.object({ mensaje: z.string() });

const FOLLOW_SYSTEM = `Redactas mensajes de seguimiento después de una conversación en persona en un evento profesional, para que el contacto no se enfríe. Español de España, tuteando, de 45 a 90 palabras, sin emojis, sin asunto y sin firma.

El mensaje tiene que: recordar en qué evento os conocisteis; retomar algo concreto de la conversación (de las notas, si las hay, o de las razones para hablar); proponer un siguiente paso pequeño y concreto con un plazo relativo ("esta semana", "antes de final de mes"), sin inventar fechas, enlaces ni datos que no estén en lo que recibes; y estar escrito como le gusta recibirlo a esa persona (que_le_hace_contestar). Nada de "fue un placer", "sinergias", "aportar valor" ni frases que podría haber escrito cualquiera. No inventes datos que no estén en lo que recibes.`;

export async function followUp(ev: EventInfo, me: Person, other: Person, m: Match, notas: string, force?: "respaldo"): Promise<{ mensaje: string; via: Via }> {
  const fallback = () => ({ mensaje: ruleFollow(ev, me, other, m, notas), via: "respaldo" as Via });
  if (force === "respaldo" || !claudeEnabled()) return fallback();
  const key = `follow-v2|${ev.id}|${me.id}|${other.id}|${notas.trim()}`;
  const cached = state.cache[key] as string | undefined;
  if (cached) return { mensaje: cached, via: "claude" };
  try {
    const res = await getClient().messages.parse({
      model: MODEL,
      max_tokens: 1500,
      output_config: { effort: "low", format: zodOutputFormat(FollowSchema) },
      system: [{ type: "text", text: FOLLOW_SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: JSON.stringify({
            evento: ev.nombre,
            yo: { nombre: me.nombre, rol: me.rol, que_busca: me.busca },
            otra_persona: { nombre: other.nombre, rol: other.rol, empresa_actual: currentCompany(other), que_le_hace_contestar: other.queLeHaceContestar },
            razones_para_hablar: m.reasons.map((r) => r.texto),
            lo_que_gana_la_otra_persona_desde_su_punto_de_vista: m.reverse.map((r) => r.texto),
            notas_de_la_conversacion: notas.slice(0, 1200) || "(sin notas)",
          }),
        },
      ],
    });
    track(res.usage);
    const out = res.parsed_output;
    if (res.stop_reason === "refusal" || !out?.mensaje) return fallback();
    state.cache[key] = out.mensaje;
    saveState();
    return { mensaje: out.mensaje, via: "claude" };
  } catch (e) {
    logError("seguimiento", e);
    return fallback();
  }
}

function ruleFollow(ev: EventInfo, me: Person, o: Person, m: Match, notas: string) {
  const en = /^feria/i.test(ev.nombre) ? `en la ${ev.nombre}` : /^congreso/i.test(ev.nombre) ? `en el ${ev.nombre}` : `en ${ev.nombre}`;
  const tema = notas.trim()
    ? `Me quedé pensando en lo que hablamos: ${lower1(clip(notas.trim(), 140)).replace(/[.…]$/, "")}.`
    : `Te escribo porque ${hookFor(m.reasons[0], o)}, y me ayudó mucho lo que me contaste.`;
  return `Hola, ${first(o)}. Soy ${first(me)}, hablamos ${en}. ${tema} ¿Te viene bien que lo sigamos en una llamada de 20 minutos esta semana o la que viene? Dime qué día te encaja y me adapto.`;
}
