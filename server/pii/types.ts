// Puerto PiiGuard: quién detecta datos personales en el servidor. Presidio si está configurado; si no, reglas.
import type { PiiSpan } from "../../shared/pii.ts";

export interface PiiGuard {
  /** "presidio" o "reglas" (lo que se enseña en /api/health). */
  name: string;
  /** Tramos con datos personales. Nunca lanza: si el detector externo falla, devuelve lo de las reglas. */
  scan(text: string): Promise<PiiSpan[]>;
}
