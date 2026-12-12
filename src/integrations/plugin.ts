// Contrato entre la plataforma anfitriona (Luma, Eventbrite, Meetup…) y Coincide embebido.
// Estado de Coincide en cada plataforma de la maqueta. Lo cambia el organizador y lo leen
// la página del evento y Coincide (mismo origen), así se ve el efecto al momento.
export interface PluginState { active: boolean; block: boolean; chat: boolean; email: boolean }
const KEY = (host: string) => `coincide:plugin:${host}`;
const DEFAULT: PluginState = { active: true, block: true, chat: true, email: true };

export function getPlugin(host: string): PluginState {
  try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY(host)) ?? "{}") }; } catch { return DEFAULT; }
}
export function setPlugin(host: string, s: PluginState) { localStorage.setItem(KEY(host), JSON.stringify(s)); }

/** Coincide abierto dentro del panel de la plataforma. */
export const CLOSE_MSG = "coincide:close";
