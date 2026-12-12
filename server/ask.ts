import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { matchFacts } from "../src/lib/match.ts";
import type { Attendee } from "../src/lib/types.ts";
import { claudeEnabled, fast, getClient, track } from "./claude.ts";

export interface AskTurn { role: "user" | "assistant"; content: string }
export interface AskResult { reply: string; people: { id: string; reason: string }[]; via: string }

const AskSchema = z.object({
  reply: z.string(),
  people: z.array(z.object({ id: z.string(), reason: z.string() })),
});

const SYSTEM = `Eres el asistente de Coincide dentro de un evento de networking. Ayudas a la persona a encontrar, entre los asistentes, a quién acercarse.

Recibes la lista de asistentes con lo que cada uno ha decidido compartir (perfil profesional, qué busca y en qué puede ayudar, si contrata) y las coincidencias personales que ya hemos calculado con la persona que te escribe. Lo que alguien no ha compartido no aparece: no lo supongas.

Cómo responder:
- Elige como mucho 3 personas que cumplan lo que pide. Entre las que lo cumplen, prioriza a quien tenga más cosas en común con la persona (las coincidencias son el gancho para acercarse).
- "reply": 1 o 2 frases en español de España, cercanas y directas. Tutea. Sin listas ni markdown. Si nadie encaja, dilo y sugiere lo más parecido.
- "people[].reason": una frase corta que junte por qué encaja con lo que pide y lo que tenéis en común. Ej.: "Trabaja en farma y, como tú, vivió en Londres en 2019."
- No digas su cargo ni su empresa (eso solo se ve en su ficha): habla de lo que busca, de lo que ofrece y de su sector en general ("trabaja en inversión", "busca un cambio en ventas"). No inventes nada que no esté en los datos. Sin exclamaciones ni emojis, y sin las palabras match, networking ni sinergias.
- Usa solo ids de la lista.`;

function candidates(me: Attendee, others: Attendee[]) {
  return others.map((a) => ({
    id: a.id,
    nombre: a.name,
    trabajo: a.pro ? { rol: a.pro.rol, sector: a.pro.sector, area: a.pro.area, empresa: a.pro.historial.find((h) => h.actual)?.empresa ?? null } : null,
    busca_y_ofrece: a.intent ? { objetivos: a.intent.objetivos, busca: a.intent.busca, puede_ayudar: a.intent.puedeAyudar, mentoria: a.intent.temaMentoria, contratando: a.intent.contratando } : null,
    facts: a.facts.filter((f) => f.visible).map((f) => `${f.label}${f.year ? ` (${f.year})` : ""}`),
    en_comun_contigo: matchFacts(me.facts, a).map((m) => m.text),
  }));
}

export async function ask(me: Attendee, others: Attendee[], history: AskTurn[]): Promise<AskResult> {
  const last = history.filter((h) => h.role === "user").at(-1)?.content ?? "";
  if (!claudeEnabled()) return ruleAsk(me, others, last);

  const ctx = JSON.stringify(candidates(me, others));
  const res = await getClient().messages.parse({
    ...fast(),
    max_tokens: 2000,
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
  track(res.usage, "pregunta");
  if (res.stop_reason === "refusal" || !res.parsed_output) return ruleAsk(me, others, last);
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

function ruleAsk(me: Attendee, others: Attendee[], q: string): AskResult {
  const nq = norm(q);
  let terms: string[] = [];
  for (const [k, list] of Object.entries(SYN)) if (nq.includes(k) || list.some((t) => nq.includes(t))) terms.push(...list);
  if (!terms.length) terms = nq.split(/\W+/).filter((w) => w.length > 4);
  const scored = others
    .map((a) => {
      const w = a.pro, i = a.intent;
      const txt = norm(`${w ? `${w.sector} ${w.area} ${w.rol} ${w.trayectoria ?? ""}` : ""} ${i && i.contratando.startsWith("Sí") ? "contratando" : ""}`);
      const fit = terms.filter((t) => txt.includes(t)).length;
      const matches = matchFacts(me.facts, a);
      return { a, fit, matches };
    })
    .filter((x) => x.fit > 0)
    .sort((x, y) => y.matches.length - x.matches.length || y.fit - x.fit)
    .slice(0, 3);
  if (!scored.length)
    return { reply: "No he encontrado a nadie que encaje con eso en este evento. Prueba a decírmelo de otra forma.", people: [], via: "reglas" };
  const top = scored[0];
  const first = top.a.name.split(" ")[0];
  return {
    reply: top.matches.length
      ? `He encontrado ${scored.length === 1 ? "a una persona" : `a ${scored.length} personas`}. Empieza por ${first}: tenéis ${top.matches.length} ${top.matches.length === 1 ? "cosa" : "cosas"} en común.`
      : `He encontrado ${scored.length === 1 ? "a una persona" : `a ${scored.length} personas`} que encajan.`,
    people: scored.map(({ a, matches }) => ({
      id: a.id,
      reason: `${a.pro?.sector ? `Trabaja en ${a.pro.sector.toLowerCase()}` : "Encaja con lo que buscas"}${matches.length ? ` y ${matches[0].text.charAt(0).toLowerCase()}${matches[0].text.slice(1)}` : ""}.`,
    })),
    via: "reglas",
  };
}
