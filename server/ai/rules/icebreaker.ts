import type { IcebreakerInput, IcebreakerResult } from "../types.ts";

export const genericOpener = (name: string) => `¡Hola ${name}! ¿Qué te ha traído a este evento?`;

export function ruleOpener(name: string, shared: string) {
  return `¡Hola ${name}! He visto en Coincide que ${shared.charAt(0).toLowerCase() + shared.slice(1)}. ¿Cómo fue tu experiencia?`;
}

export function ruleIcebreaker({ otherName, shared }: IcebreakerInput): IcebreakerResult {
  if (!shared?.length) return { opener: genericOpener(otherName), via: "reglas" };
  return { opener: ruleOpener(otherName, shared[0]), via: "reglas" };
}
