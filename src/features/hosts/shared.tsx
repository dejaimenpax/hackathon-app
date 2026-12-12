import { useCallback, useEffect, useState, type ReactNode } from "react";
import "./luma.css";
import "./hosts.css";
import { CLOSE_MSG, getPlugin } from "@/integrations/plugin";
import { Logo } from "@/ui/components";
import { CODE, COVER, HOSTS, HOST_IDS, type Host } from "./hosts";
import { useMatches, type Matches } from "./useMatches";

type View = "onboarding" | "guest" | "host";
const PATH: Record<View, string> = { onboarding: "/onboarding", guest: "", host: "/organizador" };
const VIEWS: [View, string][] = [["onboarding", "Onboarding"], ["guest", "Asistente"], ["host", "Organizador"]];

/** Barra de la maqueta: cambia de plataforma y de vista. No forma parte de ninguna de las dos páginas. */
export function Frame({ host, view, children, api }: { host: Host; view: View; children: ReactNode; api?: Matches }) {
  const [showApi, setShowApi] = useState(false);
  return (
    <div className={`lu lu-${view} h-${host.id}`} data-host={view === "onboarding" ? host.id : undefined}>
      <div className="demo-bar">
        <nav aria-label="Plataforma">
          {HOST_IDS.map((id) => <a key={id} href={`#/${id}${PATH[view]}`} className={id === host.id ? "on" : ""} aria-current={id === host.id || undefined}>{HOSTS[id].name}</a>)}
        </nav>
        <nav aria-label="Vista">
          {VIEWS.map(([v, label]) => <a key={v} href={`#/${host.id}${PATH[v]}`} className={v === view ? "on" : ""} aria-current={v === view || undefined}>{label}</a>)}
          {api?.status === "ready" && <button onClick={() => setShowApi(true)}>API</button>}
        </nav>
      </div>
      {children}
      {showApi && api?.status === "ready" && (
        <Panel onClose={() => setShowApi(false)} label="Respuesta de la API" back="Cerrar">
          <div className="api-view">
            <h2>Una API, tres páginas</h2>
            <p>Esta es la respuesta que recibe {host.name}. Cada plataforma la pinta con su propio diseño.</p>
            <code className="api-req">GET /api/events/{CODE}/matches/{api.data.attendee.id}</code>
            <pre>{JSON.stringify({ ...api.data, people: api.data.people.slice(0, 2) }, null, 2)}</pre>
            <p>Se muestran 2 de las {api.data.total} personas.</p>
          </div>
        </Panel>
      )}
    </div>
  );
}

/** Lo común a las tres páginas de evento: coincidencias, permisos del organizador y panel de Coincide. */
export function useEmbed(host: Host) {
  const { m, load } = useMatches();
  const [open, setOpen] = useState<string | null>(null); // "" = lista, id = esa persona
  const close = useCallback(() => { setOpen(null); load(); }, [load]);
  const plugin = getPlugin(host.id);
  return {
    m,
    // Si Coincide no responde, la página del evento sigue igual.
    show: plugin.active && plugin.block && m.status !== "error",
    open: (id = "") => setOpen(id),
    panel: open === null ? null : (
      <Panel onClose={close} label="Coincide" back="Volver al evento">
        <iframe title="Coincide" src={`/?embed=${host.id}#/e/${CODE}${open ? `/${open}` : ""}`} />
      </Panel>
    ),
  };
}

export function Cover({ className = "" }: { className?: string }) {
  const [broken, setBroken] = useState(false);
  return broken
    ? <div className={`lu-cover lu-cover-fallback ${className}`}>Reinventing Networking</div>
    : <img className={`lu-cover ${className}`} src={COVER} alt="Portada del evento" onError={() => setBroken(true)} />;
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
