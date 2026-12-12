import type { Attendee, Fact } from "../../shared/domain.ts";

export interface AskTurn { role: "user" | "assistant"; content: string }
export interface AskResult { reply: string; people: { id: string; reason: string }[]; via: string }
export interface ExtractResult { facts: Fact[]; via: string }
export interface IcebreakerInput { myName?: string; otherName: string; shared: string[] }
export interface IcebreakerResult { opener: string; via: string }
export type OnboardTurn = AskTurn;
export interface OnboardResult { reply: string; facts: Fact[]; done: boolean; via: string }
/** Plan para el tiempo que tienes: `slots` conversaciones como mucho, opcionalmente con un objetivo. */
export interface PlanInput { minutes: number; slots: number; goal?: string }
export interface PlanResult { brief: string; people: { id: string; reason: string; opener: string }[]; via: string }
/** Nota dictada tras una conversación, ya resumida. */
export interface NoteResult { summary: string; points: string[]; followUp: string | null; via: string }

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
  /**
   * Un turno del onboarding por chat. Devuelve la respuesta, el perfil COMPLETO actualizado
   * (conserva id y visibilidad de lo que ya había) y `done` cuando la charla termina. No guarda nada.
   * `known`: etiquetas visibles de la sala, para que los labels coincidan.
   */
  onboard(name: string, history: OnboardTurn[], current: Fact[], known: string[]): Promise<OnboardResult>;
  /**
   * Prioriza con quién hablar en el tiempo que tiene `me`. `others` llega como en `ask` (con `work`, solo facts
   * visibles, sin quien ya ha hablado). Devuelve como mucho `slots` ids de `others`, en orden, con motivo y frase.
   */
  plan(me: Attendee, others: Attendee[], input: PlanInput): Promise<PlanResult>;
  /** Resume una nota dictada sobre una conversación (`about`: nombre de la otra persona, si se sabe). No guarda nada. */
  summarizeNote(text: string, about?: string): Promise<NoteResult>;
}
