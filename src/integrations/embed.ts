// Contexto de alojamiento: Coincide puede ir suelto o embebido en un iframe de una plataforma
// (Luma, Eventbrite, Meetup…). Las pantallas solo preguntan aquí, no miran la URL ni el iframe.
import { CLOSE_MSG, getPlugin } from "./plugin";

export const embedded = window.parent !== window;

/** Plataforma que nos embebe (`?embed=luma`), o null si vamos sueltos. Sin validar: ver features/hosts/hosts.ts. */
export const embedHost = new URLSearchParams(location.search).get("embed");

/** Dentro de otra plataforma, salir significa cerrar el panel, no ir a la portada de Coincide. */
export function leaveApp() {
  if (embedded) window.parent.postMessage(CLOSE_MSG, location.origin);
  else location.hash = "/";
}

/** El organizador puede desactivar el chat desde la plataforma anfitriona. */
export const assistantEnabled = () => !embedded || getPlugin(embedHost ?? "").chat;
