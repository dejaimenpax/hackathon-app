import { useEffect, useMemo, useRef, useState } from "react";
import type { SalaMap } from "../api";

// "La sala, antes y ahora": el grafo se dibuja en canvas a partir de posiciones que calcula el servidor
// (layout de fuerzas por grupo con semilla fija). Aquí solo se colocan los grupos en una rejilla que se
// adapta al ancho, se dibuja y se anima el paso de Antes a Ahora (el único momento animado).

export type SalaView = "antes" | "ahora";

const C = {
  ink: "#111111", ink2: "#6B6B6B", ink3: "#A3A3A3", line2: "#DEDEDE", fill: "#F5F5F5", accent: "#D2552E",
};
const FONT = '"General Sans", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif';
const DURATION = 1100;

interface Placed { x: number; y: number }
interface Layout {
  w: number; h: number; scale: number; r: number;
  center: Placed;
  pos: Placed[];
  group: number[];
  discs: { x: number; y: number; r: number }[];
  labels: { x: number; y: number; text: string; dim: boolean; align: CanvasTextAlign }[];
}

/**
 * Los grupos con onboarding se reparten en un anillo (cada uno con su layout local del servidor) y los
 * enlaces entre grupos se curvan hacia el centro, donde no hay nadie: se leen sin pasar por encima de otros
 * grupos. Los inscritos sin onboarding van aparte (a la derecha, o debajo en pantallas estrechas).
 */
function computeLayout(data: SalaMap, w: number): Layout {
  const ring = data.groups.filter((g) => g.onboarded);
  const aside = data.groups.find((g) => !g.onboarded);
  const wide = w >= 640;
  const label = 24, gap = wide ? 34 : 26;
  const asideW = aside && wide ? Math.min(220, w * 0.24) : 0;
  const ringW = w - asideW;
  const ringH = wide ? Math.min(620, Math.max(480, ringW * 0.86)) : Math.max(380, ringW * 1.02);
  const center = { x: ringW / 2, y: ringH / 2 + 2 };
  const total = ring.reduce((sum, g) => sum + g.radius + 0.9, 0);
  const angles = (() => { let acc = 0; return ring.map((g) => { const a = -Math.PI / 2 + ((acc + (g.radius + 0.9) / 2) / total) * Math.PI * 2; acc += g.radius + 0.9; return a; }); })();
  // Escala: la mayor con la que ningún grupo pisa a otro (contando el hueco para su etiqueta).
  let scale = 26, rx = 0, ry = 0, ok = false;
  for (; scale > 7 && !ok; scale -= 0.5) {
    const maxR = Math.max(...ring.map((g) => g.radius + 0.35)) * scale;
    rx = ringW / 2 - maxR - 6;
    ry = ringH / 2 - maxR - label;
    if (rx <= 0 || ry <= 0) continue;
    const cs = angles.map((a) => ({ x: rx * Math.cos(a), y: ry * Math.sin(a) }));
    ok = ring.every((g, i) => ring.every((h, j) => j <= i || Math.hypot(cs[i].x - cs[j].x, cs[i].y - cs[j].y) >= (g.radius + h.radius + 0.7) * scale + gap));
    if (ok) break;
  }
  const centers = new Map<string, Placed & { a: number }>();
  ring.forEach((g, i) => centers.set(g.key, { x: center.x + rx * Math.cos(angles[i]), y: center.y + ry * Math.sin(angles[i]), a: angles[i] }));
  let h = ringH;
  if (aside) {
    const R = (aside.radius + 0.35) * scale;
    if (wide) centers.set(aside.key, { x: ringW + asideW / 2, y: ringH / 2 + 10, a: 0 });
    else { centers.set(aside.key, { x: w / 2, y: ringH + 2 * label + R + 22, a: 0 }); h = ringH + 2 * label + 2 * R + 32; }
  }
  const pos = data.nodes.map((n) => {
    const c = centers.get(n.g)!;
    return { x: c.x + n.x * scale, y: c.y + n.y * scale };
  });
  // Etiqueta por fuera del anillo: encima de los grupos de arriba y debajo de los de abajo.
  const discs = data.groups.map((g) => { const c = centers.get(g.key)!; return { x: c.x, y: c.y, r: (g.radius + 0.35) * scale + 6 }; });
  const labels = data.groups.map((g, k) => {
    const c = discs[k];
    const below = g.onboarded && Math.sin(centers.get(g.key)!.a) > 0.15;
    return { x: c.x, y: below ? c.y + c.r + 15 : c.y - c.r - 7, text: `${g.label} · ${g.n}`, dim: !g.onboarded, align: "center" as CanvasTextAlign };
  });
  const gi = new Map(data.groups.map((g, k) => [g.key, k]));
  return { w, h: Math.ceil(h), scale, r: Math.max(3.5, Math.min(5.5, scale * 0.22)), center, pos, discs, group: data.nodes.map((n) => gi.get(n.g)!), labels };
}

/** Curva entre dos nodos: dentro del grupo, una curva suave; entre grupos, se dobla hacia el centro del anillo. */
function control(L: Layout, i: number, j: number) {
  const a = L.pos[i], b = L.pos[j];
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  if (L.group[i] === L.group[j]) { const dx = b.x - a.x, dy = b.y - a.y; return { x: mx - dy * 0.18, y: my + dx * 0.18 }; }
  return { x: mx + (L.center.x - mx) * 0.55, y: my + (L.center.y - my) * 0.55 };
}
function curve(ctx: CanvasRenderingContext2D, L: Layout, i: number, j: number, p = 1) {
  const a = L.pos[i], b = L.pos[j], c = control(L, i, j);
  ctx.moveTo(a.x, a.y);
  if (p >= 1) { ctx.quadraticCurveTo(c.x, c.y, b.x, b.y); return; }
  // Trozo de la curva hasta p (De Casteljau): el enlace "crece" de una persona a la otra.
  const q0 = { x: a.x + (c.x - a.x) * p, y: a.y + (c.y - a.y) * p };
  const q1 = { x: c.x + (b.x - c.x) * p, y: c.y + (b.y - c.y) * p };
  const end = { x: q0.x + (q1.x - q0.x) * p, y: q0.y + (q1.y - q0.y) * p };
  ctx.quadraticCurveTo(q0.x, q0.y, end.x, end.y);
}
const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const clamp = (x: number) => Math.max(0, Math.min(1, x));

function draw(ctx: CanvasRenderingContext2D, data: SalaMap, L: Layout, t: number, hover: number | null) {
  ctx.clearRect(0, 0, L.w, L.h);
  const hl = hover !== null ? hover : -1;
  const touches = (a: number, b: number) => a === hl || b === hl;

  // Grupos: un círculo de fondo muy suave y la etiqueta en texto pequeño (sin salirse del lienzo).
  ctx.fillStyle = C.fill;
  L.discs.forEach((d, k) => { if (!data.groups[k].onboarded) return; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill(); });
  ctx.font = `500 ${L.w < 640 ? 11 : 12}px ${FONT}`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";
  for (const l of L.labels) {
    const half = ctx.measureText(l.text).width / 2;
    ctx.fillStyle = l.dim ? C.ink3 : C.ink2;
    ctx.fillText(l.text, Math.min(Math.max(l.x, half + 2), L.w - half - 2), l.y);
  }

  // Antes: relaciones previas, en gris fino. En Ahora se aclaran para dejar ver los encuentros.
  ctx.lineWidth = 1;
  for (const [a, b] of data.before) {
    const on = touches(a, b);
    ctx.strokeStyle = on ? C.ink2 : `rgba(17,17,17,${0.2 - 0.1 * t})`;
    ctx.beginPath(); curve(ctx, L, a, b); ctx.stroke();
  }

  // Ahora: encuentros confirmados, en terracota. Crecen uno tras otro durante la transición.
  if (t > 0) {
    const n = data.now.length;
    data.now.forEach((l, k) => {
      const delay = n > 1 ? (k / (n - 1)) * 0.45 : 0;
      const p = ease(clamp((t - delay) / 0.55));
      if (p <= 0) return;
      const on = touches(l.a, l.b);
      ctx.strokeStyle = C.accent;
      ctx.globalAlpha = hl >= 0 && !on ? 0.35 : l.simulated ? 0.8 : 1;
      ctx.lineWidth = l.simulated ? 1.5 : 2.75;
      ctx.beginPath(); curve(ctx, L, l.a, l.b, p); ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }

  // Nodos: Antes, todos iguales; Ahora, con encuentro (tinta), sin encuentro (círculo vacío) y puentes (anillo).
  const r = L.r;
  data.nodes.forEach((nd, i) => {
    const p = L.pos[i];
    if (!nd.onboarded) {
      ctx.fillStyle = C.line2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r - 1, 0, Math.PI * 2); ctx.fill();
      return;
    }
    // Antes
    if (t < 1) {
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = C.ink2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    }
    // Ahora
    if (t > 0) {
      ctx.globalAlpha = t;
      if (nd.island) {
        ctx.fillStyle = "#fff"; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, r - 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillStyle = C.ink;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        if (nd.bridge) {
          ctx.strokeStyle = C.accent; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(p.x, p.y, r + 3, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
  });

  if (hl >= 0) {
    const p = L.pos[hl];
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(p.x, p.y, r + 6, 0, Math.PI * 2); ctx.stroke();
  }
}

export function SalaCanvas({ data, view, label }: { data: SalaMap; view: SalaView; label: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const tRef = useRef(view === "ahora" ? 1 : 0);
  const [, force] = useState(0);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { document.fonts?.ready.then(() => setFontsReady(true)).catch(() => setFontsReady(true)); }, []);

  const L = useMemo(() => (width > 0 ? computeLayout(data, width) : null), [data, width]);

  // Antes <-> Ahora: transición suave salvo con movimiento reducido.
  useEffect(() => {
    const target = view === "ahora" ? 1 : 0;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || tRef.current === target) { tRef.current = target; force((x) => x + 1); return; }
    const from = tRef.current, start = performance.now();
    const dur = DURATION * Math.abs(target - from) * (target ? 1 : 0.5);
    let raf = 0;
    const step = (now: number) => {
      const k = clamp((now - start) / dur);
      tRef.current = from + (target - from) * k;
      force((x) => x + 1);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [view]);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !L) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== L.w * dpr || cv.height !== L.h * dpr) { cv.width = L.w * dpr; cv.height = L.h * dpr; }
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, data, L, tRef.current, hover);
  });

  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!L) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    let best = -1, bd = (e.pointerType === "touch" ? 22 : 12) ** 2;
    L.pos.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = i; } });
    setHover(best >= 0 ? best : null);
  };

  const nd = hover !== null ? data.nodes[hover] : null;
  const pos = hover !== null && L ? L.pos[hover] : null;
  const known = hover !== null ? data.before.filter(([a, b]) => a === hover || b === hover).length : 0;
  const t = tRef.current;
  const group = nd ? data.groups.find((g) => g.key === nd.g)?.label : "";

  return (
    <div ref={wrap} className="sala-canvas" style={{ height: L?.h ?? 360 }} data-fonts={fontsReady ? "1" : "0"}>
      <canvas ref={canvas} role="img" aria-label={label} style={{ width: L?.w ?? "100%", height: L?.h ?? 360 }}
        onPointerMove={(e) => e.pointerType === "mouse" && pick(e)}
        onPointerDown={pick}
        onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)} />
      {nd && pos && L && (
        <div className="sala-tip" role="status"
          style={{ left: Math.min(Math.max(pos.x, 90), L.w - 90), top: pos.y, transform: pos.y < 90 ? "translate(-50%, 16px)" : "translate(-50%, calc(-100% - 14px))" }}>
          <b>{nd.onboarded ? nd.name ?? "Invitado sin nombre" : "Inscrito en Luma"}</b>
          <span>{nd.onboarded ? group : "Aún no ha hecho el onboarding"}</span>
          {nd.onboarded && (t >= 0.5
            ? <span>{nd.meetings === 0 ? "Ningún encuentro todavía" : nd.meetings === 1 ? "1 encuentro" : `${nd.meetings} encuentros`}{nd.bridge ? " · hace de puente" : ""}</span>
            : <span>{known === 0 ? "No conocía a nadie de la sala" : known === 1 ? "Conocía a 1 persona de la sala" : `Conocía a ${known} personas de la sala`}</span>)}
          {nd.onboarded && !nd.name && <small>No ha elegido aparecer con su nombre</small>}
        </div>
      )}
    </div>
  );
}
