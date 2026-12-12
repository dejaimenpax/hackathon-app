import type { Category, Fact } from "../../../shared/domain.ts";

export type RawFact = { category: Category; label: string; year: number | null };

export const toFact = (source: Fact["source"]) => (f: RawFact, i: number): Fact => ({
  id: `${Date.now().toString(36)}-${i}`,
  category: f.category,
  label: f.label,
  year: f.year,
  visible: true,
  source,
});

// Modo sin clave: patrones simples en español.
export function ruleExtract(text: string): Fact[] {
  const out: RawFact[] = [];
  const sentences = text.split(/[.\n;]+|(?:,|\s+y)\s+(?=(?:estuve|fui|viv[ií]|he vivido|soy|me gusta|me encanta|juego|hago|hice|he estado|nac[ií]|practico)\b)/i);
  const cap = (s: string) => s.trim().replace(/^(el|la|los|las)\s+/i, "").replace(/^\w/, (c) => c.toUpperCase());
  const yearOf = (s: string) => {
    const m = s.match(/\b(19[5-9]\d|20[0-3]\d)\b/);
    return m ? Number(m[1]) : null;
  };
  const clean = (s: string) => cap(s.replace(/\b(en|el año)?\s*(19|20)\d{2}\b/g, "").replace(/\s+/g, " ").trim());
  for (const raw of sentences) {
    const s = raw.trim();
    let m;
    if ((m = s.match(/\b(?:soy de|nac[ií] en)\s+(.+)/i))) out.push({ category: "origen", label: clean(m[1]), year: null });
    else if ((m = s.match(/\b(?:viv[ií]|he vivido|estuve viviendo)\s+(?:\w+\s+a[ñn]os\s+)?en\s+(.+)/i))) out.push({ category: "vivido", label: clean(m[1]), year: yearOf(s) });
    else if ((m = s.match(/\berasmus\s+(?:en\s+)?(.+)/i))) out.push({ category: "estudios", label: `Erasmus en ${clean(m[1])}`, year: yearOf(s) });
    else if ((m = s.match(/\b(?:estuve en|fui a|fui al|he ido a|he estado en)\s+(.+)/i))) {
      const label = clean(m[1].replace(/^l\s+/, ""));
      const isEvent = /open|festival|summit|congreso|marat[oó]n|final|concierto|mundial|cool|sound|f1|gran premio|feria|world/i.test(label);
      out.push({ category: isEvent ? "evento" : "viaje", label, year: yearOf(s) });
    } else if ((m = s.match(/\b(?:me gusta(?:n)?|me encanta(?:n)?|juego al?|practico|hago)\s+(.+)/i)))
      for (const h of m[1].split(/\s+y\s+|,/)) if (h.trim()) out.push({ category: "hobby", label: clean(h), year: null });
  }
  return out.filter((f) => f.label.length > 1).slice(0, 10).map(toFact("usuario"));
}
