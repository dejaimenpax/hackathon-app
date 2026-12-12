// Todas las llamadas a Claude pasan por aquí. Si no hay clave, se fuerza el respaldo o la API falla,
// quien llama recibe `null` y usa el modo de respaldo (server/respaldo.ts).
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

export const MODELOS = {
  sala: process.env.MODELO_SALA || "claude-haiku-5-5",
  escenario: process.env.MODELO_ESCENARIO || "claude-sonnet-5-5",
  informe: process.env.MODELO_INFORME || "claude-opus-5-5",
};

// USD por millón de tokens (entrada, salida, lectura de caché). Solo para mostrar el gasto aproximado.
const PRECIOS: Record<string, [number, number, number]> = {
  "claude-haiku-5-5": [0.1, 0.5, 0.01],
  "claude-sonnet-5-5": [2, 10, 0.1],
  "claude-opus-5-5": [4, 20, 0.2],
};

export type Uso = { entrada: number; salida: number; cache: number; costeUsd: number };

let client: Anthropic | null = null;
export function claudeActivo() {
  if (process.env.DIA_UNO_RESPALDO === "1") return false;
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}
function cliente() {
  if (!client) {
    const ws = process.env.ANTHROPIC_WORKSPACE_ID;
    client = new Anthropic({ maxRetries: 1, timeout: 90_000, defaultHeaders: ws ? { "anthropic-workspace-id": ws } : undefined });
  }
  return client;
}

export const usoGlobal: Uso & { llamadas: number } = { entrada: 0, salida: 0, cache: 0, costeUsd: 0, llamadas: 0 };

function contabilizar(modelo: string, u: Anthropic.Usage, etiqueta: string): Uso {
  const [pi, po, pc] = PRECIOS[modelo] ?? [4, 20, 0.2];
  const escritura = u.cache_creation_input_tokens ?? 0;
  const lectura = u.cache_read_input_tokens ?? 0;
  const coste = (u.input_tokens * pi + escritura * pi * 1.25 + lectura * pc + u.output_tokens * po) / 1e6;
  const uso = { entrada: u.input_tokens + escritura, salida: u.output_tokens, cache: lectura, costeUsd: coste };
  usoGlobal.entrada += uso.entrada;
  usoGlobal.salida += uso.salida;
  usoGlobal.cache += lectura;
  usoGlobal.costeUsd += coste;
  usoGlobal.llamadas += 1;
  console.log(
    `[claude] ${etiqueta} ${modelo} in=${uso.entrada} cache=${lectura} out=${uso.salida} $${coste.toFixed(4)} | total ${usoGlobal.llamadas} llamadas $${usoGlobal.costeUsd.toFixed(3)}`,
  );
  return uso;
}

function avisarError(etiqueta: string, e: unknown) {
  if (e instanceof Anthropic.AuthenticationError) console.warn(`[claude] ${etiqueta}: clave no válida, uso respaldo`);
  else if (e instanceof Anthropic.RateLimitError) console.warn(`[claude] ${etiqueta}: límite de peticiones, uso respaldo`);
  else if (e instanceof Anthropic.APIError) console.warn(`[claude] ${etiqueta}: error ${e.status} (${e.message.slice(0, 160)}), uso respaldo`);
  else console.warn(`[claude] ${etiqueta}: ${(e as Error).message?.slice(0, 160)}, uso respaldo`);
}

/** Salida estructurada validada con zod. Devuelve null si no hay Claude o algo falla. */
export async function estructurado<T extends z.ZodType>(opts: {
  etiqueta: string;
  modelo: string;
  schema: T;
  system: Anthropic.TextBlockParam[];
  usuario: string;
  maxTokens: number;
  effort?: "low" | "medium" | "high";
}): Promise<{ datos: z.infer<T>; uso: Uso } | null> {
  if (!claudeActivo()) return null;
  try {
    const stream = cliente().messages.stream({
      model: opts.modelo,
      max_tokens: opts.maxTokens,
      output_config: { effort: opts.effort ?? "low", format: zodOutputFormat(opts.schema) },
      system: opts.system,
      messages: [{ role: "user", content: opts.usuario }],
    });
    const res = await stream.finalMessage();
    const uso = contabilizar(opts.modelo, res.usage, opts.etiqueta);
    if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens") {
      console.warn(`[claude] ${opts.etiqueta}: stop_reason=${res.stop_reason}, uso respaldo`);
      return null;
    }
    const texto = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const datos = opts.schema.safeParse(JSON.parse(texto));
    if (!datos.success) {
      console.warn(`[claude] ${opts.etiqueta}: salida no válida (${datos.error.message.slice(0, 200)}), uso respaldo`);
      return null;
    }
    return { datos: datos.data, uso };
  } catch (e) {
    avisarError(opts.etiqueta, e);
    return null;
  }
}

/** Mensaje corto en streaming para la sala (agentes y PNJ). */
export async function mensajeStream(opts: {
  etiqueta: string;
  system: Anthropic.TextBlockParam[];
  usuario: string;
  maxTokens: number;
  onDelta: (t: string) => void;
}): Promise<{ texto: string; uso: Uso } | null> {
  if (!claudeActivo()) return null;
  try {
    const stream = cliente().messages.stream({
      model: MODELOS.sala,
      max_tokens: opts.maxTokens,
      thinking: { type: "disabled" },
      output_config: { effort: "low" },
      system: opts.system,
      messages: [{ role: "user", content: opts.usuario }],
    });
    stream.on("text", (t) => opts.onDelta(t));
    const res = await stream.finalMessage();
    const uso = contabilizar(MODELOS.sala, res.usage, opts.etiqueta);
    if (res.stop_reason === "refusal") return null;
    const texto = res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    return texto ? { texto, uso } : null;
  } catch (e) {
    avisarError(opts.etiqueta, e);
    return null;
  }
}
