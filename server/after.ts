import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { claudeEnabled, fast, getClient, track } from "./claude.ts";

/* ---------- Después del evento: nota tras el encuentro y mensaje de seguimiento ---------- */

/** Un compromiso que salió de la conversación: quién hace qué. */
export interface Commitment { id: string; texto: string; owner: "me" | "other"; done: boolean; doneAt?: string }
export interface NoteExtract { resumen: string; temas: string[]; compromisos: { texto: string; owner: "me" | "other" }[]; via: "claude" | "reglas" }

const NoteSchema = z.object({
  resumen: z.string(),
  temas: z.array(z.string()),
  compromisos: z.array(z.object({ texto: z.string(), dueno: z.enum(["tu", "otra"]) })),
});

const NOTE_SYSTEM = `Eres Coincide, la app de un evento profesional. Justo después de conocer a alguien en la sala, la persona dicta (o escribe) en pocos segundos de qué han hablado. Es una nota privada: solo la verá ella. Devuelve:
- resumen: una sola línea, máximo 16 palabras, en segunda persona del plural ("Hablasteis de…"), en español de España.
- temas: de 1 a 4 temas cortos (2 a 4 palabras cada uno, con mayúscula inicial) de los que hablaron.
- compromisos: lo que alguien quedó en hacer después del evento. Cada uno con texto corto en infinitivo y con el destinatario ("Pasarle el contacto de su socio", "Mandarle el deck") y dueno: "tu" si lo hace quien dicta la nota (le paso, le mando, le presento, quedé en…), "otra" si lo hace la otra persona (me pasa, me manda, me presenta, quedó en…). Si los dos quedan en algo juntos (jugar al pádel, tomar un café), dueno "tu".
- Solo lo que está en la nota. Si no hay compromisos, lista vacía. No inventes nombres, empresas ni fechas.`;

export async function extractNote(text: string, meName: string, otherName: string): Promise<NoteExtract> {
  const rules = () => ruleNote(text, otherName);
  if (!claudeEnabled()) return rules();
  try {
    const res = await getClient().messages.parse({
      ...fast(),
      max_tokens: 600,
      output_config: { effort: "low", format: zodOutputFormat(NoteSchema) },
      system: [{ type: "text", text: NOTE_SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: `Quien dicta: ${meName}. La otra persona: ${otherName}.\nNota:\n"""${text.slice(0, 2000)}"""` }],
    }, { timeout: 25000, maxRetries: 1 });
    track(res.usage, "nota");
    const o = res.parsed_output;
    if (res.stop_reason === "refusal" || !o) return rules();
    return {
      resumen: clean(o.resumen), temas: o.temas.slice(0, 4).map(clean),
      compromisos: o.compromisos.slice(0, 6).map((c) => ({ texto: clean(c.texto), owner: c.dueno === "tu" ? "me" : "other" })),
      via: "claude",
    };
  } catch (e) {
    console.error("[claude] nota:", (e as Error).message);
    return rules();
  }
}

const clean = (s: string) => s.replace(/\s+/g, " ").replace(/!/g, ".").replace(/¡/g, "").trim().replace(/\.$/, "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const low = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// Respaldo: frases con verbo de compromiso. Primera persona (le paso, le mando) = tuyo; tercera (me pasa, me manda) = suyo.
const MINE = /\b(le|les) (paso|mando|envio|presento|escribo|llamo|reviso|ayudo|invito|comparto)\b|\b(quede|quedo|voy) (en|a)\b|\bquedamos en\b|\b(tengo que|me toca)\b/;
const THEIRS = /\bme (pasa|manda|envia|presenta|escribe|llama|revisa|ayuda|invita|comparte|va a)\b|\b(quedo|va) a\b|\b(le toca|tiene que)\b/;
const TOPICS: [RegExp, string][] = [
  [/serie a|ronda|inversi|levantar|fondo/, "Ronda de inversión"],
  [/contrat|head of|fichar|equipo comercial/, "Contratación"],
  [/mba/, "El MBA"],
  [/private equity|\bpe\b|venture/, "Fondos"],
  [/padel/, "Pádel"],
  [/mad cool|concierto|festival/, "Mad Cool"],
  [/mutua|tenis/, "Tenis"],
  [/deck|presentaci/, "El deck"],
  [/mentor/, "Mentoría"],
  [/cliente|ventas/, "Ventas"],
];

/** Corta en n palabras sin dejar colgando una preposición; añade puntos suspensivos si corta. */
function words(s: string, n: number) {
  const w = s.split(" ");
  if (w.length <= n) return s;
  const cut = w.slice(0, n);
  while (cut.length > 3 && /^(de|del|la|el|los|las|a|al|y|que|si|en|con|por|para|un|una|su|sus)$/i.test(cut[cut.length - 1])) cut.pop();
  return cut.join(" ").replace(/[,;:]$/, "") + "…";
}
// "Le paso el contacto" -> "Pasarle el contacto"; "Carla me revisa el deck" -> "Revisar el deck".
const VERBS: Record<string, string> = { paso: "pasar", pasa: "pasar", mando: "mandar", manda: "mandar", envio: "enviar", envia: "enviar", presento: "presentar", presenta: "presentar", escribo: "escribir", escribe: "escribir", llamo: "llamar", llama: "llamar", reviso: "revisar", revisa: "revisar", ayudo: "ayudar", ayuda: "ayudar", invito: "invitar", invita: "invitar", comparto: "compartir", comparte: "compartir" };
function infinitive(s: string, owner: "me" | "other") {
  const m = s.match(/^(?:[A-ZÁÉÍÓÚ][\wáéíóúñ]+\s+)?(?:ella |él )?(le|les|me)\s+(\S+)\s+(.*)$/i);
  const verb = m && VERBS[low(m[2])];
  if (m && verb) return cap(`${verb}${owner === "me" ? low(m[1]) === "les" ? "les" : "le" : ""} ${m[3]}`);
  return cap(s.replace(/^(quedamos|quedé|quede) en /i, "").replace(/^(tengo que|me toca) /i, ""));
}

export function ruleNote(text: string, otherName: string): NoteExtract {
  const t = text.replace(/\s+/g, " ").trim();
  const sentences = t.split(/(?<=[.;])\s+|,\s+(?=y\s)|\s+y\s+(?=(?:yo\s+|ella\s+|él\s+|[A-ZÁÉÍÓÚ][\wáéíóúñ]+\s+)?(?:le|me)\s)/).map((s) => s.trim().replace(/^y\s+/i, "")).filter(Boolean);
  const compromisos: NoteExtract["compromisos"] = [];
  for (const s of sentences) {
    const l = low(s);
    const owner = THEIRS.test(l) ? "other" : MINE.test(l) ? "me" : null;
    if (owner) compromisos.push({ texto: words(infinitive(clean(s.replace(/^(y |además |también )/i, "")), owner), 18), owner });
  }
  const l = low(t);
  const temas = TOPICS.filter(([r]) => r.test(l)).map(([, v]) => v).slice(0, 4);
  const first = clean(sentences[0] ?? t).replace(/^(hemos hablado|hablamos|hablé|he hablado) (de|del|sobre) /i, (_m, _v, p) => (p === "del" ? "el " : ""));
  const resumen = first ? words(`Hablasteis de ${first.charAt(0).toLowerCase() + first.slice(1)}`.replace(/de el /, "del "), 16) : `Conociste a ${otherName.split(" ")[0]}`;
  return { resumen, temas: temas.length ? temas : ["Lo que hacéis cada uno"], compromisos: compromisos.slice(0, 6), via: "reglas" };
}

/* ---------- Mensaje de seguimiento ---------- */

export interface FollowInput {
  meName: string;
  otherName: string;
  channel: "chat" | "LinkedIn" | "email";
  resumen?: string;
  temas: string[];
  mine: string[];
  theirs: string[];
  /** Qué le hace contestar a la otra persona (P25), si lo ha compartido. */
  contestar?: string;
  /** Lo que la otra persona ha compartido y os une (para un guiño, sin inventar). */
  shared: string[];
  busca?: string;
}
/** Sube al cambiar el prompt del seguimiento: los textos en caché de la versión anterior dejan de usarse. */
export const FOLLOW_VERSION = 3;
export interface Followup { text: string; via: "claude" | "reglas" }

const FOLLOW_SYSTEM = `Eres Coincide. Al día siguiente de un evento profesional, redactas el mensaje de seguimiento que una persona va a mandar a alguien que conoció en la sala. Lo envía ella, con su voz: primera persona, tuteando, español de España.
- Máximo 70 palabras. Sin asunto, sin firma, sin emojis, sin exclamaciones, sin listas, sin comillas.
- Empieza con un saludo breve con el nombre y una referencia concreta a lo que hablasteis ayer.
- Cumple en el propio mensaje los compromisos de quien escribe: no prometas hacerlo, hazlo ("Te paso el contacto de…", "Te adjunto el deck"). Si para cumplirlo falta un dato que no tienes (un correo, un enlace, un nombre), deja un hueco corto entre corchetes para que lo rellene, por ejemplo [correo de Marta]. Nunca inventes ese dato.
- Si la otra persona quedó en algo, recuérdalo con tacto y sin presión, en una frase.
- Adapta forma y tono a lo que le hace contestar a esa persona (si lo quiere corto, muy corto; si quiere algo concreto, ve al grano). Úsalo solo para el tono: no añadas preguntas, temas ni propuestas que no salgan de la nota o de los compromisos.
- Lo que tenéis en común y lo que busca la otra persona son contexto: como mucho media frase de guiño, y solo si encaja con naturalidad.
- Lo que le hace contestar y lo que busca lo dijo la otra persona sobre sí misma: nunca lo repitas ni lo pongas en boca de quien escribe, y no le hagas preguntas sobre ello.
- Si no hay nota, mensaje corto (máximo 45 palabras): gracias por la charla, una referencia concreta a lo que tenéis en común o a lo que busca, y una oferta abierta de ayuda. No te presentes ni hables de notas o apuntes.
- Tras el nombre del saludo, coma: "Hola, Carla."
- Ajusta el formato al canal: chat de la app o LinkedIn, más breve; email, algo más completo pero igual de directo.
- No uses las palabras match, networking, sinergias, leads ni perfil profesional. No menciones Coincide.
- Responde solo con el texto del mensaje.`;

export async function writeFollowup(f: FollowInput): Promise<Followup> {
  const rules = () => ruleFollowup(f);
  if (!claudeEnabled()) return rules();
  try {
    const res = await getClient().messages.create({
      ...fast(),
      max_tokens: 300,
      output_config: { effort: "low" },
      system: [{ type: "text", text: FOLLOW_SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [{
        role: "user",
        content: `Escribe: ${f.meName}. Para: ${f.otherName}. Canal: ${f.channel}.
De qué hablasteis: ${f.resumen ?? "no hay nota"}${f.temas.length ? ` (temas: ${f.temas.join(", ")})` : ""}
Compromisos de ${f.meName.split(" ")[0]} (cúmplelos en el mensaje):
${f.mine.map((c) => `- ${c}`).join("\n") || "- (ninguno)"}
Compromisos de ${f.otherName.split(" ")[0]} (recuérdalos con tacto):
${f.theirs.map((c) => `- ${c}`).join("\n") || "- (ninguno)"}
Lo que tenéis en común: ${f.shared.join("; ") || "nada compartido"}
Contexto sobre ${f.otherName.split(" ")[0]}, dicho por ${f.otherName.split(" ")[0]} (solo para el tono, no lo cites):
- Qué le hace contestar: ${f.contestar || "no lo ha compartido"}
- Qué busca en el evento: ${f.busca || "no lo ha compartido"}`,
      }],
    }, { timeout: 25000, maxRetries: 1 });
    track(res.usage, "seguimiento");
    if (res.stop_reason === "refusal") return rules();
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(" ").replace(/\s+/g, " ").trim()
      .replace(/^["«]|["»]$/g, "").replace(/!/g, ".").replace(/¡/g, "");
    return text ? { text, via: "claude" } : rules();
  } catch (e) {
    console.error("[claude] seguimiento:", (e as Error).message);
    return rules();
  }
}

/** Respaldo: plantilla que convierte cada compromiso tuyo en hecho, con huecos entre corchetes. */
export function ruleFollowup(f: FollowInput): Followup {
  const name = f.otherName.split(" ")[0];
  const short = /corto|cortito|dos l[ií]neas|tres l[ií]neas|tres minutos|al grano|sin rodeos/i.test(f.contestar ?? "");
  const lc = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);
  const lines = [`Hola, ${name}. Un placer conocerte ayer${f.temas[0] ? ` y hablar de ${lc(f.temas[0])}` : ""}.`];
  for (const c of f.mine) lines.push(doneVersion(c));
  if (f.theirs.length && !short) lines.push(`Cuando puedas, lo que comentaste: ${lc(f.theirs[0]).replace(/…$/, "").replace(/\bsu\b/g, "tu").replace(/\bsuy(a|o)\b/g, "tuy$1").replace(/^pasar /, "pasarme ")}. Sin prisa.`);
  else if (f.theirs.length) lines.push("Lo tuyo, cuando puedas y sin prisa.");
  if (lines.length === 1) lines.push("Si en algo te puedo echar una mano, dime.");
  return { text: lines.join(" ").replace(/\.\./g, "."), via: "reglas" };
}
function doneVersion(c: string) {
  const l = low(c);
  const who = c.match(/contacto de ([A-ZÁÉÍÓÚ][\wáéíóúñ]+)/)?.[1];
  if (/contacto/.test(l)) return who ? `Te paso el contacto de ${who}: [correo de ${who}].` : "Te paso el contacto que te dije: [contacto].";
  if (/deck|presentaci|document|descripci/.test(l)) return /descripci/.test(l) ? "Te adjunto la descripción del puesto: [enlace]." : "Te adjunto el deck: [enlace].";
  if (/presentar|presento/.test(l)) return "Te presento por email a quien te dije: [correo].";
  if (/padel|cafe|quedar|comer|jugar/.test(l)) return `Y lo ${l.includes("padel") ? "del pádel" : "de vernos"} sigue en pie: dime un día y lo cerramos.`;
  return `${c.replace(/…$/, "")}: hecho. [detalle]`;
}

/* ---------- Volvéis a coincidir: eventos futuros de Luma, simulados para la demo ---------- */

export interface FutureEvent { id: string; name: string; date: string; city: string; simulated: true }
export const FUTURE_EVENTS: FutureEvent[] = [
  { id: "f-seriea", name: "Founders & Funds: cómo levantar una serie A en 2027", date: "2027-01-21", city: "Madrid", simulated: true },
  { id: "f-pe", name: "Mujeres en fondos: desayuno de private equity y venture", date: "2027-01-28", city: "Madrid", simulated: true },
  { id: "f-padel", name: "Pádel y startups: torneo del ecosistema", date: "2027-02-06", city: "Barcelona", simulated: true },
  { id: "f-claude", name: "Claude Community Madrid: demo day", date: "2027-02-18", city: "Madrid", simulated: true },
];
/** Quién va a cada evento futuro (simulado y determinista). La persona de demo y Carla V. coinciden en dos. */
export function goesTo(attendeeId: string, ev: FutureEvent): boolean {
  const fixed: Record<string, string[]> = { "demo-natalia": ["f-seriea", "f-pe", "f-padel"], R037: ["f-pe", "f-padel"] };
  if (fixed[attendeeId]) return fixed[attendeeId].includes(ev.id);
  let h = 0;
  for (const ch of attendeeId + ev.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 4 === 0;
}
