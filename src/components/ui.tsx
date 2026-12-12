import { Bot, ScrollText, Sparkles } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

const HUES = [35, 150, 210, 280, 95, 0, 250, 180];
function hueDe(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length];
}

export function iniciales(nombre: string) {
  return nombre
    .replace(/\./g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function Avatar({ id, nombre, size = 32, tipo }: { id: string; nombre: string; size?: number; tipo?: "humano" | "agente" | "npc" | "sistema" }) {
  const h = tipo === "npc" ? 60 : tipo === "humano" ? 38 : hueDe(id);
  const fondo = tipo === "humano" ? "var(--color-accent)" : `oklch(0.9 0.045 ${h})`;
  const tinta = tipo === "humano" ? "white" : `oklch(0.36 0.08 ${h})`;
  return (
    <span
      aria-hidden
      className="inline-grid shrink-0 place-items-center rounded-[28%] font-semibold select-none"
      style={{ width: size, height: size, background: fondo, color: tinta, fontSize: size * 0.38 }}
    >
      {tipo === "sistema" ? <ScrollText size={size * 0.5} /> : iniciales(nombre)}
    </span>
  );
}

/** Indicador discreto de quién ha generado un contenido. */
export function Fuente({ fuente, className = "" }: { fuente: string; className?: string }) {
  if (fuente === "humano" || fuente === "guion") return null;
  const claude = fuente === "claude";
  return (
    <span
      title={claude ? "Generado por Claude" : "Respaldo guionizado (sin llamada a Claude)"}
      className={`inline-flex items-center gap-1 text-[11px] font-medium tracking-wide ${claude ? "text-ink-3" : "text-warn"} ${className}`}
    >
      {claude ? <Sparkles size={11} aria-hidden /> : <Bot size={11} aria-hidden />}
      {claude ? "Claude" : "respaldo"}
    </span>
  );
}

export function Pill({ children, tono = "neutro", className = "" }: { children: ReactNode; tono?: "neutro" | "accent" | "ok" | "warn" | "bad" | "side"; className?: string }) {
  const t = {
    neutro: "bg-sunk text-ink-2",
    accent: "bg-accent-soft text-accent-2",
    ok: "bg-ok-soft text-ok",
    warn: "bg-warn-soft text-[oklch(0.45_0.1_70)]",
    bad: "bg-bad-soft text-bad",
    side: "bg-side-2 text-side-ink",
  }[tono];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${t} ${className}`}>{children}</span>;
}

export function Boton({
  children,
  variante = "secundario",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: "primario" | "secundario" | "fantasma" }) {
  const v = {
    primario: "bg-accent text-white hover:bg-accent-2 shadow-[0_1px_2px_oklch(0.3_0.05_40/0.3)]",
    secundario: "bg-panel text-ink border border-line hover:border-line-2 hover:bg-sunk",
    fantasma: "text-ink-2 hover:text-ink hover:bg-sunk",
  }[variante];
  return (
    <button
      type="button"
      className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 ${v} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Cargando({ texto }: { texto: string }) {
  return (
    <div className="flex items-center gap-3 text-sm text-ink-2" role="status">
      <span className="punto-escribe inline-flex gap-1 text-accent">
        <span />
        <span />
        <span />
      </span>
      {texto}
    </div>
  );
}
