import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { hintFor, rankAttendees, type Room } from "../src/lib/match.ts";
import type { Attendee } from "../src/lib/types.ts";
import { claudeEnabled } from "./claude.ts";

const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

export interface AskTurn { role: "user" | "assistant"; content: string }
export interface AskResult { reply: string; people: { id: string }[]; via: string }

const AskSchema = z.object({
  reply: z.string(),
  people: z.array(z.object({ id: z.string() })),
});

const SYSTEM = `Eres el asistente de Coincide dentro de un evento de networking. Ayudas a la persona a encontrar, entre los asistentes, a quién acercarse.

Recibes la lista de asistentes con datos internos de su trabajo (sector, rol, trayectoria, qué buscan, si contratan), una pista de lo que tienen en común con la persona que te escribe y una puntuación de coincidencia.

Cómo responder:
- Elige como mucho 3 personas que cumplan lo que pide. Entre las que lo cumplen, prioriza a quien tenga más puntuación de coincidencia.
- "reply": 1 o 2 frases en español de España, cercanas y directas. Tutea. Sin listas ni markdown. Si nadie encaja, dilo y sugiere lo más parecido.
- Habla solo del sector en general (por ejemplo "trabaja en la industria farmacéutica"). Nunca digas su puesto, cargo, nivel ni empresa: la app no muestra cargos para no intimidar.
- Privacidad: lo personal (sitios, eventos, aficiones) solo se revela cuando las dos personas aceptan conocerse. No menciones nada personal de nadie salvo, como mucho, la pista tal cual te la damos. No inventes nada.
- Usa solo ids de la lista.`;

// A Claude solo le llegan la pista y la puntuación, nunca los facts del otro: así no puede revelarlos.
function candidates(me: Attendee, others: Attendee[], room: Room) {
  return rankAttendees(me.facts, others, room).map(({ attendee: a, matches, score }) => ({
    id: a.id,
    nombre: a.name,
    trabajo: a.work ?? null,
    pista: matches[0] ? hintFor(matches[0]) : null,
    puntuacion: Math.round(score * 10) / 10,
  }));
}

export async function ask(me: Attendee, others: Attendee[], history: AskTurn[], room: Room): Promise<AskResult> {
  const last = history.filter((h) => h.role === "user").at(-1)?.content ?? "";
  if (!claudeEnabled()) return ruleAsk(me, others, last, room);

  const ctx = JSON.stringify(candidates(me, others, room));
  const res = await getClient().messages.parse({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: "low", format: zodOutputFormat(AskSchema) },
    system: [
      { type: "text", text: SYSTEM },
      { type: "text", text: `Asistentes del evento (JSON):\n${ctx}`, cache_control: { type: "ephemeral" } },
    ],
    messages: [
      { role: "user", content: `Me llamo ${me.name.split(" ")[0]}.` },
      { role: "assistant", content: "¡Hola! Dime a quién buscas." },
      ...history.slice(-8).map((h) => ({ role: h.role, content: h.content })),
    ],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) return ruleAsk(me, others, last, room);
  const ids = new Set(others.map((o) => o.id));
  return { ...res.parsed_output, people: res.parsed_output.people.filter((p) => ids.has(p.id)).slice(0, 3), via: "claude" };
}

// ---- Sin clave: búsqueda por palabras clave + sinónimos ----
const SYN: Record<string, string[]> = {
  farma: ["farmac", "pharma", "msl", "medical", "laborator", "biotec", "biosimilar", "ensayo", "cro", "clinic"],
  salud: ["salud", "hospital", "medic", "clinic", "sanit"],
  tecnologia: ["tecnolog", "software", "desarroll", "ingenier", "datos", "cto", "startup"],
  finanzas: ["banca", "banco", "finanz", "fintech", "inversion", "private equity", "fondo"],
  legal: ["abogad", "despacho", "legal", "compliance", "derecho"],
  marketing: ["marketing", "comunicacion", "marca"],
  ventas: ["ventas", "comercial", "account", "sdr", "bdr"],
  construccion: ["construc", "obra", "arquitect", "ingenieria"],
  contratando: ["contrat", "busca gente", "equipo"],
};
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function ruleAsk(me: Attendee, others: Attendee[], q: string, room: Room): AskResult {
  const nq = norm(q);
  let terms: string[] = [];
  for (const [k, list] of Object.entries(SYN)) if (nq.includes(k) || list.some((t) => nq.includes(t))) terms.push(...list);
  if (!terms.length) terms = nq.split(/\W+/).filter((w) => w.length > 4);
  const scored = rankAttendees(me.facts, others, room)
    .map(({ attendee: a, matches, score }) => {
      const w = a.work;
      const txt = norm(w ? `${w.sector} ${w.area} ${w.rol} ${w.trayectoria} ${nq.includes("contrat") ? w.contratando : ""}` : "");
      const fit = terms.filter((t) => txt.includes(t)).length;
      return { a, fit, matches, score };
    })
    .filter((x) => x.fit > 0)
    .sort((x, y) => y.score - x.score || y.fit - x.fit)
    .slice(0, 3);
  if (!scored.length)
    return { reply: "No he encontrado a nadie que encaje con eso en este evento. Prueba a decírmelo de otra forma.", people: [], via: "reglas" };
  const top = scored[0];
  const first = top.a.name.split(" ")[0];
  const sector = top.a.work?.sector ? `, que trabaja en ${top.a.work.sector.toLowerCase()}` : "";
  return {
    reply: `He encontrado ${scored.length === 1 ? "a una persona" : `a ${scored.length} personas`} que encajan. Empieza por ${first}${sector}${top.matches[0] ? `. ${hintFor(top.matches[0])}` : ""}.`,
    people: scored.map(({ a }) => ({ id: a.id })),
    via: "reglas",
  };
}
