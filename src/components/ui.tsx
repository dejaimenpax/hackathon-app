import {
  BriefcaseBusiness,
  Building2,
  Cpu,
  GraduationCap,
  Handshake,
  History,
  Landmark,
  Link2,
  LoaderCircle,
  MapPin,
  MessagesSquare,
  RotateCcw,
  Sparkles,
  Target,
  TriangleAlert,
  UserPlus,
  UserSearch,
  Users,
  Waypoints,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { api } from "../lib/api";
import type { Reason, ReasonKind, Via } from "../lib/types";
import { navigate, withFlags } from "../lib/router";

const TONES = [
  "bg-[oklch(0.9_0.04_228)] text-[oklch(0.3_0.06_240)]",
  "bg-[oklch(0.91_0.04_40)] text-[oklch(0.38_0.09_35)]",
  "bg-[oklch(0.91_0.04_155)] text-[oklch(0.33_0.06_160)]",
  "bg-[oklch(0.92_0.04_85)] text-[oklch(0.38_0.07_70)]",
  "bg-[oklch(0.9_0.035_300)] text-[oklch(0.35_0.06_300)]",
  "bg-[oklch(0.9_0.03_195)] text-[oklch(0.33_0.05_200)]",
];

export function initials(name: string) {
  const [a, b] = name.replace(/\./g, "").split(" ");
  return ((a?.[0] ?? "") + (b?.[0] ?? "")).toUpperCase();
}

export function Avatar({ id, name, size = 40, className = "" }: { id: string; name: string; size?: number; className?: string }) {
  const n = [...id].reduce((s, c) => s + c.charCodeAt(0), 0);
  return (
    <span
      aria-hidden
      className={`inline-grid shrink-0 place-items-center rounded-full font-semibold ${TONES[n % TONES.length]} ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials(name)}
    </span>
  );
}

export const REASON_ICON: Record<ReasonKind, LucideIcon> = {
  empresa_objetivo: Building2,
  puente_empresa: Waypoints,
  contrata: BriefcaseBusiness,
  selecciona: UserSearch,
  mentoria: GraduationCap,
  entrevistas: MessagesSquare,
  afinidad: Target,
  clientes: Handshake,
  socios: Users,
  inversion: Landmark,
  talento: UserPlus,
  ciudad: MapPin,
  camino_calido: Link2,
  reconectar: History,
  coincidieron: Building2,
};

const BRIDGE_LABEL: Partial<Record<ReasonKind, string>> = {
  contrata: "Contrata",
  selecciona: "Selección",
  mentoria: "Mentoría",
  entrevistas: "Entrevistas",
  afinidad: "Lo que buscas",
  clientes: "Clientes",
  socios: "Socios",
  inversion: "Inversión",
  talento: "Talento",
  ciudad: "Tu ciudad",
  reconectar: "Reencuentro",
};

/** Firma visual: tú y la otra persona unidos por lo que os conecta (una empresa, un conocido, un objetivo). */
export function Bridge({ me, other, reason }: { me: { id: string; nombre: string }; other: { id: string; nombre: string }; reason?: Reason }) {
  if (!reason) return null;
  const Icon = REASON_ICON[reason.kind];
  const label = reason.puente ?? BRIDGE_LABEL[reason.kind] ?? "";
  const strong = reason.puntos >= 20;
  return (
    <div className="flex items-center gap-0" aria-label={`Os conecta: ${label}`}>
      <Avatar id={me.id} name={me.nombre} size={28} className="ring-2 ring-paper" />
      <span className={`h-[2px] min-w-4 flex-1 ${strong ? "bg-hull" : "bg-ice-2"}`} />
      <span
        className={`inline-flex max-w-[60%] items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] font-medium ${
          strong ? "border-hull/30 bg-hull-soft text-hull-ink" : "border-line bg-ice text-ink-2"
        }`}
      >
        <Icon className="size-3.5 shrink-0" strokeWidth={2.2} />
        <span className="truncate">{label}</span>
      </span>
      <span className={`h-[2px] min-w-4 flex-1 ${strong ? "bg-hull" : "bg-ice-2"}`} />
      <Avatar id={other.id} name={other.nombre} size={28} className="ring-2 ring-paper" />
    </div>
  );
}

export function ReasonList({ reasons, max = 4, points = true }: { reasons: Reason[]; max?: number; points?: boolean }) {
  return (
    <ul className="space-y-1.5">
      {reasons.slice(0, max).map((r, i) => {
        const Icon = REASON_ICON[r.kind];
        return (
          <li key={i} className="flex items-start gap-2 text-[13.5px] leading-snug text-ink-2">
            <Icon className="mt-[2px] size-[15px] shrink-0 text-ink-3" strokeWidth={2} />
            <span className="flex-1">{r.texto}</span>
            {points && <span className="num shrink-0 pt-px text-[12px] font-semibold text-ink-3">+{r.puntos}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function ViaNote({ via, className = "" }: { via: Via; className?: string }) {
  return via === "claude" ? (
    <span className={`inline-flex items-center gap-1 text-[12px] text-ink-3 ${className}`} title="Texto redactado por Claude a partir de los datos">
      <Sparkles className="size-3.5" /> Redactado con Claude
    </span>
  ) : (
    <span className={`inline-flex items-center gap-1 text-[12px] text-ink-3 ${className}`} title="Sin Claude: reglas y plantillas deterministas">
      <Cpu className="size-3.5" /> Texto de respaldo, sin Claude
    </span>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 px-5 py-10 text-[14px] text-ink-2" role="status">
      <LoaderCircle className="size-4 animate-spin text-hull" />
      {label}
    </div>
  );
}

export function ErrorBox({ error, retry }: { error: string; retry?: () => void }) {
  return (
    <div className="m-5 flex items-start gap-3 rounded-2xl border border-hull/30 bg-hull-soft p-4 text-[14px] text-hull-ink" role="alert">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      <div>
        <p>{error}</p>
        {retry && (
          <button onClick={retry} className="mt-2 font-semibold underline">
            Reintentar
          </button>
        )}
      </div>
    </div>
  );
}

/** Enlace interno que conserva ?respaldo=1. */
export function Link({ to, children, className = "", ...rest }: { to: string; children: ReactNode; className?: string } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  return (
    <a
      href={withFlags(to)}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        navigate(to);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

export function Section({ title, aside, children, className = "" }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function ResetButton() {
  const [done, setDone] = useState(false);
  return (
    <button
      className="inline-flex items-center gap-1.5 text-[13px] text-ink-3 hover:text-ink"
      onClick={async () => {
        await api.reset();
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
    >
      <RotateCcw className="size-3.5" /> {done ? "Demo reiniciada" : "Reiniciar demo"}
    </button>
  );
}
