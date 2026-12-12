// Reglas por fase del evento. Las comparten el servidor (que las hace cumplir) y la app (que solo enseña lo permitido).
export type Phase = "antes" | "durante" | "despues";
export const PHASES: Phase[] = ["antes", "durante", "despues"];
export const PHASE_LABEL: Record<Phase, string> = { antes: "Antes", durante: "Durante", despues: "Después" };

export type Action = "propose" | "request" | "ask" | "meet" | "confirm" | "contact" | "next";
const RULES: Record<Action, Phase[]> = {
  propose: ["antes", "durante"], // antes, como máximo una pareja por persona
  request: ["antes", "durante"],
  ask: ["durante"], // «Pregúntale a Coincide»
  meet: ["durante"], // código de encuentro y puntos
  confirm: ["antes"], // «¿Confirmas que vas?»
  contact: ["despues"], // intercambiar contacto
  next: ["despues"], // apuntarse al próximo evento
};
export const can = (p: Phase, a: Action) => RULES[a].includes(p);

export type ContactKind = "linkedin" | "instagram" | "telefono";
export interface Contact { kind: ContactKind; value: string; simulated?: boolean }
export const CONTACT_LABEL: Record<ContactKind, string> = { linkedin: "LinkedIn", instagram: "Instagram", telefono: "Teléfono" };

/** Devuelve el contacto limpio o null si el formato no vale. */
export function cleanContact(kind: unknown, value: unknown): Contact | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (kind === "linkedin") {
    const m = v.match(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([A-Za-z0-9_-]{3,100})\/?$/i);
    return m ? { kind, value: `https://www.linkedin.com/in/${m[1]}` } : null;
  }
  if (kind === "instagram") {
    const m = v.match(/^@?([A-Za-z0-9._]{1,30})$/);
    return m ? { kind, value: `@${m[1]}` } : null;
  }
  if (kind === "telefono") {
    const digits = v.replace(/[\s-]/g, "");
    return /^\+?\d{9,15}$/.test(digits) ? { kind, value: digits } : null;
  }
  return null;
}

/** El contacto del otro solo sale del servidor cuando los dos han compartido el suyo. */
export function contactView(contacts: Record<string, Contact> | undefined, me: string, other: string) {
  const mine = contacts?.[me] ?? null;
  const theirs = contacts?.[other] ?? null;
  return { mine, theirs: mine && theirs ? theirs : null, theirsShared: !!theirs };
}

/**
 * Cifras para la prueba anónima: por debajo de 3 no se distingue (0, 1 y 2 dan 0) y el resto se
 * redondea hacia abajo a tramos, para que cambiar las opciones una y otra vez no señale a nadie.
 */
export function bucket(n: number): number {
  if (n < 3) return 0;
  if (n < 5) return 3;
  if (n < 10) return 5;
  return Math.floor(n / 10) * 10;
}
