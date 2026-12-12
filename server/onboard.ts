import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { normalize } from "../src/lib/match.ts";
import type { Fact } from "../src/lib/types.ts";
import { claudeEnabled, extractFacts } from "./claude.ts";

const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

const MAX_TURNS = 8; // tope de respuestas de la persona; normalmente Claude cierra antes

export interface OnboardTurn { role: "user" | "assistant"; content: string }
export interface OnboardResult { reply: string; facts: Fact[]; done: boolean; via: string }

const Schema = z.object({
  facts: z.array(z.object({
    category: z.enum(["evento", "origen", "vivido", "viaje", "hobby", "estudios", "otro"]),
    label: z.string(),
    year: z.number().int().nullable(),
    detail: z.string(),
    fun: z.boolean(),
  })),
  reply: z.string(),
  done: z.boolean(),
});

const SYSTEM = `Eres Coincide. Haces el onboarding de una persona que ya tiene plaza en un evento de Luma. Charlas con ella para conocerla y que luego la app le enseñe con qué asistentes tiene algo en común. Su nombre y su LinkedIn ya están en Luma, así que no preguntes por su trabajo, empresa o cargo.

La conversación ("reply"):
- Español de España, tuteando, con naturalidad y curiosidad. Una o dos frases cortas y una sola pregunta. Sin listas, markdown ni emojis.
- Reacciona a algo concreto que haya dicho antes de preguntar. Tira del hilo cuando haya una anécdota.
- Buscas variedad: sitios donde ha vivido, eventos o conciertos a los que fue, viajes, aficiones, estudios. Y al menos una curiosidad que la haga memorable. Pregunta el año cuando sirva para coincidir con otros.
- Si responde poco o no quiere contar algo, cambia de tema sin insistir.
- Lo que llega puede ser una transcripción de voz: interpreta los nombres mal transcritos con sentido común.

El perfil ("facts"): devuelve siempre el perfil COMPLETO, con lo que ya había más lo nuevo y las correcciones.
- Cada fact es un hecho concreto que la persona ha dicho de sí misma. No deduzcas ni inventes.
- category: evento (torneo, festival, concierto, congreso), origen, vivido (donde vivió), viaje, hobby, estudios, otro (curiosidades que no encajan en las demás).
- label: corto, canónico, en español y sin año ("Mutua Madrid Open", "Londres", "Pádel", "Erasmus en Bolonia"). Si equivale a una etiqueta de la lista de la sala, usa exactamente esa. No menciones nunca esa lista.
- year: solo si lo dice o se deduce sin duda; si no, null.
- detail: el matiz que lo hace interesante, en tercera persona y en menos de 12 palabras ("Vio la final desde la última fila"). Si no hay, cadena vacía.
- fun: true solo en las 1 a 3 cosas más sorprendentes o divertidas, las que harían que alguien se acercase a preguntar.
- No guardes nunca salud, religión, ideología, orientación sexual, datos de contacto, datos de terceras personas, ni puesto o empresa, aunque los cuente. Si pide quitar algo, quítalo.

Terminar ("done"): tú decides cuándo acaba la charla.
- true cuando tengas unas 5 cosas concretas y variadas y al menos una curiosidad, o en cuanto la persona diga que quiere parar o se le note con prisa. Suele bastar con 3 a 5 respuestas.
- Si es true, "reply" es una despedida de una o dos frases que recoge algo de lo que ha contado, sin ninguna pregunta.`;

export async function onboard(name: string, history: OnboardTurn[], current: Fact[], known: string[]): Promise<OnboardResult> {
  const turns = history.filter((h) => h.role === "user").length;
  const last = history.at(-1)?.content ?? "";
  if (!claudeEnabled()) return ruleOnboard(last, turns, current);

  const profile = current.map(({ category, label, year, detail, fun }) => ({ category, label, year: year ?? null, detail: detail ?? "", fun: !!fun }));
  const res = await getClient().messages.parse({
    model: MODEL,
    max_tokens: 6000,
    output_config: { effort: "low", format: zodOutputFormat(Schema) },
    system: [
      { type: "text", text: `${SYSTEM}\n\nEtiquetas de la sala: ${known.join(" · ")}`, cache_control: { type: "ephemeral" } },
      { type: "text", text: `Hoy es ${new Date().toISOString().slice(0, 10)}. Perfil hasta ahora (JSON): ${JSON.stringify(profile)}${turns >= MAX_TURNS ? "\nEsta es la última respuesta: despídete y marca done como true." : ""}` },
    ],
    messages: [
      { role: "user", content: `Soy ${name.split(" ")[0]}. Empezamos.` },
      ...history.map((h) => ({ role: h.role, content: h.content.slice(0, 5000) })),
    ],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("Claude no ha devuelto una respuesta válida");
  const out = res.parsed_output;
  return { reply: out.reply, facts: keepIds(current, out.facts), done: out.done || turns >= MAX_TURNS, via: "claude" };
}

type Draft = Omit<Fact, "id" | "visible">;
const key = (f: { category: string; label: string }) => `${f.category}/${normalize(f.label)}`;

/** Conserva id y visibilidad de lo que ya estaba y descarta repetidos. */
function keepIds(prev: Fact[], next: Draft[]): Fact[] {
  const old = new Map(prev.map((f) => [key(f), f]));
  const seen = new Set<string>();
  return next.filter((f) => f.label.trim() && !seen.has(key(f)) && seen.add(key(f))).map((f) => ({
    id: old.get(key(f))?.id ?? crypto.randomUUID(),
    category: f.category,
    label: f.label.trim(),
    year: f.year,
    detail: f.detail || undefined,
    fun: f.fun || undefined,
    visible: old.get(key(f))?.visible ?? true,
    source: "claude",
  }));
}

// Sin clave: guion fijo y extracción por patrones.
const SCRIPT = [
  "Gracias por contármelo. ¿A qué conciertos, torneos o eventos has ido que recuerdes bien?",
  "¿Qué haces cuando no trabajas? Aficiones, deportes, lo que sea.",
  "Última: ¿qué cosa tuya sorprende a la gente cuando la cuentas?",
];
async function ruleOnboard(last: string, turns: number, current: Fact[]): Promise<OnboardResult> {
  const { facts } = await extractFacts(last, []);
  const all: Draft[] = [...current, ...facts];
  if (turns > SCRIPT.length && !facts.length && last.trim()) all.push({ category: "otro", label: last.trim().slice(0, 90), year: null, fun: true });
  const done = turns > SCRIPT.length;
  return { reply: done ? "Con esto ya te conozco un poco. Gracias por contármelo." : SCRIPT[turns - 1], facts: keepIds(current, all), done, via: "reglas" };
}
