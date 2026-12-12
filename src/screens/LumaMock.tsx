import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import "../luma.css";
import { api, local, type Stats } from "../api";
import { matchFacts } from "../lib/match";
import { isRecommended, RECO, type Attendee, type MatchView } from "../lib/types";
import { CLOSE_MSG, getPlugin, setPlugin, type PluginState } from "../lib/plugin";
import { Avatar, CatIcon, Glyph, Logo, Switch } from "../components/ui";

// Maqueta de demo: recrea una página de evento de Luma para enseñar dónde iría Coincide.
const CODE = "nova-claude";
const TITLE = "Claude Community × Nova Hackathon — Reinventing Networking";
const COVER = "https://images.lumacdn.com/cdn-cgi/image/format=auto,fit=cover,dpr=2,background=white,quality=75,width=400,height=400/uploads/om/d1e0c386-8918-42c6-8a78-e70ee73f9ddf.png";

function useRoom() {
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [error, setError] = useState(false);
  const [me, setMe] = useState<Attendee | null>(null);
  const [matches, setMatches] = useState<MatchView[]>([]);
  const load = useCallback(() => {
    const saved = local.getMe(CODE);
    api.event(CODE, saved?.id).then(({ attendees }) => {
      setError(false);
      setAttendees(attendees);
      const found = saved ? attendees.find((a) => a.id === saved.id) ?? null : null;
      setMe(found);
      if (found) api.matches(CODE, found.id).then((r) => setMatches(r.matches)).catch(() => setMatches([]));
      else setMatches([]);
    }).catch(() => setError(true));
  }, []);
  useEffect(load, [load]);
  return { attendees, me, matches, error, load };
}

function Cover() {
  const [broken, setBroken] = useState(false);
  return broken
    ? <div className="lu-cover lu-cover-fallback">Reinventing Networking</div>
    : <img className="lu-cover" src={COVER} alt="Portada del evento" onError={() => setBroken(true)} />;
}

function Frame({ view, children }: { view: "guest" | "host"; children: ReactNode }) {
  return (
    <div className={`lu lu-${view}`}>
      <header className="lu-nav"><span className="lu-logo">luma</span>
      <nav className="lu-demo" aria-label="Vista de la maqueta">
        <span>Maqueta</span>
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
  const { attendees, me, matches, error, load } = useRoom();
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

          {plugin.active && plugin.block && <CoincideBlock attendees={attendees} me={me} matches={matches} error={error} onOpen={(id = "") => setOpen(id)} />}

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

function CoincideBlock({ attendees, me, matches, error, onOpen }: { attendees: Attendee[]; me: Attendee | null; matches: MatchView[]; error: boolean; onOpen: (id?: string) => void }) {
  const byId = useMemo(() => new Map(attendees.map((a) => [a.id, a])), [attendees]);
  const top = matches.filter(isRecommended).slice(0, RECO.max);
  if (error) return null; // si Coincide no responde, la página del evento sigue igual
  if (!attendees.length) return <section className="lu-card lu-skeleton" aria-busy="true" />;

  return (
    <section className="lu-card">
      <div className="lu-card-head lu-between"><span>A quién saludar</span><span className="lu-by"><Logo size={20} /> Coincide</span></div>
      <div className="lu-card-body">
        {me && top.length ? (
          <>
            <h3>{top.length === 1 ? "1 persona de la sala te puede venir bien" : `${top.length} personas de la sala te pueden venir bien`}</h3>
            <div className="lu-matches">
              {top.slice(0, 3).map((m) => {
                const a = byId.get(m.id);
                if (!a) return null;
                const s = m.shared.find((x) => x.strong) ?? m.shared[0];
                return (
                  <button key={a.id} onClick={() => onOpen(a.id)}>
                    <Avatar src={a.photo} name={a.name} size={44} />
                    <span><b>{a.name}</b>
                      {m.reasons[0] && <small><Glyph name="work" size={14} />{m.reasons[0].corto}</small>}
                      {s && <small><CatIcon cat={s.category} size={14} />{s.text}</small>}
                    </span>
                  </button>
                );
              })}
            </div>
            <button className="lu-btn" onClick={() => onOpen()}>Ver toda la sala</button>
          </>
        ) : (
          <>
            <h3>Descubre a quién deberías conocer</h3>
            <p>{attendees.length} invitados ya están en Coincide. Cuéntale qué buscas, por escrito o de viva voz, y te dice a quién saludar y por qué. Tú eliges qué compartes.</p>
            <button className="lu-btn" onClick={() => onOpen()}>{me ? "Ver la sala" : "Abrir Coincide"}</button>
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
          <span className="lu-pair"><span className="lu-logo-sm">luma</span><i aria-hidden /><span className="lu-by"><Logo size={18} /> Coincide</span></span>
        </div>
        <iframe title="Coincide" allow="microphone" src={`/?embed=1#/e/${CODE}${person ? `/${person}` : ""}`} />
      </div>
    </div>
  );
}

/* ---------- Organizador: gestión del evento ---------- */

const SYNC = ["Leyendo la lista de invitados", "Escuchando nuevas inscripciones", "Publicando el bloque en tu evento"];

export function LumaHost() {
  const { attendees, error } = useRoom();
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    const f = () => api.stats(CODE).then(setStats).catch(() => {});
    f();
    const t = setInterval(f, 10000); // los encuentros se confirman en directo
    return () => clearInterval(t);
  }, []);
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
            <p>Coincide le dice a cada invitado a quién le viene bien conocer en la sala, por lo que busca y por lo que tiene en común. Aparece dentro de la página de tu evento.</p>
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
                  {stats && <Funnel s={stats} />}
                  {stats && stats.chatShared > 0 && (
                    <div className="lu-two">
                      <Bars title="Qué buscan" sub={`De ${stats.chatShared} invitados que han contado qué buscan`} rows={stats.seeking} total={stats.chatShared} />
                      <Bars title="Qué ofrecen" sub={`De los mismos ${stats.chatShared}`} rows={stats.offering} total={stats.chatShared} />
                    </div>
                  )}
                  {room.top.length > 0 && (
                    <div className="lu-card lu-top">
                      <div className="lu-card-head">Lo que más une a tu sala</div>
                      {room.top.map((t) => (
                        <div key={t.label}><span>{t.label}</span><i><u style={{ width: `${(t.n / room.top[0].n) * 100}%` }} /></i><b>{t.n}</b></div>
                      ))}
                    </div>
                  )}
                  <p className="lu-note">Solo ves datos agregados, calculados sobre lo que cada invitado ha decidido compartir.{stats ? ` Comparten su LinkedIn ${stats.consent.linkedin} de ${stats.onboarded}; sus respuestas, ${stats.consent.chat}; cosas personales, ${stats.consent.personal}.` : ""} A quién le recomendamos a cada uno lo ve él, no tú, y de los mensajes solo ves cuántas conversaciones hay.</p>
                </>
              )}
            </section>

            {stats && !error && <AfterEvent s={stats} />}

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
                  <a className="lu-btn" href={`#/e/${CODE}`}>Crear mi perfil</a>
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

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** Del inscrito al encuentro: cada paso con su denominador. */
function Funnel({ s }: { s: Stats }) {
  const rows = [
    { label: "Inscritos en Luma", value: `${s.registered}`, w: 100 },
    { label: "Han hecho el onboarding de Coincide", value: `${s.onboarded} de ${s.registered}`, w: pct(s.onboarded, s.registered) },
    { label: "Recomendaciones propuestas", value: `${s.proposed} parejas`, sub: `${s.proposedBoth} con un motivo para hablar y algo en común`, w: -1 },
    { label: "Conversaciones iniciadas en Coincide", value: `${s.conversations}`, sub: `${s.peopleWriting} de ${s.onboarded} invitados han escrito a alguien. No ves los mensajes`, w: pct(s.peopleWriting, s.onboarded) },
    { label: "Encuentros confirmados con código", value: `${s.meetings}`, sub: `${s.peopleMet} de ${s.onboarded} invitados ya han saludado a alguien`, w: pct(s.peopleMet, s.onboarded) },
  ];
  return (
    <div className="lu-card lu-funnel">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="lu-between"><span>{r.label}</span><b>{r.value}</b></div>
          {r.sub && <small>{r.sub}</small>}
          {r.w >= 0 && <i><u style={{ width: `${Math.max(r.w, r.w > 0 ? 2 : 0)}%` }} /></i>}
        </div>
      ))}
    </div>
  );
}

/** Después del evento: lo que pasa con los encuentros. Solo recuentos, nunca el contenido de notas ni mensajes. */
function AfterEvent({ s }: { s: Stats }) {
  const a = s.after;
  const rows = [
    { label: "Encuentros confirmados", value: `${s.meetings}`, sub: `${s.peopleMet} de ${s.onboarded} invitados`, w: pct(s.peopleMet, s.onboarded) },
    { label: "Notas tomadas tras el encuentro", value: `${a.notes}`, sub: `${a.notePeople} de ${s.peopleMet} invitados con encuentro han apuntado de qué hablaron. No ves las notas`, w: pct(a.notePeople, s.peopleMet) },
    { label: "Compromisos registrados", value: `${a.commitmentsDone} de ${a.commitments} cumplidos`, sub: "Presentaciones, contactos o documentos que quedaron en pasarse", w: pct(a.commitmentsDone, a.commitments) },
    { label: "Seguimientos enviados", value: `${a.followups} de ${s.meetings}`, sub: `${a.followupsChat} por el chat de Coincide; el resto por LinkedIn o email${a.reminders ? `. ${a.reminders} ${a.reminders === 1 ? "recordatorio" : "recordatorios"} a 60 días` : ""}`, w: pct(a.followups, s.meetings) },
  ];
  const r = a.ratings;
  return (
    <section className="lu-section">
      <h2>Después del evento</h2>
      <p>De 415 relaciones del kit de Nova, 121 nacieron en un evento; de esas 121, 85 llevan más de seis meses sin contacto y solo 19 permitirían pedir un favor. Y 109 de 200 personas dicen que pueden presentarte a alguien de su red, pero esas presentaciones casi nunca llegan. Esto es lo que pasa con los encuentros de tu sala.</p>
      <div className="lu-two lu-after">
        <div className="lu-card lu-funnel">
          {rows.map((x) => (
            <div key={x.label}>
              <div className="lu-between"><span>{x.label}</span><b>{x.value}</b></div>
              <small>{x.sub}</small>
              <i><u style={{ width: `${Math.max(x.w, x.w > 0 ? 2 : 0)}%` }} /></i>
            </div>
          ))}
        </div>
        <div>
          <Bars title="¿Te sirvió conocer a esta persona?" sub={r.n ? `${r.n} ${r.n === 1 ? "respuesta" : "respuestas"} de ${r.possible} posibles, de un toque al día siguiente` : `Aún no hay respuestas. Se pregunta al día siguiente, de un toque`}
            rows={[{ label: "Sí", n: r.si }, { label: "Algo", n: r.algo }, { label: "No", n: r.no }]} total={r.n} />
        </div>
      </div>
      <p className="lu-note">Solo recuentos. No ves el contenido de las notas, de los compromisos ni de los mensajes: son de cada invitado.</p>
    </section>
  );
}

function Bars({ title, sub, rows, total }: { title: string; sub: string; rows: { label: string; n: number }[]; total: number }) {
  return (
    <div className="lu-card lu-top">
      <div className="lu-card-head">{title}<small>{sub}</small></div>
      {rows.map((t) => (
        <div key={t.label}><span>{t.label}</span><i><u style={{ width: `${pct(t.n, total)}%` }} /></i><b>{t.n}</b></div>
      ))}
    </div>
  );
}

function Setting({ title, sub, on, onChange }: { title: string; sub: string; on: boolean; onChange: (v: boolean) => void }) {
  return <div><div><b>{title}</b><span>{sub}</span></div><Switch on={on} onChange={onChange} label={title} /></div>;
}
