import type { AiProvider } from "../types.ts";
import { ruleAsk } from "./ask.ts";
import { ruleExtract } from "./extract.ts";
import { ruleIcebreaker } from "./icebreaker.ts";
import { ruleOnboard } from "./onboard.ts";

/** Proveedor sin LLM: determinista, gratis y sin red. También es el respaldo de los demás. */
export function createRulesProvider(): AiProvider {
  return {
    name: "reglas",
    async extractFacts(text) {
      return { facts: ruleExtract(text), via: "reglas" };
    },
    async icebreaker(input) {
      return ruleIcebreaker(input);
    },
    async ask(me, others, history) {
      const last = history.filter((h) => h.role === "user").at(-1)?.content ?? "";
      return ruleAsk(me, others, last);
    },
    async onboard(_name, history, current) {
      const turns = history.filter((h) => h.role === "user").length;
      return ruleOnboard(history.at(-1)?.content ?? "", turns, current);
    },
  };
}
