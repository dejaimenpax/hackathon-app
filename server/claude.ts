import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Category, Fact } from "../src/lib/types.ts";

const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";

let client: Anthropic | null = null;
export function claudeEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}
function getClient() {
  if (!client) client = new Anthropic();
  return client;
}

const CATS = ["evento", "origen", "vivido", "viaje", "hobby", "estudios", "otro"] as const;

const ExtractSchema = z.object({
  facts: z.array(
    z.object({
      category: z.enum(CATS),
      label: z.string(),
      year: z.number().int().nullable(),
      detail: z.string().nullable(),
    }),
  ),
});

const EXTRACT_SYSTEM = `Eres el asistente de onboarding de Coincide, una app para eventos profesionales que ayuda a la gente a encontrarse por cosas personales que tienen en común (no por su puesto de trabajo).

Del texto de la persona, saca "facts": hechos concretos y personales que puedan coincidir con los de otra persona. Reglas:
- Categorías: evento (un evento concreto al que fue: torneo, festival, congreso, maratón...), origen (de dónde es), vivido (ciudad o país donde vivió), viaje (sitio que visitó), hobby (afición o deporte), estudios (Erasmus, intercambio, colegio o programa concreto), otro.
- label corto y canónico, en español, con mayúscula inicial y sin año: "Mutua Madrid Open", "Londres", "Pádel", "Erasmus en Bolonia".
- year solo si la persona lo dice o se deduce sin duda; si no, null.
- detail: un matiz concreto y personal que haya contado sobre ese fact (barrio, con quién, qué pasó), máximo 12 palabras; si no hay, null.
- Si un fact equivale a uno de la lista de facts que ya existen (en el evento o ya sacados de esta persona), usa exactamente ese label y esa categoría para que coincidan. Una misma afición contada de dos formas (correr, trail running) es un solo fact.
- Si es un documento (CV, perfil de LinkedIn, carta de presentación, portfolio, GitHub): saca solo lo personal: de dónde es, ciudades y países donde vivió o estudió (con años), universidad o programa con su ciudad, eventos, hackathons, maratones o voluntariados con año, y aficiones. Una ciudad donde trabajó cuenta como "vivido", pero sin decir dónde ni en qué.
- No incluyas el puesto, la empresa, el sueldo ni si busca trabajo. Nada que la persona no haya dicho.
- Máximo 15 facts.`;

/** Saca facts de lo que cuenta la persona o de un documento suyo (texto pegado o PDF). Nada se guarda aquí. */
export async function extractFacts(text: string, known: string[], pdf?: string) {
  if (!claudeEnabled()) {
    if (pdf) throw new Error("Para leer un PDF hace falta Claude. Pega el texto.");
    return { facts: ruleExtract(text), via: "reglas" };
  }
  const intro = `Facts que ya existen en el evento: ${known.slice(0, 200).join(" · ") || "(ninguno)"}\n\n`;
  const res = await getClient().messages.parse({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: "low", format: zodOutputFormat(ExtractSchema) },
    system: EXTRACT_SYSTEM,
    messages: [
      {
        role: "user",
        content: pdf
          ? [
              { type: "document", source: { type: "base64", media_type: "application/pdf", data: pdf } },
              { type: "text", text: `${intro}Este PDF es un documento de la persona (CV, LinkedIn, carta o portfolio).${text ? ` Nota: ${text.slice(0, 500)}` : ""}` },
            ]
          : `${intro}Lo que cuenta la persona, o un documento suyo pegado (puede venir dictado por voz, con errores de transcripción):\n"""${text.slice(0, 12000)}"""`,
      },
    ],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) return { facts: ruleExtract(text), via: "reglas" };
  return { facts: res.parsed_output.facts.map(toFact("claude")), via: "claude" };
}

const IceSchema = z.object({ opener: z.string() });

export async function icebreaker(body: { myName?: string; otherName: string; shared: string[] }) {
  const { otherName, shared } = body;
  if (!shared?.length) return { opener: `¡Hola ${otherName}! ¿Qué te ha traído a este evento?`, via: "reglas" };
  if (!claudeEnabled()) return { opener: ruleOpener(otherName, shared[0]), via: "reglas" };
  const res = await getClient().messages.parse({
    model: MODEL,
    max_tokens: 2000,
    output_config: { effort: "low", format: zodOutputFormat(IceSchema) },
    system:
      "Escribe UNA frase en español de España, natural y cercana, para empezar una conversación en persona en un evento profesional, a partir de lo que dos personas tienen en común. Tutea. Máximo 25 palabras. Nada de puestos de trabajo ni frases de LinkedIn. Termina con una pregunta abierta.",
    messages: [{ role: "user", content: `Me acerco a ${otherName}. Lo que tenemos en común:\n- ${shared.join("\n- ")}` }],
  });
  return { opener: res.parsed_output?.opener ?? ruleOpener(otherName, shared[0]), via: "claude" };
}

function ruleOpener(name: string, shared: string) {
  return `¡Hola ${name}! He visto en Coincide que ${shared.charAt(0).toLowerCase() + shared.slice(1)}. ¿Cómo fue tu experiencia?`;
}

const toFact = (source: Fact["source"]) => (f: { category: Category; label: string; year: number | null; detail?: string | null }, i: number): Fact => ({
  id: `${Date.now().toString(36)}-${i}`,
  category: f.category,
  label: f.label,
  year: f.year,
  ...(f.detail ? { detail: f.detail } : {}),
  visible: true,
  source,
});

// Modo sin clave: patrones simples en español.
export function ruleExtract(text: string): Fact[] {
  const out: { category: Category; label: string; year: number | null }[] = [];
  const sentences = text.split(/[.\n;]+|(?:,|\s+y)\s+(?=(?:estuve|fui|viv[ií]|he vivido|he corrido|los domingos|soy|me gusta|me encanta|juego|hago|hice|he estado|nac[ií]|practico)\b)/i);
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
      const label = clean(m[1].replace(/^l\s+/, ""));
      const isEvent = /open|festival|summit|congreso|marat[oó]n|final|concierto|mundial|cool|sound|f1|gran premio|feria|world/i.test(label);
      out.push({ category: isEvent ? "evento" : "viaje", label, year: yearOf(s) });
    } else if ((m = s.match(/\b(?:me gusta(?:n)?|me encanta(?:n)?|juego al?|practico|hago)\s+(.+)/i)))
      for (const h of m[1].split(/\s+y\s+|,/)) if (h.trim()) out.push({ category: "hobby", label: clean(h), year: null });
  }
  return out.filter((f) => f.label.length > 1).slice(0, 15).map(toFact("usuario"));
}
