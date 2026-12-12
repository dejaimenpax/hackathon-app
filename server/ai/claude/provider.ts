import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Attendee } from "../../../shared/domain.ts";
import { matchFacts } from "../../../shared/matching/index.ts";
import { firstName } from "../../../shared/text.ts";
import { toFact } from "../rules/extract.ts";
import { ruleOpener } from "../rules/icebreaker.ts";
import { keepIds, MAX_TURNS } from "../rules/onboard.ts";
import type { AiProvider } from "../types.ts";
import { ASK_SYSTEM, EXTRACT_SYSTEM, ICEBREAKER_SYSTEM, ONBOARD_SYSTEM } from "./prompts.ts";

const CATS = ["evento", "origen", "vivido", "viaje", "hobby", "estudios", "otro"] as const;

const ExtractSchema = z.object({
  facts: z.array(
    z.object({
      category: z.enum(CATS),
      label: z.string(),
      year: z.number().int().nullable(),
    }),
  ),
});
const IceSchema = z.object({ opener: z.string() });
const AskSchema = z.object({
  reply: z.string(),
  people: z.array(z.object({ id: z.string(), reason: z.string() })),
});

const OnboardSchema = z.object({
  facts: z.array(z.object({
    category: z.enum(CATS),
    label: z.string(),
    year: z.number().int().nullable(),
    detail: z.string(),
    fun: z.boolean(),
  })),
  reply: z.string(),
  done: z.boolean(),
});

/** Contexto del chat: datos internos de trabajo + coincidencias ya calculadas con quien pregunta. */
function candidates(me: Attendee, others: Attendee[]) {
  return others.map((a) => ({
    id: a.id,
    nombre: a.name,
    trabajo: a.work ?? null,
    facts: a.facts.filter((f) => f.visible).map((f) => `${f.label}${f.year ? ` (${f.year})` : ""}`),
    en_comun_contigo: matchFacts(me.facts, a).map((m) => m.text),
  }));
}

/**
 * Proveedor con Claude (salida estructurada con Zod). Si Claude se niega o no devuelve
 * algo válido, delega en `fallback` (normalmente el de reglas).
 */
export function createClaudeProvider({ model, fallback }: { model: string; fallback: AiProvider }): AiProvider {
  let client: Anthropic | null = null;
  const getClient = () => (client ??= new Anthropic());

  return {
    name: "claude",

    async extractFacts(text, known) {
      const res = await getClient().messages.parse({
        model,
        max_tokens: 4000,
        output_config: { effort: "low", format: zodOutputFormat(ExtractSchema) },
        system: EXTRACT_SYSTEM,
        messages: [
          {
            role: "user",
            content: `Facts que ya existen en el evento: ${known.slice(0, 200).join(" · ") || "(ninguno)"}\n\nTexto de la persona:\n"""${text.slice(0, 4000)}"""`,
          },
        ],
      });
      if (res.stop_reason === "refusal" || !res.parsed_output) return fallback.extractFacts(text, known);
      return { facts: res.parsed_output.facts.map(toFact("claude")), via: "claude" };
    },

    async icebreaker(input) {
      const { otherName, shared } = input;
      if (!shared?.length) return fallback.icebreaker(input);
      const res = await getClient().messages.parse({
        model,
        max_tokens: 2000,
        output_config: { effort: "low", format: zodOutputFormat(IceSchema) },
        system: ICEBREAKER_SYSTEM,
        messages: [{ role: "user", content: `Me acerco a ${otherName}. Lo que tenemos en común:\n- ${shared.join("\n- ")}` }],
      });
      return { opener: res.parsed_output?.opener ?? ruleOpener(otherName, shared[0]), via: "claude" };
    },

    async ask(me, others, history) {
      const ctx = JSON.stringify(candidates(me, others));
      const res = await getClient().messages.parse({
        model,
        max_tokens: 4000,
        output_config: { effort: "low", format: zodOutputFormat(AskSchema) },
        system: [
          { type: "text", text: ASK_SYSTEM },
          { type: "text", text: `Asistentes del evento (JSON):\n${ctx}`, cache_control: { type: "ephemeral" } },
        ],
        messages: [
          { role: "user", content: `Me llamo ${firstName(me.name)}.` },
          { role: "assistant", content: "¡Hola! Dime a quién buscas." },
          ...history.slice(-8).map((h) => ({ role: h.role, content: h.content })),
        ],
      });
      if (res.stop_reason === "refusal" || !res.parsed_output) return fallback.ask(me, others, history);
      const ids = new Set(others.map((o) => o.id));
      return { ...res.parsed_output, people: res.parsed_output.people.filter((p) => ids.has(p.id)).slice(0, 3), via: "claude" };
    },

    // Sin respaldo por reglas a mitad de charla: si Claude falla, la UI pide repetir la respuesta.
    async onboard(name, history, current, known) {
      const turns = history.filter((h) => h.role === "user").length;
      const profile = current.map(({ category, label, year, detail, fun }) => ({ category, label, year: year ?? null, detail: detail ?? "", fun: !!fun }));
      const res = await getClient().messages.parse({
        model,
        max_tokens: 6000,
        output_config: { effort: "low", format: zodOutputFormat(OnboardSchema) },
        system: [
          { type: "text", text: `${ONBOARD_SYSTEM}\n\nEtiquetas de la sala: ${known.join(" · ")}`, cache_control: { type: "ephemeral" } },
          { type: "text", text: `Hoy es ${new Date().toISOString().slice(0, 10)}. Perfil hasta ahora (JSON): ${JSON.stringify(profile)}${turns >= MAX_TURNS ? "\nEsta es la última respuesta: despídete y marca done como true." : ""}` },
        ],
        messages: [
          { role: "user", content: `Soy ${firstName(name)}. Empezamos.` },
          ...history.map((h) => ({ role: h.role, content: h.content.slice(0, 5000) })),
        ],
      });
      if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("Claude no ha devuelto una respuesta válida");
      const out = res.parsed_output;
      return { reply: out.reply, facts: keepIds(current, out.facts), done: out.done || turns >= MAX_TURNS, via: "claude" };
    },
  };
}
