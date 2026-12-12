import type { Fact } from "../../shared/domain.ts";

/** A quién buscar. `hints`: lo que la persona quiera añadir para encontrarla (URL de LinkedIn, ciudad...). */
export interface EnrichQuery { name: string; hints?: string }

export interface EnrichResult {
  found: boolean;
  /** Facts PROPUESTOS: la persona decide cuáles añade. Solo categorías personales (sitios, estudios, aficiones...). */
  facts: Fact[];
  /** Datos profesionales para el buscador. Solo servidor: nunca salen hacia el cliente. */
  work: Record<string, string> | null;
  /** Una frase para la persona, sin puesto ni empresa. */
  summary: string;
  via: string;
}

/**
 * Puerto de enriquecimiento de perfiles a partir de fuentes externas (hoy, el MCP de Nova Recruiter).
 * Solo se llama con permiso explícito de la persona. No guarda nada.
 */
export interface ProfileEnricher {
  readonly name: string;
  readonly enabled: boolean;
  enrich(query: EnrichQuery, known: string[]): Promise<EnrichResult>;
}
