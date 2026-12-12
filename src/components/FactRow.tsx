import type { Fact } from "../lib/types";
import { CatIcon, Switch } from "./ui";

export const tag = (f: Fact) => (f.year ? `${f.label} ${f.year}` : f.label);

/** Un fact en la revisión: borrar o decidir si se enseña. */
export function FactRow({ f, onToggle, onRemove }: { f: Fact; onToggle: () => void; onRemove: () => void }) {
  return (
    <div className={`ob-fact ${f.visible ? "" : "off"}`}>
      <CatIcon cat={f.category} size={20} />
      <div><b>{tag(f)}</b>{f.detail && <span>{f.detail}</span>}</div>
      <button className="del" onClick={onRemove} aria-label={`Borrar ${f.label}`}>
        <svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M2 2l8 8M10 2l-8 8" /></svg>
      </button>
      <Switch on={f.visible} onChange={onToggle} label={`Mostrar ${f.label}`} />
    </div>
  );
}
