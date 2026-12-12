import { useCallback, useEffect, useState, type ReactNode } from "react";
import "../luma.css";
import "./hosts.css";
import { CLOSE_MSG, getPlugin } from "../lib/plugin";
import { reminderWhen, stepText } from "../components/Talked";
import { findLine } from "../components/Find";
import { Incoming } from "../components/Incoming";
import { Avatar, Logo } from "../components/ui";
import { CODE, COVER, HOSTS, HOST_IDS, type Host } from "./hosts";
import { HostLogo } from "./HostLogo";
import { useMatches, type Matches } from "./useMatches";

type View = "onboarding" | "guest" | "host";
const PATH: Record<View, string> = { onboarding: "/onboarding", guest: "", host: "/organizador" };
const VIEWS: [View, string][] = [["onboarding", "Onboarding"], ["guest", "Asistente"], ["host", "Organizador"]];

/** Cabecera de la página: los logotipos cambian de plataforma y los enlaces, de vista. Toma los colores de cada web. */
export function Frame({ host, view, children }: { host: Host; view: View; children: ReactNode }) {
  const before = /\/antes$/.test(location.hash); // al cambiar de plataforma se sigue sin estar apuntado
  return (
    <div className={`lu lu-${view} h-${host.id}`} data-host={view === "onboarding" ? host.id : undefined}>
      <header className="top">
        <nav aria-label="Plataforma">
          {HOST_IDS.map((id) => <a key={id} href={`#/${id}${before ? "/antes" : PATH[view]}`} aria-label={HOSTS[id].name} aria-current={id === host.id || undefined}><HostLogo id={id} on={id === host.id} /></a>)}
        </nav>
        <nav aria-label="Vista">
          {VIEWS.map(([v, label]) => <a key={v} href={`#/${host.id}${PATH[v]}`} className={v === view ? "on" : ""} aria-current={v === view || undefined}>{label}</a>)}
          <a href="#/demo">Escenarios</a>
        </nav>
      </header>
      {children}
    </div>
  );
}

/** Lo común a las tres páginas de evento: coincidencias, permisos del organizador y panel de Coincide. */
export function useEmbed(host: Host) {
  const { m, load, setFinding } = useMatches();
  const [turn, setTurn] = useState(0); // recarga el panel aunque ya estuviera abierto en esa pantalla
  const [open, setOpen] = useState<string | null>(() => location.hash.match(/^#\/\w+\/ver\/(.+)/)?.[1].replace(/^sala$/, "") ?? null); // "" = lista, id = esa persona, "perfil" = tu perfil
  const close = useCallback(() => { history.replaceState(null, "", `#/${host.id}`); setOpen(null); load(); }, [load, host.id]);
  const plugin = getPlugin(host.id);
  // Si Coincide no responde, la página del evento sigue igual.
  const show = plugin.active && plugin.block && m.status !== "error";
  return {
    m,
    show,
    open: (id = "") => setOpen(id),
    panel: <>
      {show && m.status === "ready" && <Incoming code={CODE} meId={m.data.attendee.id} list={m.finding} onList={setFinding} onAccept={(id) => { setTurn((n) => n + 1); setOpen(`buscar/${id}`); }} />}
      {open !== null && <Panel onClose={close} label="Coincide" back="Volver al evento">
        <iframe key={turn} title="Coincide" src={`/?embed=${host.id}#/e/${CODE}${open ? `/${open}` : ""}`} />
      </Panel>}
    </>,
  };
}

export function Cover({ className = "" }: { className?: string }) {
  const [broken, setBroken] = useState(false);
  return broken
    ? <div className={`lu-cover lu-cover-fallback ${className}`}>Reinventing Networking</div>
    : <img className={`lu-cover ${className}`} src={COVER} alt="Portada del evento" onError={() => setBroken(true)} />;
}

/** El recordatorio de Coincide dentro del bloque de cada plataforma. */
export function HostReminder({ m, open }: { m: Matches; open: (id?: string) => void }) {
  const r = m.status === "ready" ? m.reminders : [];
  // Primero lo que pasa ahora en la sala; lo pendiente de otro día puede esperar.
  const f = m.status === "ready" ? [...m.finding].sort((a, b) => Number(a.sent) - Number(b.sent)).find((x) => x.status !== "expired") : undefined;
  const line = f && findLine(f);
  if (f && line) return (
    <button className="host-reminder" onClick={() => open(`buscar/${f.person.id}`)}>
      <Avatar src={f.person.photo} name={f.person.name} size={40} />
      <span style={{ flex: 1 }}><b>{line.title}</b><small>{line.sub}</small></span>
      <em>Ver</em>
    </button>
  );
  if (!r.length) return null;
  return (
    <button className="host-reminder" onClick={() => open("perfil")}>
      <span><b>{stepText(r[0], r[0].name)}</b><small>{reminderWhen(r[0])}{r.length > 1 ? `. Tienes ${r.length - 1} más` : ""}</small></span>
      <em>Ver</em>
    </button>
  );
}

export const By = () => <span className="lu-by"><Logo size={20} /> Coincide</span>;

export const About = () => (
  <section className="lu-about">
    <div className="lu-label">Acerca del evento</div>
    <h2>Un fin de semana para reinventar cómo nos conocemos</h2>
    <p>Hackathon de Claude Code en la oficina de Nova en Madrid. Cada equipo elige su enfoque y enseña un prototipo el domingo.</p>
    <h2>Agenda</h2>
    <ul>
      <li><b>Viernes 11.</b> Puertas a las 18:00, presentación del reto y formación de equipos.</li>
      <li><b>Sábado 12.</b> Día de trabajo con mentores.</li>
      <li><b>Domingo 13.</b> Demos a las 15:00 y cierre a las 17:00.</li>
    </ul>
  </section>
);

function Panel({ label, back, onClose, children }: { label: string; back: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const msg = (e: MessageEvent) => e.origin === location.origin && e.data === CLOSE_MSG && onClose();
    window.addEventListener("keydown", key);
    window.addEventListener("message", msg);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", key); window.removeEventListener("message", msg); };
  }, [onClose]);
  return (
    <div className="lu-backdrop" onClick={onClose}>
      <div className="lu-panel" role="dialog" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <div className="lu-panel-bar">
          <button onClick={onClose} autoFocus>{back}</button>
          <By />
        </div>
        {children}
      </div>
    </div>
  );
}
