// Contrato entre Luma (anfitrión) y Coincide (embebido). Estado del plug-in en la maqueta de Luma. Lo cambia el organizador y lo leen
// la página del evento y Coincide (mismo origen), así se ve el efecto al momento.
export interface PluginState { active: boolean; block: boolean; chat: boolean; email: boolean }
const KEY = "coincide:luma-plugin";
const DEFAULT: PluginState = { active: true, block: true, chat: true, email: true };

export function getPlugin(): PluginState {
  try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return DEFAULT; }
}
export function setPlugin(s: PluginState) { localStorage.setItem(KEY, JSON.stringify(s)); }

/** Coincide abierto dentro del panel de Luma. */
export const CLOSE_MSG = "coincide:close";
