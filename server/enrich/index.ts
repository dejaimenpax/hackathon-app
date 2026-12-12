import type { Config } from "../config.ts";
import { createNovaEnricher } from "./nova.ts";
import { sessionTokens } from "./nova-oauth.ts";
import type { ProfileEnricher } from "./types.ts";

export type { EnrichQuery, EnrichResult, ProfileEnricher } from "./types.ts";

/** Sin configuración, el enriquecimiento está apagado y la UI no lo ofrece. */
const disabled: ProfileEnricher = {
  name: "ninguno",
  enabled: false,
  async enrich() {
    return { found: false, facts: [], work: null, summary: "", via: "ninguno" };
  },
};

export function createEnricher(config: Config): ProfileEnricher {
  if (!config.nova.enabled) return disabled;
  return createNovaEnricher({ url: config.nova.mcpUrl, accessToken: sessionTokens(config.nova.sessionFile), model: config.claude.model, useClaude: config.claude.enabled });
}
