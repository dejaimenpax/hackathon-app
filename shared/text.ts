// Utilidades de texto puras, compartidas por cliente y servidor.

/** Minúsculas y sin tildes: "Pádel" -> "padel". */
export const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Slug para URLs: "Évènement Démo!" -> "evenement-demo". Puede devolver "". */
export const slugify = (s: string, max = 32): string =>
  fold(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, max);

/** Primer nombre de pila. */
export const firstName = (name: string): string => name.split(" ")[0];
