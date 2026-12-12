import { fold } from "../text.ts";
import { ALIASES } from "./aliases.ts";

/** Clave canónica de un label: dos facts coinciden si su clave es igual. */
export function normalize(label: string): string {
  const s = fold(label)
    .replace(/\b(19|20)\d{2}\b/g, "")
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/^(el|la|los|las|en|un|una)\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
  return ALIASES[s] ?? s;
}
