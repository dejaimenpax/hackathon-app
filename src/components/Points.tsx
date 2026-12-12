import { useEffect, useRef, useState } from "react";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Cuenta de `from` a `to` frenando al final. Con temporizador, para que acabe aunque la pestaña esté en segundo plano. */
export function useCount(from: number, to: number, ms = 900, delay = 0) {
  const [n, setN] = useState(from);
  useEffect(() => {
    if (from === to || still()) { setN(to); return; }
    setN(from);
    const t0 = Date.now() + delay;
    const t = setInterval(() => {
      const k = Math.min(1, Math.max(0, (Date.now() - t0) / ms));
      setN(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
      if (k === 1) clearInterval(t);
    }, 16);
    return () => clearInterval(t);
  }, [from, to, ms, delay]);
  return n;
}

// Último valor enseñado: si al volver a una pantalla tienes más puntos, se ven subir una sola vez.
const seen = new Map<string, number>();
export const markPoints = (key: string, n: number) => { seen.set(key, n); };

/** Marcador de puntos. Al subir, cuenta y suelta un "+5". Con `hold` espera, por ejemplo con una ficha encima. */
export function Points({ id, value, hold }: { id: string; value: number; hold?: boolean }) {
  const [run, setRun] = useState({ from: value, to: value, k: 0 });
  const shown = useRef(false);
  useEffect(() => {
    if (hold && shown.current) return;
    const from = seen.get(id) ?? value;
    seen.set(id, value);
    shown.current = true;
    // Al bajar (por ejemplo, al desmarcar un paso) se cambia sin celebrarlo.
    setRun((r) => (value > from ? { from, to: value, k: r.k + 1 } : r.to === value ? r : { from: value, to: value, k: r.k }));
  }, [id, value, hold]);
  const n = useCount(run.from, run.to, 800, 150);
  const gain = run.to - run.from;
  return (
    <span className="points">
      <span key={run.k} className={gain > 0 ? "points-n up" : "points-n"}>{n}</span>
      {gain > 0 && <i key={`g${run.k}`} aria-hidden>+{gain}</i>}
    </span>
  );
}
