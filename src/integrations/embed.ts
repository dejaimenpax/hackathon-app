// Contexto de alojamiento: Coincide puede ir suelto o embebido en un iframe de una plataforma (hoy, Luma).
// Las pantallas solo preguntan aquí; para otra plataforma se cambia este archivo, no las pantallas.
import { CLOSE_MSG, getPlugin } from "./luma/plugin";

export const embedded = window.parent !== window;

/** Dentro de la plataforma, salir significa cerrar el panel, no ir a la portada de Coincide. */
export function leaveApp() {
  if (embedded) window.parent.postMessage(CLOSE_MSG, location.origin);
  else location.hash = "/";
}

/** El chat se puede desactivar desde la plataforma anfitriona. */
export const assistantEnabled = () => !embedded || getPlugin().chat;
