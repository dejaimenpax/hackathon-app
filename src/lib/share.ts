import type { Category } from "./types";

/** Lo que cada persona permite compartir antes de empezar. Lo apagado ni se pregunta ni se guarda. */
export type Share = Record<"pro" | "gustos" | "sitios", boolean>;
export const SHARE: { k: keyof Share; icon: Category; title: string; sub: string; facets: string[]; hello: string }[] = [
  { k: "pro", icon: "trabajo", title: "Estudios y trabajo", sub: "Dónde has estudiado, dónde trabajas y dónde has trabajado. Tu cargo no se enseña nunca.", facets: ["estudios", "trabajo"], hello: "dónde has estudiado, dónde trabajas o has trabajado" },
  { k: "gustos", icon: "hobby", title: "Intereses, hobbies y fun facts", sub: "Lo que te gusta y lo que sorprende de ti, para tener de qué hablar al saludar.", facets: ["hobby", "tema", "fun"], hello: "qué te gusta hacer" },
  { k: "sitios", icon: "vivido", title: "Sitios y eventos", sub: "De dónde eres, dónde has vivido, tus viajes y los conciertos o festivales a los que has ido.", facets: ["origen", "vivido", "viaje", "evento"], hello: "en qué sitios has vivido" },
];
export const ALL: Share = { pro: true, gustos: true, sitios: true };
export const offFacets = (s: Share) => SHARE.filter((g) => !s[g.k]).flatMap((g) => g.facets);
/** Primera pregunta del onboarding, solo con lo que se ha permitido. */
export const hello = (first: string, s: Share) => `Hola, ${first}. Cuéntame un poco de ti, por donde quieras: ${new Intl.ListFormat("es", { type: "disjunction" }).format(SHARE.filter((g) => s[g.k]).map((g) => g.hello))}.`;
