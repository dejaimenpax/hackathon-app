// Piezas de UI reutilizables (estilo iOS). Sin lógica de negocio ni llamadas a la API.
import { useEffect, useState, type ReactNode } from "react";

import type { Category } from "@shared/domain";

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
export function Logo({ size = 26, accent = "var(--brand)", stroke = "currentColor" }: { size?: number; accent?: string; stroke?: string }) {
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

export const MicIcon = ({ size }: { size: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>;
