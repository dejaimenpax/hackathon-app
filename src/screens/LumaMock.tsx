import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import "../luma.css";
import { api, local } from "../api";
import { matchFacts, rankAttendees } from "../lib/match";
import type { Attendee } from "../lib/types";
import { CLOSE_MSG, getPlugin, setPlugin, type PluginState } from "../lib/plugin";
import { Avatar, CatIcon, Logo, Switch } from "../components/ui";

// Maqueta de demo: recrea una página de evento de Luma para enseñar dónde iría Coincide.
export const CODE = "nova-claude";
const TITLE = "Claude Community × Nova Hackathon — Reinventing Networking";
const COVER = "https://images.lumacdn.com/cdn-cgi/image/format=auto,fit=cover,dpr=2,background=white,quality=75,width=400,height=400/uploads/om/d1e0c386-8918-42c6-8a78-e70ee73f9ddf.png";

function useRoom() {
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [error, setError] = useState(false);
  const [me, setMe] = useState<Attendee | null>(null);
  const load = useCallback(() => {
    api.event(CODE).then(({ attendees }) => {
      setError(false);
      setAttendees(attendees);
      const saved = local.getMe(CODE);
      setMe(attendees.find((a) => a.id === saved?.id) ?? (local.loggedOut(CODE) ? null : attendees.find((a) => a.demoMe) ?? null));
    }).catch(() => setError(true));
  }, []);
  useEffect(load, [load]);
  return { attendees, me, error, load };
}

function Cover() {
  const [broken, setBroken] = useState(false);
  return broken
    ? <div className="lu-cover lu-cover-fallback">Reinventing Networking</div>
    : <img className="lu-cover" src={COVER} alt="Portada del evento" onError={() => setBroken(true)} />;
}

export function Frame({ view, children }: { view: "onboarding" | "guest" | "host"; children: ReactNode }) {
  return (
    <div className={`lu lu-${view}`}>
      <header className="lu-nav"><span className="lu-logo">luma</span>
      <nav className="lu-demo" aria-label="Vista de la maqueta">
        <span>Maqueta</span>
        <a href="#/luma/onboarding" className={view === "onboarding" ? "on" : ""}>Onboarding</a>
        <a href="#/luma" className={view === "guest" ? "on" : ""}>Asistente</a>
        <a href="#/luma/organizador" className={view === "host" ? "on" : ""}>Organizador</a>
      </nav>
      </header>
      {children}
    </div>
  );
}

/* ---------- Asistente: página del evento ---------- */

export function LumaEvent() {
  const { attendees, me, error, load } = useRoom();
  const [open, setOpen] = useState<string | null>(null); // "" = lista, id = esa persona
  const plugin = getPlugin();
  const close = useCallback(() => { setOpen(null); load(); }, [load]);

  return (
    <Frame view="guest">
      <main className="lu-page">
        <div className="lu-cover-wrap"><Cover /></div>

        <div className="lu-main">
          <h1>{TITLE}</h1>
          <div className="lu-when">
            <div className="lu-cal"><i>DIC</i><b>11</b></div>
            <div><strong>viernes, 11 de diciembre</strong><span>18:00 - 13 dic, 18:00</span></div>
          </div>
          <div className="lu-when">
            <div className="lu-cal lu-pin">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.3" /></svg>
            </div>
            <div><strong>C/ de Aranjuez, 2</strong><span>Madrid, Comunidad de Madrid</span></div>
          </div>

          <section className="lu-card">
            <div className="lu-card-head">Tu inscripción</div>
            <div className="lu-card-body">
              <div className="lu-in">{me && <Avatar src={me.photo} name={me.name} size={36} />}<h3>Estás dentro</h3></div>
              <p>Tu plaza está confirmada. El evento termina el 13 de diciembre a las 18:00.</p>
            </div>
          </section>

          {plugin.active && plugin.block && <CoincideBlock attendees={attendees} me={me} error={error} onOpen={(id = "") => setOpen(id)} />}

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
        </div>

        <aside className="lu-side">
          <div className="lu-label">Presentado por</div>
          <div className="lu-person"><span className="lu-dot" />Claude Community Events</div>
          <div className="lu-label">Organizado por</div>
          <div className="lu-person"><Avatar name="Geoffrey Rolin" size={24} />Geoffrey Rolin Jacquemyns</div>
          <div className="lu-person"><Avatar name="Eduardo García" size={24} />Eduardo García Garzón</div>
        </aside>
      </main>
      {open !== null && <CoincidePanel person={open} onClose={close} />}
    </Frame>
  );
}

function CoincideBlock({ attendees, me, error, onOpen }: { attendees: Attendee[]; me: Attendee | null; error: boolean; onOpen: (id?: string) => void }) {
  const matched = useMemo(
    () => (me ? rankAttendees(me.facts, attendees.filter((a) => a.id !== me.id)).filter((r) => r.matches.length) : []),
    [attendees, me],
  );
  if (error) return null; // si Coincide no responde, la página del evento sigue igual
  if (!attendees.length) return <section className="lu-card lu-skeleton" aria-busy="true" />;

  return (
    <section className="lu-card">
      <div className="lu-card-head lu-between"><span>Con quién coincides</span><span className="lu-by"><Logo size={20} /> Coincide</span></div>
      <div className="lu-card-body">
        {matched.length ? (
          <>
            <h3>{matched.length === 1 ? "1 persona tiene" : `${matched.length} personas tienen`} algo en común contigo</h3>
            <div className="lu-matches">
              {matched.slice(0, 3).map(({ attendee: a, matches }) => (
                <button key={a.id} onClick={() => onOpen(a.id)}>
                  <Avatar src={a.photo} name={a.name} size={44} />
                  <span><b>{a.name}</b><small><CatIcon cat={matches[0].theirs.category} size={14} />{matches[0].text}</small></span>
                  {matches.length > 1 && <em>+{matches.length - 1}</em>}
                </button>
              ))}
            </div>
            <button className="lu-btn" onClick={() => onOpen()}>Ver a todos</button>
          </>
        ) : (
          <>
            <h3>Descubre con quién tienes algo en común</h3>
            <p>Cuenta dónde has vivido, a qué eventos has ido o qué te gusta. Te enseñamos quién coincide contigo.</p>
            {me ? <button className="lu-btn" onClick={() => onOpen()}>Ver quién viene</button> : <a className="lu-btn" href="#/luma/onboarding">Empezar</a>}
          </>
        )}
      </div>
    </section>
  );
}

function CoincidePanel({ person, onClose }: { person: string; onClose: () => void }) {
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
      <div className="lu-panel" role="dialog" aria-label="Coincide" onClick={(e) => e.stopPropagation()}>
        <div className="lu-panel-bar">
          <button onClick={onClose} autoFocus>Volver al evento</button>
          <span className="lu-by"><Logo size={20} /> Coincide</span>
        </div>
        <iframe title="Coincide" src={`/?embed=1#/e/${CODE}${person ? `/${person}` : ""}`} />
      </div>
    </div>
  );
}

/* ---------- Organizador: gestión del evento ---------- */

const SYNC = ["Leyendo la lista de invitados", "Escuchando nuevas inscripciones", "Publicando el bloque en tu evento"];

export function LumaHost() {
  const { attendees, error } = useRoom();
  const [plugin, set] = useState<PluginState>(getPlugin);
  const [step, setStep] = useState(-1);
  const [copied, setCopied] = useState(false);
  const update = (p: Partial<PluginState>) => { const n = { ...getPlugin(), ...p }; setPlugin(n); set(n); };
  const link = `${location.origin}/#/e/${CODE}`;

  useEffect(() => {
    if (step < 0) return;
    const t = setTimeout(() => {
      if (step < SYNC.length - 1) setStep(step + 1);
      else { setStep(-1); update({ active: true, block: true }); }
    }, 800);
    return () => clearTimeout(t);
  }, [step]);

  const room = useMemo(() => {
    let pairs = 0;
    const withMatch = new Set<string>();
    const topics = new Map<string, Set<string>>();
    attendees.forEach((a, i) => attendees.slice(i + 1).forEach((b) => {
      const ms = matchFacts(a.facts, b);
      if (!ms.length) return;
      pairs++; withMatch.add(a.id).add(b.id);
      ms.forEach((m) => {
        const k = m.theirs.label;
        if (!topics.has(k)) topics.set(k, new Set());
        topics.get(k)!.add(a.id).add(b.id);
      });
    }));
    const top = [...topics].map(([label, ids]) => ({ label, n: ids.size })).sort((x, y) => y.n - x.n).slice(0, 5);
    return { pairs, withMatch: withMatch.size, top };
  }, [attendees]);

  const copy = () => navigator.clipboard.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => {});

  return (
    <Frame view="host">
      <main className="lu-host">
        <h1>{TITLE}</h1>
        <div className="lu-tabs">
          {["Resumen", "Invitados", "Coincide", "Inscripción", "Mensajes", "Estadísticas"].map((t) => (
            <span key={t} className={t === "Coincide" ? "on" : ""} aria-current={t === "Coincide" ? "page" : undefined}>{t}</span>
          ))}
        </div>

        {!plugin.active ? (
          <section className="lu-card lu-install">
            <Logo size={64} />
            <h2>Que tus invitados sepan a quién saludar</h2>
            <p>Coincide enseña a cada asistente con quién comparte conciertos, ciudades o aficiones. Aparece dentro de la página de tu evento.</p>
            {step < 0
              ? <button className="lu-btn" onClick={() => setStep(0)}>Activar en este evento</button>
              : <ul className="lu-sync" aria-live="polite">{SYNC.map((s, i) => <li key={s} className={i < step ? "done" : i === step ? "now" : ""}>{s}</li>)}</ul>}
          </section>
        ) : (
          <>
            <section className="lu-section">
              <div className="lu-between"><h2>Tu sala</h2><a href="#/luma">Ver en la página del evento</a></div>
              {error ? <p>No se han podido cargar los datos. Recarga la página.</p> : (
                <>
                  <div className="lu-stats">
                    <div><b>{attendees.length}</b><span>asistentes en Coincide</span></div>
                    <div><b>{room.withMatch}</b><span>tienen algo en común con alguien</span></div>
                    <div><b>{room.pairs}</b><span>parejas con tema de conversación</span></div>
                  </div>
                  {room.top.length > 0 && (
                    <div className="lu-card lu-top">
                      <div className="lu-card-head">Lo que más une a tu sala</div>
                      {room.top.map((t) => (
                        <div key={t.label}><span>{t.label}</span><i><u style={{ width: `${(t.n / room.top[0].n) * 100}%` }} /></i><b>{t.n}</b></div>
                      ))}
                    </div>
                  )}
                  <p className="lu-note">Solo ves datos agregados. Cada asistente elige qué comparte y con quién coincide lo ve él, no tú.</p>
                </>
              )}
            </section>

            <section className="lu-section">
              <h2>Dónde aparece</h2>
              <div className="lu-card lu-settings">
                <Setting title="Bloque en la página del evento" sub="Lo ven los invitados con plaza confirmada." on={plugin.block} onChange={(block) => update({ block })} />
                <Setting title="Chat para encontrar gente" sub="El asistente escribe a quién busca y Coincide le propone personas." on={plugin.chat} onChange={(chat) => update({ chat })} />
                <Setting title="Enlace en el correo de confirmación" sub="Cada invitado rellena su perfil antes de llegar." on={plugin.email} onChange={(email) => update({ email })} />
              </div>
              {plugin.email && (
                <div className="lu-email">
                  <small>Vista previa del correo</small>
                  <b>Tu plaza está confirmada</b>
                  <p>Antes de venir, cuenta tres cosas tuyas y te diremos con quién coincides en la sala.</p>
                  <a className="lu-btn" href="#/luma/onboarding">Crear mi perfil</a>
                </div>
              )}
            </section>

            <section className="lu-section">
              <h2>Enlace directo</h2>
              <p>Pégalo en la descripción del evento o en un mensaje a tus invitados.</p>
              <div className="lu-link"><code>{link}</code><button onClick={copy}>{copied ? "Copiado" : "Copiar"}</button></div>
              <button className="lu-off" onClick={() => update({ active: false })}>Desactivar Coincide en este evento</button>
            </section>
          </>
        )}
      </main>
    </Frame>
  );
}

function Setting({ title, sub, on, onChange }: { title: string; sub: string; on: boolean; onChange: (v: boolean) => void }) {
  return <div><div><b>{title}</b><span>{sub}</span></div><Switch on={on} onChange={onChange} label={title} /></div>;
}
