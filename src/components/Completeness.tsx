import type { CSSProperties } from "react";
import { completeness } from "../lib/complete";
import type { Fact } from "../lib/types";
import { Points } from "./Points";

// Tramos de la barra: pocos y con nombre. Cada uno suma los puntos de sus facetas.
const GROUPS: [string, string[]][] = [
  ["Estudios", ["estudios"]], ["Trabajo", ["trabajo"]], ["Fun facts", ["fun"]],
  ["Hobbies", ["hobby", "tema"]], ["Eventos", ["evento"]], ["Sitios", ["vivido", "viaje", "origen"]],
];

/** Barra de perfil completo, con un tramo por tema. */
export function Completeness({ id, facts, skipped }: { id: string; facts: Fact[]; skipped?: string[] }) {
  const { percent, parts, missing } = completeness(facts, skipped);
  // Ejemplos de qué contar, no una lista de lo que falta.
  const ideas = new Intl.ListFormat("es").format(parts.filter((p) => missing.some((m) => m.id === p.id)).slice(0, 3).map((p) => p.missing));
  const groups = GROUPS.map(([name, ids]) => {
    const mine = parts.filter((p) => ids.includes(p.id));
    return { name, ratio: mine.reduce((n, p) => n + p.points * p.ratio, 0) / mine.reduce((n, p) => n + p.points, 0) };
  });
  return (
    <div className="complete">
      <div className="complete-top">
        <b><Points id={`perfil:${id}`} value={percent} />&nbsp;%</b>
        <span>{percent < 100 ? "de tu perfil" : "Perfil completo"}</span>
      </div>
      <div className="complete-bar" role="progressbar" aria-label="Perfil completo" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        {groups.map((g) => <span key={g.name} className={g.ratio > 0 ? "on" : ""}><i style={{ "--r": g.ratio } as CSSProperties} />{g.name}</span>)}
      </div>
      {percent < 100 && <p className="complete-ideas">{ideas ? `Cuéntame, por ejemplo, ${ideas}.` : "El resto te lo guardas. Con esto ya podemos buscar coincidencias."}</p>}
    </div>
  );
}
