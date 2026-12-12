import type { Config } from "../config.ts";
import { createPresidioGuard } from "./presidio.ts";
import { rulesGuard } from "./rules.ts";
import type { PiiGuard } from "./types.ts";

export type { PiiGuard } from "./types.ts";
export { piiFilter } from "./middleware.ts";

/** Presidio si hay PRESIDIO_URL; si no, las reglas compartidas. */
export function createPiiGuard(config: Config): PiiGuard {
  const { presidio } = config.pii;
  return presidio.url ? createPresidioGuard(presidio) : rulesGuard;
}
