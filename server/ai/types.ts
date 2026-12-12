import type { Attendee, Fact } from "../../shared/domain.ts";

export interface AskTurn { role: "user" | "assistant"; content: string }
export interface AskResult { reply: string; people: { id: string; reason: string }[]; via: string }
export interface ExtractResult { facts: Fact[]; via: string }
export interface IcebreakerInput { myName?: string; otherName: string; shared: string[] }
export interface IcebreakerResult { opener: string; via: string }

/**
 * Puerto de IA. Cada capacidad tiene una implementación con LLM y otra por reglas.
 * `via` indica quién respondió ("claude", "reglas"...) y la UI lo usa para etiquetar.
 */
export interface AiProvider {
  readonly name: string;
  /** Saca facts de texto libre. `known` son labels ya usados en el evento, para unificar. */
  extractFacts(text: string, known: string[]): Promise<ExtractResult>;
  /** Una frase para empezar a hablar a partir de lo que dos personas tienen en común. */
  icebreaker(input: IcebreakerInput): Promise<IcebreakerResult>;
  /**
   * Chat "Pregúntale a Coincide". `others` llega con `work` (datos internos) y solo facts visibles.
   * Debe devolver como mucho 3 ids que existan en `others`.
   */
  ask(me: Attendee, others: Attendee[], history: AskTurn[]): Promise<AskResult>;
}
