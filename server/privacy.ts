// Reglas de privacidad en un solo sitio. Todo lo que sale hacia el cliente o hacia la IA pasa por aquí.
import type { Attendee } from "../shared/domain.ts";

/** Quita los facts que la persona ha ocultado. */
export const withVisibleFacts = (a: Attendee): Attendee => ({ ...a, facts: a.facts.filter((f) => f.visible) });

/** Lo que ve otro asistente: sin datos profesionales (`work`) y sin facts ocultos. */
export const publicView = ({ work: _w, ...a }: Attendee): Attendee => withVisibleFacts(a);
