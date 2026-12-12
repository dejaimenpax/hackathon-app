import type { Config } from "../config.ts";
import { createClaudeProvider } from "./claude/provider.ts";
import { createRulesProvider } from "./rules/index.ts";
import type { AiProvider } from "./types.ts";

export type { AiProvider, AskTurn, AskResult, OnboardTurn, OnboardResult } from "./types.ts";

/** Elige el proveedor de IA según la config. Para añadir otro (OpenAI, local...), impleméntalo y elígelo aquí. */
export function createAi(config: Config): AiProvider {
  const rules = createRulesProvider();
  if (!config.claude.enabled) return rules;
  return createClaudeProvider({ model: config.claude.model, fallback: rules });
}
