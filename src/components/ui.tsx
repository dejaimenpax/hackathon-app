import { useEffect, useState, type ReactNode } from "react";

import type { Category } from "../lib/types";

export function Avatar({ src, name, size = 56 }: { src?: string; name: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  if (src && !broken)
    return <img className="avatar" src={src} alt={name} width={size} height={size} style={{ width: size, height: size }} onError={() => setBroken(true)} />;
  const initials = name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div className="avatar-fallback" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {initials || "?"}
    </div>
  );
}

/** Marca: dos círculos que se cruzan; la intersección es lo que tenéis en común. */
export function Logo({ size = 26, accent = "var(--accent)", stroke = "currentColor" }: { size?: number; accent?: string; stroke?: string }) {
  return (
    <svg width={size} height={size * 0.7} viewBox="0 0 40 28" fill="none" aria-hidden>
      <defs>
        <clipPath id="lc"><circle cx="14" cy="14" r="11" /></clipPath>
      </defs>
      <circle cx="26" cy="14" r="11" fill={accent} clipPath="url(#lc)" />
      <circle cx="14" cy="14" r="11" stroke={stroke} strokeWidth="1.6" />
      <circle cx="26" cy="14" r="11" stroke={stroke} strokeWidth="1.6" />
    </svg>
  );
}

export function Venn({ size = 220 }: { size?: number }) {
  return (
    <svg className="venn" width={size} height={size * 0.75} viewBox="0 0 160 120" fill="none" aria-hidden>
      <defs>
        <clipPath id="vc"><circle cx="62" cy="60" r="46" /></clipPath>
      </defs>
      <circle cx="98" cy="60" r="46" fill="var(--accent)" clipPath="url(#vc)" />
      <circle cx="62" cy="60" r="46" stroke="currentColor" strokeOpacity=".35" strokeWidth="1" />
      <circle cx="98" cy="60" r="46" stroke="currentColor" strokeOpacity=".35" strokeWidth="1" />
    </svg>
  );
}

const ICONS: Record<Category, ReactNode> = {
  evento: <><path d="M4 8.5V6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2.5a2 2 0 0 0 0 4V18a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5.5a2 2 0 0 0 0-4Z" /><path d="M14 5v14" strokeDasharray="2 2" /></>,
  origen: <><path d="M4 11 12 4l8 7" /><path d="M6 9.5V20h12V9.5" /><path d="M10 20v-5h4v5" /></>,
  vivido: <><circle cx="12" cy="12" r="8" /><path d="M4 12h16M12 4c2.5 2.5 2.5 13.5 0 16M12 4c-2.5 2.5-2.5 13.5 0 16" /></>,
  viaje: <><path d="M3 14l18-7-6 13-3-5-9-1Z" /><path d="M12 15l9-8" /></>,
  hobby: <><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" /></>,
  estudios: <><path d="M2 9l10-5 10 5-10 5-10-5Z" /><path d="M6 11v5c3 2.5 9 2.5 12 0v-5" /></>,
  otro: <><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="8" /></>,
};

export function CatIcon({ cat, size = 16 }: { cat: Category; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICONS[cat]}
    </svg>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? "on" : ""}`} onClick={() => onChange(!on)} />;
}

export function Nav({ left, title, right }: { left?: ReactNode; title?: ReactNode; right?: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 40);
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  return (
    <div className={`nav ${scrolled ? "scrolled" : ""}`}>
      <div style={{ minWidth: 70 }}>{left}</div>
      <div className="nav-title" style={{ opacity: scrolled ? 1 : 0, transition: "opacity .2s" }}>{title}</div>
      <div style={{ minWidth: 70, textAlign: "right" }}>{right}</div>
    </div>
  );
}

export function Sheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", esc); };
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        {children}
      </div>
    </div>
  );
}

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2200);
    return () => clearTimeout(t);
  }, [msg]);
  return [msg ? <div className="toast">{msg}</div> : null, setMsg] as const;
}

export const Chevron = ({ dir = "left" }: { dir?: "left" | "right" }) => (
  <svg width="12" height="20" viewBox="0 0 12 20" fill="none" style={{ transform: dir === "right" ? "rotate(180deg)" : undefined }}>
    <path d="M10 2L2 10l8 8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const GLYPHS = {
  work: <><rect x="3.5" y="7.5" width="17" height="12" rx="2" /><path d="M9 7.5V5.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2M3.5 12.5h17" /></>,
  pin: <><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.3" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  people: <><circle cx="9" cy="8.5" r="3" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><circle cx="17" cy="9.5" r="2.4" /><path d="M15.5 14.2A4.5 4.5 0 0 1 21 18.5" /></>,
  chat: <path d="M4.5 5.5h15v10h-8l-4 3.5v-3.5h-3z" />,
  msg: <><path d="M4 12a8 7 0 1 1 3.2 5.6L4 19l.9-3.4A6.6 6.6 0 0 1 4 12Z" /><path d="M8.5 11.5h7M8.5 14h4" /></>,
  send: <path d="M12 19V5M5 12l7-7 7 7" />,
  star: <path d="M12 4.5l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 9.8l5-.7Z" />,
  lock: <><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></>,
  ticket: <><path d="M4 8.5V6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2.5a2 2 0 0 0 0 4V18a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5.5a2 2 0 0 0 0-4Z" /></>,
  heart: <path d="M12 19.5s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10Z" />,
  arrow: <path d="M12 19V5M5 12l7-7 7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
} as const;
export type GlyphName = keyof typeof GLYPHS;

export function Glyph({ name, size = 16, stroke = 1.6 }: { name: GlyphName; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {GLYPHS[name]}
    </svg>
  );
}

/** Marca discreta de dónde sale un texto: de Claude o del texto de respaldo. */
export function Via({ via }: { via?: string }) {
  if (!via) return null;
  return <span className={`via ${via === "claude" ? "on" : ""}`}>{via === "claude" ? "Redactado con Claude" : "Texto de respaldo"}</span>;
}

/** Origen de un dato: del kit (real anonimizado) o generado para la demo. */
export function SourceTag({ source }: { source?: string }) {
  if (source === "dataset") return <span className="src">dataset del kit</span>;
  if (source === "sintetico") return <span className="src">sintético</span>;
  if (source === "claude") return <span className="src">extraído por Claude</span>;
  return null;
}

/** Ayudas para presentar (respuestas de ejemplo, códigos visibles). Se activan desde #/demo. */
export const demoHelpers = () => { try { return localStorage.getItem("coincide:helpers") === "1"; } catch { return false; } };
