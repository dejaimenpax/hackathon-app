// Detector sin servicios externos: las reglas compartidas con el cliente.
import { detectPii } from "../../shared/pii.ts";
import type { PiiGuard } from "./types.ts";

export const rulesGuard: PiiGuard = { name: "reglas", scan: async (text) => detectPii(text) };
