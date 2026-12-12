import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Insights } from "../lib/types";

export type MapView = "before" | "possible" | "now";
const GOLD = Math.PI * (3 - Math.sqrt(5));

/** Parte una etiqueta en líneas de unos 15 caracteres. */
function lines(s: string) {
  return s.split(" ").reduce<string[]>((out, w) => {
    const last = out.at(-1);
    if (last !== undefined && `${last} ${w}`.length <= 15) out[out.length - 1] = `${last} ${w}`; else out.push(w);
    return out;
  }, []);
}

/** Cada punto es una persona sin nombre, en el tema que la une a más gente. Las líneas cambian según la vista. */
export function RoomMap({ map, view, label, focus, onFocus }: { map: Insights["map"]; view: MapView; label: string; focus: number | null; onFocus: (g: number | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    if (box.current) o.observe(box.current);
    return () => o.disconnect();
  }, []);

  const L = useMemo(() => {
    const small = w < 520, gap = small ? 8.5 : 12.5, h = small ? 470 : 540;
    const rad = map.groups.map((g) => gap * Math.sqrt(g.n) + 6);
    const sum = rad.reduce((s, r) => s + r + gap * 2.4, 0);
    let acc = 0;
    const centers = rad.map((r) => {
      const slot = r + gap * 2.4, t = -Math.PI / 2 + ((acc + slot / 2) / sum) * Math.PI * 2;
      acc += slot;
      return { x: w / 2 + (w / 2 - Math.max(r, small ? 48 : 74) - 4) * Math.cos(t), y: h / 2 + 12 + (h / 2 - r - 32) * Math.sin(t) };
    });
    const seen = map.groups.map(() => 0);
    const pos = map.nodes.map(({ g }) => { const i = seen[g]++; const r = gap * Math.sqrt(i + 0.5); return { x: centers[g].x + r * Math.cos(i * GOLD), y: centers[g].y + r * Math.sin(i * GOLD) }; });
    return { h, rad, centers, pos, dot: small ? 4 : 5 };
  }, [w, map]);

  const path = ([a, b]: [number, number]) => {
    const p = L.pos[a], q = L.pos[b], same = map.nodes[a].g === map.nodes[b].g, k = same ? 0 : 0.45;
    const cx = (p.x + q.x) / 2 + (w / 2 - (p.x + q.x) / 2) * k, cy = (p.y + q.y) / 2 + (L.h / 2 - (p.y + q.y) / 2) * k;
    return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
  };
  const off = (l: [number, number]) => focus !== null && !l.some((n) => map.nodes[n].g === focus);
  const layer = (v: MapView, list: [number, number][]) => (
    <g className={`rm-${v} ${view === v ? "on" : ""}`}>
      {list.map((l, i) => <path key={i} d={path(l)} pathLength={1} className={off(l) ? "off" : ""} style={{ transitionDelay: v === "now" && view === v ? `${i * 22}ms` : "0ms" }} />)}
    </g>
  );

  return (
    <div ref={box} className="rm">
      {w > 0 && (
        <svg width={w} height={L.h} role="img" aria-label={label}>
          {map.groups.map((g, i) => <circle key={g.label} className="rm-disc" cx={L.centers[i].x} cy={L.centers[i].y} r={L.rad[i]} />)}
          {layer("possible", map.possible)}{layer("before", map.before)}{layer("now", map.now)}
          {map.nodes.map((n, i) => <circle key={i} className={`rm-dot ${view === "now" && n.met ? "met" : ""} ${focus !== null && focus !== n.g ? "off" : ""}`} cx={L.pos[i].x} cy={L.pos[i].y} r={L.dot} />)}
          {map.groups.map((g, i) => {
            const t = lines(g.label), y = L.centers[i].y - L.rad[i] - 7 - (t.length - 1) * 15;
            return (
              <g key={g.label} onPointerEnter={() => onFocus(i)} onPointerLeave={() => onFocus(null)} onClick={() => onFocus(focus === i ? null : i)}>
                <circle cx={L.centers[i].x} cy={L.centers[i].y} r={L.rad[i] + 8} fill="transparent" />
                <text className="rm-label" textAnchor="middle" x={L.centers[i].x} y={y}>{t.map((s, k) => <tspan key={k} x={L.centers[i].x} dy={k ? 15 : 0}>{s}</tspan>)}</text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
