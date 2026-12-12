import { firstName, fold } from "../../../shared/text.ts";
import type { NoteResult } from "../types.ts";

// Lo que suena a "quedamos en algo": llamar, escribir, mandar, presentar a alguien...
const FOLLOW = /\b(llam|escrib|mand|envi|pas[ao] (el|la|su|mi)|qued|contact|present|seguimiento|linkedin|correo|email|semana que viene|manana|despues del evento)/;
// Cortes naturales de una nota dictada, que suele llegar sin puntos.
// " y " solo corta cuando lo que sigue suena a compromiso ("y quedamos en...", "y le voy a mandar...").
const SPLIT = /(?:[.!?;\n]+|,?\s+(?:además|ademas|también|tambien|pero|y luego|por cierto|me ha dicho que|me dijo que|dice que)\s+|,?\s+y\s+(?=(?:qued|le voy|les voy|me va a|nos vamos|vamos a|tengo que|hay que)))/i;

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const short = (s: string) => {
  const w = s.split(" ");
  return upper(w.length > 16 ? `${w.slice(0, 16).join(" ")}…` : s);
};

/** Resumen sin LLM: trocea la nota, se queda con 3 ideas y separa lo que suena a seguimiento. */
export function ruleNote(text: string, about?: string): NoteResult {
  const clean = text.replace(/\s+/g, " ").trim();
  const parts = clean
    .split(SPLIT)
    .map((s) => s.trim().replace(/^(y|que|pues|bueno|vale)\s+/i, ""))
    .filter((s) => s.split(" ").length >= 2);
  const follow = parts.find((p) => FOLLOW.test(fold(p)));
  const points = parts.filter((p) => p !== follow).slice(0, 3).map(short);
  const lead = points[0] ?? short(follow ?? clean);
  return {
    summary: about ? `Con ${firstName(about)}: ${lower(lead)}` : lead,
    points,
    followUp: follow ? short(follow) : null,
    via: "reglas",
  };
}
