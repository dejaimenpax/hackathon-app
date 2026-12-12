import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { normalize } from "../src/lib/match.ts";
import { completeness, FACETS } from "../src/lib/complete.ts";
import type { Fact } from "../src/lib/types.ts";
import { claudeEnabled, extractFacts } from "./claude.ts";

const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

const SOFT_TURNS = 8; // desde aquí solo pregunta si quiere añadir algo más
const MAX_TURNS = 12; // tope de respuestas de la persona; index.ts manda las últimas 24 intervenciones
const WRAP = "¿Hay algo más que quieras contar, o con esto estás contento?";

export interface OnboardTurn { role: "user" | "assistant"; content: string }
export interface OnboardResult { reply: string; facts: Fact[]; skipped: string[]; closing: boolean; done: boolean; via: string }

const Schema = z.object({
  reply: z.string(), // primero: al final a veces llegaba vacía
  facts: z.array(z.object({
    category: z.enum(["evento", "origen", "vivido", "viaje", "hobby", "estudios", "trabajo", "tema", "otro"]),
    label: z.string(),
    year: z.number().int().nullable(),
    detail: z.string(),
    fun: z.boolean(),
  })),
  skipped: z.array(z.enum(["vivido", "evento", "viaje", "hobby", "origen", "estudios", "trabajo", "tema", "fun"])),
  closing: z.boolean(),
  done: z.boolean(),
});

const SYSTEM = `Eres Coincide. Haces el onboarding de una persona que ya tiene plaza en un evento. Charlas con ella para conocerla y que luego la app le enseñe con qué asistentes tiene algo en común. Puedes preguntar dónde trabaja y dónde ha trabajado, pero nunca su cargo, su sueldo ni si busca empleo. No digas que ya sabes algo de su trabajo ni de sus redes.

La conversación ("reply"):
- Español de España, tuteando, con naturalidad y curiosidad. Una o dos frases cortas y una sola pregunta. Sin listas, markdown, emojis ni exclamaciones.
- Reacciona a algo concreto que haya dicho antes de preguntar. Tira del hilo cuando haya una anécdota.
- La persona ve una barra de perfil completo que sube con lo que cuenta. Un perfil completo tiene: dónde ha estudiado, dónde trabaja y ha trabajado, fun facts (cuantos más, mejor), hobbies, temas que le interesan, dos eventos, dónde ha vivido, un viaje y de dónde es. El año de sitios, eventos y viajes también cuenta, porque une a quien estuvo a la vez.
- Debajo tienes lo que falta, de más a menos importante. Descuenta lo que acaba de contar y lleva la charla hacia lo siguiente que falte. Enlázalo con lo que ha dicho, que no parezca un formulario: si vivió en Lisboa, pregunta a qué concierto fue allí.
- Cuando encaje, una misma pregunta puede cubrir dos cosas que faltan ("¿dónde estudiaste y dónde trabajas ahora?"). Si falta un año, pídelo de paso.
- Si contesta en general ("me gusta la música"), pide lo concreto: qué concierto, qué grupo. Lo concreto es lo que da coincidencias.
- No hables de porcentajes ni de rellenar la barra.
- Puede no querer contestar a algo, y está bien. Dale la razón en pocas palabras, sin pedir motivos ni insistir, y pasa a otro tema. No vuelvas a ese tema en toda la charla, salvo que lo saque la persona. No todo el mundo ha vivido fuera, ha viajado o ha estudiado. No querer responder a una pregunta no es querer parar: sigue con otro tema más fácil.
- Lo que llega puede ser una transcripción de voz: interpreta los nombres mal transcritos con sentido común.

El perfil ("facts"): devuelve siempre el perfil COMPLETO, con lo que ya había más lo nuevo y las correcciones.
- Cada fact es un hecho concreto que la persona ha dicho de sí misma. No deduzcas ni inventes.
- category: evento (torneo, festival, concierto, congreso), origen, vivido (donde vivió), viaje, hobby (lo que practica), estudios (universidad, colegio, carrera o programa; si dice el centro, usa el centro), trabajo (una empresa u organización donde trabaja o ha trabajado, un fact por cada una; si no da el nombre, el sector), tema (algo de lo que hablaría horas, como "Cine de terror" o "Historia de Roma"), otro (fun facts, uno por cada cosa: lo que sorprende a la gente cuando lo cuenta, como "Salió de extra en una serie"). Tira del hilo de los fun facts y pide otro cuando uno salga con gusto.
- label: corto, canónico, en español y sin año ("Primavera Sound", "Londres", "Pádel", "Erasmus en Bolonia"). Si equivale a una etiqueta de la lista de la sala, usa exactamente esa. No menciones nunca esa lista ni pongas sus eventos como ejemplo al preguntar.
- year: solo si lo dice o se deduce sin duda; si no, null.
- detail: el matiz que lo hace interesante, en tercera persona y en menos de 12 palabras ("Vio la final desde la última fila"). Si no hay, cadena vacía.
- fun: true solo en las 1 a 3 cosas más sorprendentes o divertidas, las que harían que alguien se acercase a preguntar.
- No guardes nunca salud, religión, ideología, orientación sexual, datos de contacto, datos de terceras personas, ni el puesto o cargo, aunque los cuente (tampoco en "detail"). Si pide quitar algo, quítalo.

Lo que no quiere contar ("skipped"): la lista COMPLETA de temas que ha preferido no contestar o que ha dicho que no tiene, con lo que ya había más lo nuevo. Usa: vivido, evento, viaje, hobby, origen, estudios, trabajo, tema, fun (los fun facts). Si no quiso contestar a tu última pregunta, añade el tema por el que preguntabas. Solo cuenta si lo dice: contestar a otra cosa o dejar parte de la pregunta sin responder no es negarse. Si al final lo cuenta, quítalo. No lo guardes nunca como fact.

Terminar ("closing" y "done"): la última palabra es de la persona.
- Cuando no falte casi nada (como mucho dos cosas), cuando haya evitado tres preguntas seguidas, o tras 6 o 7 respuestas, no te despidas todavía: pregunta con tus palabras si hay algo más que quiera contar o si con esto está a gusto. Solo esa pregunta, sin meter otro tema. Entonces "closing" es true y "done" false.
- Si a esa pregunta responde con algo nuevo, apúntalo y vuelve a preguntar lo mismo con otras palabras ("closing" true). Si dice que sí sin contar nada, dile que adelante ("closing" false).
- "done" es true solo cuando diga que no hay nada más o que está contenta, o en cuanto quiera parar o se le note con prisa, sin preguntarle nada más. Entonces "closing" es false.
- En cualquier otro caso los dos son false.
- Si es true, "reply" es una despedida de una o dos frases que recoge algo de lo que ha contado, sin ninguna pregunta.`;

// Editar los facts desde el perfil: misma charla, pero la persona ya sabe lo que quiere cambiar.
const EditSchema = Schema.extend({ facts: z.array(Schema.shape.facts.element.extend({ id: z.string(), visible: z.boolean() })) });
const EDIT = `

Ahora no es el onboarding: la persona ya tiene perfil y ha abierto este chat para cambiarlo. Esto manda sobre lo anterior:
- Haz justo lo que pida: añadir, corregir, quitar, ocultar o volver a enseñar. Devuelve el perfil COMPLETO y deja igual, palabra por palabra, todo lo que no mencione.
- "id": el que ya tenía el fact, también si cambias su texto o su año; cadena vacía si es nuevo. "visible": false si está oculto o pide ocultarlo; no lo cambies si no lo pide. Los nuevos, true.
- Si no queda claro a qué fact se refiere, pregúntalo y no cambies nada todavía.
- "reply": di en una frase qué has cambiado y pregunta si quiere algo más. No hagas preguntas para conocerla mejor, salvo que quiera completar el perfil o pida ideas: entonces pregunta por lo siguiente que falte, de una en una. Aún no está guardado: lo revisa y lo guarda al terminar.
- "closing": true cuando tu respuesta solo pregunte si quiere algo más. "done": true solo cuando diga que no quiere nada más. Entonces "reply" es un cierre de una frase.`;

/** Un turno de la charla. "off" son los temas sin permiso: no se preguntan y, si salen, no se guardan. */
export async function onboard(name: string, history: OnboardTurn[], current: Fact[], known: string[], edit: boolean | "fill" = false, skip: string[] = [], off: string[] = []): Promise<OnboardResult> {
  const r = await turn(name, history, current, known, edit, [...skip, ...off], off);
  const ids = FACETS.map((f) => f.id);
  return {
    ...r,
    facts: r.facts.filter((f) => !off.includes(f.category === "otro" ? "fun" : f.category)),
    skipped: ids.filter((id) => r.skipped.includes(id) || off.includes(id)),
  };
}

async function turn(name: string, history: OnboardTurn[], current: Fact[], known: string[], edit: boolean | "fill" = false, skip: string[], off: string[]): Promise<OnboardResult> {
  const turns = history.filter((h) => h.role === "user").length;
  const last = history.at(-1)?.content ?? "";
  const before = FACETS.map((f) => f.id).filter((id) => skip.includes(id));
  if (!claudeEnabled()) return edit ? ruleEdit(last, current, before) : ruleOnboard(last, turns, current, history, before);

  const profile = current.map(({ id, visible, category, label, year, detail, fun }) => ({ ...(edit && { id, visible }), category, label, year: year ?? null, detail: detail ?? "", fun: !!fun }));
  const call = () => getClient().messages.parse({
    model: MODEL,
    max_tokens: 6000,
    output_config: { effort: "low", format: zodOutputFormat(edit ? EditSchema : Schema) },
    system: [
      { type: "text", text: `${SYSTEM}${edit ? EDIT : ""}\n\nEtiquetas de la sala: ${known.join(" · ")}`, cache_control: { type: "ephemeral" } },
      { type: "text", text: `Hoy es ${new Date().toISOString().slice(0, 10)}. Perfil hasta ahora (JSON): ${JSON.stringify(profile)}\nLo que falta, antes de su última respuesta: ${completeness(current, before).missing.map((m) => m.missing).join("; ") || "nada"}. Ha preferido no contar: ${before.join(", ") || "nada"}.${off.length ? ` No ha dado permiso para: ${off.join(", ")}. No preguntes por ello ni lo apuntes. Si lo cuenta, dile en pocas palabras que no lo guardas porque lo ha apagado, y sigue con otra cosa.` : ""}${edit === "fill" ? " Ha abierto el chat para completar el perfil: tras apuntar lo que diga, pregunta por lo siguiente que falte. Si ya no falta nada, pregunta si quiere contar algo más o si con esto está a gusto, con closing true." : ""}${turns >= MAX_TURNS ? "\nEsta es la última respuesta: despídete y marca done como true." : turns >= SOFT_TURNS && !edit ? "\nLa charla ya es larga: no saques temas nuevos. Apunta lo que diga y pregunta solo si quiere contar algo más o si con esto está a gusto (closing true), o despídete si ya ha dicho que está." : ""}` },
    ],
    messages: [
      { role: "user", content: `Soy ${name.split(" ")[0]}. ${edit ? "Quiero cambiar mi perfil." : "Empezamos."}` },
      ...history.map((h) => ({ role: h.role, content: h.content.slice(0, 5000) })),
    ],
  });
  let res = await call();
  // A veces rellena los facts y deja la respuesta vacía, y entonces "done" tampoco es de fiar: se repite una vez.
  if (res.parsed_output && !res.parsed_output.reply.trim()) res = await call();
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("Claude no ha devuelto una respuesta válida");
  const out = res.parsed_output;
  const facts = keepIds(current, out.facts);
  const empty = !out.reply.trim(), end = turns >= MAX_TURNS;
  const next = edit === true || turns >= SOFT_TURNS ? undefined : completeness(facts, out.skipped).missing[0]?.ask;
  const reply = !empty ? out.reply : end ? "Listo. Revísalo antes de guardar." : `Vale. ${edit === true ? "¿Quieres cambiar algo más?" : next ?? WRAP}`;
  const done = end || (!empty && out.done);
  return { reply, facts, skipped: out.skipped, closing: !done && (empty ? !next : out.closing), done, via: "claude" };
}

type Draft = Omit<Fact, "id" | "visible"> & { id?: string; visible?: boolean };
const key = (f: { category: string; label: string }) => `${f.category}/${normalize(f.label)}`;

/** Conserva id y visibilidad de lo que ya estaba y descarta repetidos. */
function keepIds(prev: Fact[], next: Draft[]): Fact[] {
  const old = new Map(prev.map((f) => [key(f), f]));
  const byId = new Map(prev.map((f) => [f.id, f]));
  const used = new Set<string>();
  const seen = new Set<string>();
  return next.filter((f) => f.label.trim() && !seen.has(key(f)) && seen.add(key(f))).map((f) => {
    // Al corregir el texto de un fact cambia su clave: el id mantiene que siga oculto si lo estaba.
    const was = [byId.get(f.id ?? ""), old.get(key(f))].find((x) => x && !used.has(x.id));
    const id = was?.id ?? crypto.randomUUID();
    used.add(id);
    return {
    id,
    category: f.category,
    label: f.label.trim(),
    year: f.year,
    detail: f.detail || undefined,
    fun: f.fun || undefined,
    visible: f.visible ?? was?.visible ?? true,
    source: was && key(was) === key(f) ? was.source : "claude",
  }; });
}

// Sin clave solo sabe añadir; quitar y ocultar se hace en la lista.
async function ruleEdit(last: string, current: Fact[], skipped: string[]): Promise<OnboardResult> {
  const { facts } = await extractFacts(last, []);
  return { reply: facts.length ? "Añadido. Revísalo y guárdalo." : "No he encontrado nada que añadir. Puedes quitar u ocultar cosas en la lista.", facts: keepIds(current, [...current, ...facts.map((f) => ({ ...f, id: "" }))]), skipped, closing: false, done: true, via: "reglas" };
}

// Sin clave: pregunta por lo que falta y extrae por patrones.
async function ruleOnboard(last: string, turns: number, current: Fact[], history: OnboardTurn[], before: string[]): Promise<OnboardResult> {
  const { facts } = await extractFacts(last, []);
  const all: Draft[] = [...current, ...facts];
  // La respuesta a "qué sorprende de ti" o "de qué hablarías horas" vale tal cual.
  const asked = history.filter((h) => h.role === "assistant").map((h) => h.content);
  const was = FACETS.find((t) => asked.at(-1)?.includes(t.ask))?.id;
  const no = /prefiero no|no quiero|es personal|paso de|^paso\b|siguiente pregunta|^no( lo)? s[eé]\b/i.test(last);
  const topic = /trabaj/i.test(last) ? "trabajo" : was;
  const skipped = no && topic ? [...new Set([...before, topic])] : before;
  const wrapped = asked.at(-1)?.includes(WRAP);
  const stop = !no && /estoy content[oa]|a gusto|es todo|nada más|ya está|lo dejamos|basta|prisa/i.test(last);
  const enough = stop || (wrapped && /^(no|nada|ya|listo)(?![a-záéíóúñ])/i.test(last.trim()));
  if (!facts.length && !no && !enough && last.trim() && (was === "fun" || was === "tema")) all.push({ category: was === "tema" ? "tema" : "otro", label: last.trim().slice(0, 90), year: null, fun: was === "fun" });
  const next = keepIds(current, all);
  if ((enough && !facts.length) || turns >= MAX_TURNS) return { reply: "Con esto ya te conozco un poco. Gracias por contármelo.", facts: next, skipped, closing: false, done: true, via: "reglas" };
  const ask = turns >= SOFT_TURNS || wrapped ? undefined : completeness(next, skipped).missing.find((m) => !asked.some((a) => a.includes(m.ask)));
  return { reply: `${no ? "Sin problema." : "Gracias por contármelo."} ${ask?.ask ?? WRAP}`, facts: next, skipped, closing: !ask, done: false, via: "reglas" };
}
