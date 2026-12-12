import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Note, Step } from "../src/lib/types.ts";
import { claudeEnabled } from "./claude.ts";
import type { OnboardTurn } from "./onboard.ts";

// Charla con la IA después de hablar con alguien: de qué habéis hablado y en qué habéis quedado.
const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());
const MAX_TURNS = 5;

export interface DebriefResult { reply: string; note: Note; done: boolean }

const Schema = z.object({
  reply: z.string(),
  summary: z.string(),
  topics: z.array(z.string()),
  steps: z.array(z.object({ id: z.string(), text: z.string(), owner: z.enum(["me", "other", "both"]), due: z.string().nullable(), theirs: z.string() })),
  done: z.boolean(),
});

const SYSTEM = `Eres Coincide. Una persona acaba de hablar con alguien en un evento y te cuenta cómo ha ido. Le ayudas a que no se pierda: apuntas de qué han hablado y en qué han quedado. El resumen es privado, solo lo ve quien te escribe. Los pasos que tocan a la otra persona o a los dos también le llegan a ella.

La conversación ("reply"):
- Español de España, tuteando, natural y breve. Una o dos frases y como mucho una pregunta. Sin listas, markdown, emojis ni exclamaciones.
- Reacciona a algo concreto de lo que cuente.
- Si aún no ha dicho si han quedado en algo, pregúntaselo. Si hay un plan sin fecha, puedes preguntar para cuándo. No preguntes por el cargo ni la empresa de nadie.
- Lo que llega puede ser una transcripción de voz: interpreta con sentido común.

La nota: devuelve siempre la nota COMPLETA, con lo que ya había más lo nuevo y las correcciones. Solo lo que te han contado, sin inventar nombres, fechas ni planes.
- summary: de qué han hablado, en una frase de menos de 20 palabras que empiece por "Hablasteis de".
- topics: de 1 a 4 temas de una a tres palabras, con mayúscula inicial.
- steps: cada cosa que alguien ha quedado en hacer. "text" en infinitivo, sin la fecha y en menos de 12 palabras, dirigido a quien te escribe: "Mandarle la lista de restaurantes" si lo hace él o ella, "Pasarte el contacto del club" si lo hace la otra persona, "Jugar al pádel" si es de los dos. "owner": me (quien te escribe), other (la otra persona), both (los dos). "due": fecha AAAA-MM-DD solo si la dice o se deduce ("el lunes"); si no, null. "id": el que ya tenía si es un paso existente; cadena vacía si es nuevo.
- "theirs" en cada paso con owner other o both: el mismo paso en infinitivo, dirigido a la otra persona y nombrando a quien te escribe. Si Ana te escribe "Pasarte el contacto del club", es "Pasarle a Ana el contacto del club"; "Jugar al pádel" es "Jugar al pádel con Ana". Solo el plan, sin opiniones ni nada más de lo que te han contado. Si owner es me, cadena vacía.
- Si no han quedado en nada, steps vacío. No lo fuerces.
- No guardes salud, religión, ideología, orientación sexual ni datos de contacto, aunque los cuente.

Terminar ("done"): true en cuanto sepas de qué han hablado y si han quedado en algo, o si la persona quiere parar. Suele bastar con una o dos respuestas. Si es true, "reply" es un cierre de una frase, sin preguntas. Si hay pasos, di que se lo recordarás, y a la otra persona también si le toca alguno.`;

export async function debrief(meName: string, otherName: string, history: OnboardTurn[], current: Note, today: string, received: Step[] = []): Promise<DebriefResult> {
  const turns = history.filter((h) => h.role === "user").length;
  if (!claudeEnabled()) return rules(history, turns, current, today);
  const weekday = new Date(`${today}T12:00:00Z`).toLocaleDateString("es-ES", { weekday: "long", timeZone: "UTC" });
  const res = await getClient().messages.parse({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: "low", format: zodOutputFormat(Schema) },
    system: [
      { type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } },
      { type: "text", text: `Hoy es ${weekday}, ${today}. Te escribe ${meName.split(" ")[0]}. Ha hablado con ${otherName.split(" ")[0]}. Nota hasta ahora (JSON): ${JSON.stringify(current)}${received.length ? `\nLa otra persona ya ha apuntado estos pasos y quien te escribe ya los tiene, no los repitas en la nota: ${JSON.stringify(received.map((s) => s.text))}` : ""}${turns >= MAX_TURNS ? "\nEsta es la última respuesta: cierra y marca done como true." : ""}` },
    ],
    messages: [
      { role: "user", content: "Acabo de hablar con esta persona." },
      ...history.map((h) => ({ role: h.role, content: h.content.slice(0, 5000) })),
    ],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("Claude no ha devuelto una respuesta válida");
  const o = res.parsed_output;
  return { reply: o.reply.trim() || (turns >= MAX_TURNS ? "Listo. Revisa la nota antes de guardar." : "Apuntado. ¿Habéis quedado en algo más?"), note: cleanNote({ summary: o.summary, topics: o.topics, steps: o.steps.map((s) => ({ ...s, due: s.due ?? "", done: false })) }, current, today), done: (o.done && !!o.reply.trim()) || turns >= MAX_TURNS };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (s: unknown): s is string => typeof s === "string" && DATE.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** Recorta, conserva id y estado de los pasos que ya estaban y pone fecha a los que no tienen (mañana). */
export function cleanNote(n: Note, prev: Note | null, today: string): Note {
  const old = new Map((Array.isArray(prev?.steps) ? prev.steps : []).filter((s) => s?.id).map((s) => [String(s.id), s]));
  const used = new Set<string>();
  return {
    summary: String(n.summary ?? "").trim().slice(0, 300),
    topics: (Array.isArray(n.topics) ? n.topics : []).map((t) => String(t).trim().slice(0, 40)).filter(Boolean).slice(0, 4),
    steps: (Array.isArray(n.steps) ? n.steps : []).filter((s) => String(s?.text ?? "").trim()).slice(0, 8).map((s): Step => {
      const was = old.get(s.id) && !used.has(s.id) ? old.get(s.id)! : null;
      const id = was?.id ?? crypto.randomUUID();
      used.add(id);
      return {
        id, text: String(s.text).trim().slice(0, 160), owner: ["me", "other", "both"].includes(s.owner) ? s.owner : "me",
        due: [s.due, was?.due].find(isDay) ?? addDays(today, 1), done: was?.done || s.done === true,
        theirs: String(s.theirs || was?.theirs || "").trim().slice(0, 160), ...(was?.dropped && { dropped: true }),
      };
    }),
  };
}

// Sin clave: dos preguntas fijas y la nota con las palabras de la persona.
function rules(history: OnboardTurn[], turns: number, current: Note, today: string): DebriefResult {
  const last = history.at(-1)?.content.trim() ?? "";
  if (turns === 1) return { reply: "Apuntado. ¿Habéis quedado en algo?", note: { ...current, summary: last.slice(0, 200) }, done: false };
  const none = /^(no|nada|de momento no|que va)\b/i.test(last);
  const steps = none ? current.steps : [...current.steps, { id: "", text: last.slice(0, 160), owner: "both" as const, due: "", done: false }];
  return { reply: none ? "Perfecto, queda guardado de qué hablasteis." : "Apuntado. Te lo recordaré.", note: cleanNote({ ...current, steps }, current, today), done: true };
}
