import { claudeEnabled, fast, getClient, track } from "./claude.ts";

/* ---------- Mensajes entre invitados: la otra persona, interpretada para la demo ---------- */

/** Lo que la persona interpretada ha compartido. Nada más: Claude no puede usar lo que está apagado. */
export interface Persona {
  id: string;
  name: string;
  event: string;
  venue: string;
  /** Con quién chatea (la persona de demo) y por qué Coincide os recomendó hablar. */
  otherName: string;
  motivos: string[];
  facts: string[];
  pro?: string;
  busca?: string;
  ayuda?: string[];
  contestar?: string;
  /** Pista para encontrarla, escrita en tercera persona. Sin pista, no revela dónde está. */
  hint?: string;
  /** Al día siguiente: ya os visteis y esto es el seguimiento, no quedar en la sala. */
  after?: boolean;
}
/** Una línea de la conversación, vista desde la persona interpretada. */
export interface Line { mine: boolean; text: string }
export interface Reply { text: string; via: "claude" | "reglas" }

const RULES = `Interpretas a una persona real que asiste a un evento profesional y chatea por mensajes dentro de Coincide, la app del evento que le ha recomendado hablar con quien le escribe. Esto es una demo: tus respuestas se marcan como simuladas.

Cómo respondes:
- Un solo mensaje de chat, corto: una o dos frases, como mucho 30 palabras. Español de España, tuteando, natural y cercano, en tu propia voz.
- Sin emojis, sin exclamaciones, sin comillas, sin listas. No firmes.
- Usa solo tus datos de abajo. No inventes empresa, cargo, sitios, horarios, salas ni planes que los contradigan. Si te preguntan algo que no sabes, dilo con naturalidad o cambia de tema hacia veros.
- Dónde estás: si tienes pista de dónde encontrarte, úsala en primera persona (está escrita en tercera). Si no la tienes, no digas dónde estás ni lo insinúes: propón un punto de encuentro concreto, como la barra del café o la entrada, y una hora cercana (en 5 minutos).
- Si te proponen veros, acepta y concreta. Si te saludan, saluda y lleva la charla a veros en persona.
- No menciones puntos, códigos de encuentro, Coincide como empresa, ni que eres una IA o un personaje. No uses las palabras match, networking ni sinergias.
- Responde solo con el texto del mensaje.`;

const lcFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function personaBlock(p: Persona) {
  const first = p.name.split(" ")[0];
  return `Eres ${p.name} (${first}). Evento: ${p.event}, en ${p.venue}.
Te escribe ${p.otherName}. Coincide os recomendó hablar por esto:
${p.motivos.map((m) => `- ${m}`).join("\n") || "- Coincidís en el evento."}

Lo que has compartido en Coincide:
- A qué te dedicas: ${p.pro ?? "no lo has compartido"}
- Qué buscas en el evento: ${p.busca || "no lo has contado"}
- En qué puedes ayudar: ${p.ayuda?.join(", ") || "no lo has contado"}
- Qué te hace contestar: ${p.contestar || "no lo has contado"}
- Cosas personales: ${p.facts.join("; ") || "no has compartido ninguna"}
- Pista de dónde encontrarte: ${p.hint ?? "no la has compartido; no reveles dónde estás"}${p.after ? `

Ahora: el evento terminó ayer y ya os conocisteis en persona. Te escribe para hacer el seguimiento. Contesta a eso: agradece lo concreto, responde a lo que te pregunte y, si te recuerda algo que quedaste en hacer, di que lo haces esta semana. No propongas veros en la sala ni hables de dónde estás.` : ""}`;
}

/** Respuesta de la persona interpretada. Con Claude si se puede; si no, reglas que usan la pista de ubicación. */
export async function personaReply(p: Persona, lines: Line[]): Promise<Reply> {
  if (!claudeEnabled()) return ruleReply(p, lines);
  // Mensajes alternos: lo suyo como assistant, lo de la otra persona como user. Se juntan los seguidos.
  const msgs: { role: "user" | "assistant"; content: string }[] = [];
  for (const l of lines.slice(-12)) {
    const role = l.mine ? "assistant" : "user";
    const last = msgs[msgs.length - 1];
    if (last?.role === role) last.content += `\n${l.text}`;
    else msgs.push({ role, content: l.text });
  }
  while (msgs[0]?.role === "assistant") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return ruleReply(p, lines);
  try {
    const res = await getClient().messages.create({
      ...fast(),
      max_tokens: 160,
      output_config: { effort: "low" },
      // Bloque fijo + bloque de la persona: se cachean juntos y la conversación entera reutiliza el prefijo.
      system: [
        { type: "text", text: RULES },
        { type: "text", text: personaBlock(p), cache_control: { type: "ephemeral" } },
      ],
      messages: msgs,
    }, { timeout: 20000, maxRetries: 1 });
    track(res.usage, "chat");
    if (res.stop_reason === "refusal") return ruleReply(p, lines);
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(" ").replace(/\s+/g, " ").trim()
      .replace(/^["«]|["»]$/g, "").replace(/!/g, ".").replace(/¡/g, "");
    if (!text) return ruleReply(p, lines);
    return { text, via: "claude" };
  } catch (e) {
    console.error("[claude] chat:", (e as Error).message);
    return ruleReply(p, lines);
  }
}

/* ---------- Respaldo determinista ---------- */

const LOC_WORDS = /\b(cerca|junto|zona|fila|entrada|escenario|mesa|mesas|barra|sala|al lado|fondo)\b/i;
/** La pista está en tercera persona ("Blazer azul marino, suele estar junto a la mesa de café"): se parte en sitio y aspecto. */
export function splitHint(hint: string) {
  const parts = hint.replace(/\.$/, "").split(/,\s*/).map((x) => x.trim()).filter(Boolean);
  const place = parts.filter((x) => LOC_WORDS.test(x)).map((x) => {
    const l = lcFirst(x).replace(/^suele estar\s+/, "").replace(/^est[áa]\s+/, "");
    return `estoy ${/^(zona|mesa|barra)/.test(l) ? `en la ${l}` : l}`;
  });
  const look = parts.filter((x) => !LOC_WORDS.test(x)).map((x) => lcFirst(x).replace(/^lleva\b/, "llevo"));
  return {
    place: place.length ? place.join(" y ") : null,
    look: look.length ? (look[0].startsWith("llevo") ? `, ${look.join(", ")}` : `: ${look.join(", ")}`) : null,
  };
}
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function ruleReply(p: Persona, lines: Line[]): Reply {
  if (p.after) return { text: `Gracias, ${p.otherName.split(" ")[0]}. Me alegro mucho de que nos conociéramos ayer. Lo mío te lo mando esta semana.`, via: "reglas" };
  const last = norm([...lines].reverse().find((l) => !l.mine)?.text ?? "");
  const other = p.otherName.split(" ")[0];
  const said = lines.filter((l) => l.mine).length;
  const { place, look } = p.hint ? splitHint(p.hint) : { place: null, look: null };
  const recognize = look ? ` Para que me reconozcas${look}.` : "";
  // Sin sitio compartido no se revela dónde está: se propone un punto de encuentro.
  const where = place ? `Ahora ${place}.${recognize} ¿Te acercas?` : `Prefiero no decir por aquí dónde estoy. ¿Nos vemos en la barra del café en 5 minutos?${recognize}`;
  let text: string;
  if (/donde|sala|estas\b|te encuentro|ubicaci/.test(last)) text = where;
  else if (/cafe|barra/.test(last)) text = `Perfecto, voy para el café.${recognize}`;
  else if (/\d+\s*min|ahora voy|voy para|te veo/.test(last)) text = place ? `Genial, aquí te espero: ${place.replace(/^estoy /, "")}.` : "Genial, te espero en la barra del café.";
  else if (/^(hola|buenas|hey|que tal)/.test(last) || said === 0) text = `Hola, ${other}. Me ha salido que nos viene bien hablar. ${where}`;
  else text = `Me parece bien. Mejor lo hablamos en persona. ${where}`;
  return { text, via: "reglas" };
}
