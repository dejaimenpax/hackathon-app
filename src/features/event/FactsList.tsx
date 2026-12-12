import { CATEGORIES, type Attendee, type Category } from "@shared/domain";
import { CatIcon } from "@/ui/components";

/** Facts agrupados por categoría. `exclude`: ids que ya se muestran en otro sitio. */
export function FactsList({ facts, exclude }: { facts: Attendee["facts"]; exclude?: Set<string> }) {
  const rest = facts.filter((f) => !exclude?.has(f.id));
  const cats = (Object.keys(CATEGORIES) as Category[]).filter((c) => rest.some((f) => f.category === c));
  return (
    <>
      {cats.map((c) => (
        <div key={c}>
          <div className="section-header"><CatIcon cat={c} size={14} /> {CATEGORIES[c].title}</div>
          <div className="group">
            {rest.filter((f) => f.category === c).map((f) => (
              <div className="row" key={f.id}><div className="row-main"><div className="row-title">{f.label}{f.year ? <span className="muted"> · {f.year}</span> : null}{f.fun && <span className="fun-tag">Fun fact</span>}</div>{f.detail && <div className="row-sub">{f.detail}</div>}</div></div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
