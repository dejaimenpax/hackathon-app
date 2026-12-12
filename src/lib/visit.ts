import type { Category, Fact, PreviewKind } from "./types";

/** Lo que marca alguien antes de apuntarse. Solo vive en esta pestaña hasta que se apunta y da permiso. */
export interface Visit { joined: boolean; picks: { key: string; kind: PreviewKind; label: string }[] }
const KEY = "coincide:antes";
export const visit = (): Visit => { try { return { joined: false, picks: [], ...JSON.parse(sessionStorage.getItem(KEY) ?? "{}") }; } catch { return { joined: false, picks: [] }; } };
export const saveVisit = (v: Visit) => sessionStorage.setItem(KEY, JSON.stringify(v));
export const joinList = (l: string[]) => new Intl.ListFormat("es").format(l);

const CAT: Partial<Record<PreviewKind, Category>> = { gusto: "hobby", vivido: "vivido", evento: "evento", viaje: "viaje" };
/** Lo marcado, como facts del perfil. El sector no: en el perfil va dónde trabajas, y eso se pregunta. */
export const visitFacts = (): Fact[] => !visit().joined ? [] : visit().picks.flatMap((p) => {
  const category = CAT[p.kind];
  return category ? [{ id: crypto.randomUUID(), category, label: p.label, year: null, visible: true, source: "usuario" as const }] : [];
});
