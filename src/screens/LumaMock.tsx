import { useCallback, useEffect, useState, type ReactNode } from "react";
import "../luma.css";
import { api, authed, local, type Inbox, type Stats } from "../api";
import type { Card, Category, Fact, Me } from "../lib/types";
import { PHASES, PHASE_LABEL, type Phase } from "../lib/phase";
import { CLOSE_MSG, getPlugin, setPlugin, type PluginState } from "../lib/plugin";
import { Avatar, Logo, Switch } from "../components/ui";

// Maqueta de demo: recrea una página de evento de Luma para enseñar dónde iría Coincide.
const CODE = "nova-claude";
const TITLE = "Claude Community × Nova Hackathon — Reinventing Networking";
/** En el selector: alguien que ve la página del evento sin haberse apuntado. */
const VISITOR = "visitante";
const COVER = "https://images.lumacdn.com/cdn-cgi/image/format=auto,fit=cover,dpr=2,background=white,quality=75,width=400,height=400/uploads/om/d1e0c386-8918-42c6-8a78-e70ee73f9ddf.png";

export type Persona = { id: string; name: string; photo: string; registered?: boolean };

/** Quién soy en Luma (perfil de demo) y, si ya he entrado en Coincide, mi propuesta actual. */
function useRoom() {
  const [demo, setDemo] = useState<Persona[]>([]);
  const [as, setAsState] = useState(() => local.getAs() ?? "demo-sergio");
  const [me, setMe] = useState<Me | null>(null);
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [phase, setPhase] = useState<Phase>("antes");
  const [person, setPerson] = useState<Card | null>(null);
  const [error, setError] = useState(false);
  const load = useCallback(() => {
    api.event(CODE).then((r) => { setError(false); setDemo(r.demo); setPhase(r.event.phase ?? "antes"); }).catch(() => setError(true));
    const s = local.get(CODE);
    if (!s || local.getAs() === VISITOR) { setMe(null); setInbox(null); setPerson(null); return; }
    const c = authed(CODE, s.token);
    c.inbox().then((r) => {
      setMe(r.me); setInbox(r);
      if (r.me.ready) c.proposal(local.skips(CODE)).then((p) => setPerson(p.person)).catch(() => setPerson(null));
    }).catch(() => { setMe(null); setInbox(null); setPerson(null); });
  }, []);
  useEffect(load, [load]);
  // Luma "sabe" quién eres: cambiar de perfil cierra la sesión de Coincide en este navegador.
  const setAs = (id: string) => { local.setAs(id); local.clear(CODE); setAsState(id); load(); };
  useEffect(() => { if (local.getAs() === null) local.setAs(as); }, [as]);
  return { demo, as, setAs, me, inbox, phase, person, error, load };
}

function Cover() {
  const [broken, setBroken] = useState(false);
  return broken
    ? <div className="lu-cover lu-cover-fallback">Reinventing Networking</div>
    : <img className="lu-cover" src={COVER} alt="Portada del evento" onError={() => setBroken(true)} />;
}

export function Frame({ view, children, persona }: { view: "guest" | "host" | "signup"; children: ReactNode; persona?: { list: Persona[]; as: string; setAs: (id: string) => void } }) {
  return (
    <div className={`lu lu-${view}`}>
      <header className="lu-nav"><span className="lu-logo">luma</span>
      <nav className="lu-demo" aria-label="Vista de la maqueta">
        <span>Maqueta</span>
        <a href="#/luma" className={view === "guest" ? "on" : ""}>Asistente</a>
        <a href="#/luma/inscripcion" className={view === "signup" ? "on" : ""}>Inscripción</a>
        <a href="#/luma/organizador" className={view === "host" ? "on" : ""}>Organizador</a>
        {persona && (
          <select className="lu-as" aria-label="Entrar como" value={persona.as} onChange={(e) => persona.setAs(e.target.value)}>
            {persona.list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="">Persona nueva</option>
            <option value={VISITOR}>Visitante sin apuntar</option>
          </select>
        )}
      </nav>
      </header>
      {children}
      <button className="lu-reset" onClick={resetAll}>Reiniciar demo</button>
    </div>
  );
}

/** Reinicio total de la demo: servidor (perfiles, chats, puntos, fase) y lo guardado en este navegador. Mantiene el perfil elegido. */
async function resetAll() {
  if (!confirm("¿Reiniciar toda la demo? Se borran inscripciones, perfiles nuevos, chats, contactos y puntos, y la fase vuelve a «Antes».")) return;
  await api.resetDemo().catch(() => {});
  local.clear(CODE); local.clearTrial(CODE); local.clearRegistered();
  location.reload();
}

/* ---------- Asistente: página del evento ---------- */

export function LumaEvent() {
  const { demo, as, setAs, me, inbox, phase, person, error, load } = useRoom();
  const [open, setOpen] = useState(false);
  const plugin = getPlugin();
  const close = useCallback(() => { setOpen(false); load(); }, [load]);
  const persona = demo.find((d) => d.id === as);
  // Sin inscribir: el visitante anónimo, o Pablo/Irene hasta que envían el formulario de inscripción.
  const visitor = as === VISITOR || (!!persona?.registered && !local.isRegistered(persona.id));
  // Apuntarse lleva al formulario de inscripción de la maqueta (se rellena solo); lo marcado en la prueba va con él.
  const signUp = () => { location.hash = "/luma/inscripcion"; };
  const rem = inbox?.reminder;
  const confirm = async (going: boolean) => {
    const s = local.get(CODE);
    if (!s || (!going && !window.confirm("¿Seguro que no puedes ir? Liberas tu plaza y avisamos a tu pareja, si la tienes."))) return;
    await authed(CODE, s.token).confirm(going).catch(() => {});
    load();
  };

  return (
    <Frame view="guest" persona={{ list: demo, as, setAs }}>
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
            <div className="lu-card-head">{visitor ? "Inscripción" : "Tu inscripción"}</div>
            <div className="lu-card-body">
              {visitor ? (
                <>
                  {persona && <div className="lu-in"><Avatar src={persona.photo} name={persona.name} size={36} /><span><b>{persona.name}</b></span></div>}
                  <p>¡Te damos la bienvenida! Para unirte al evento, inscríbete a continuación.</p>
                  <button className="lu-btn" onClick={signUp}>Inscribirme</button>
                </>
              ) : (
                <>
                  <div className="lu-in">{persona ? <Avatar src={me?.photo || persona.photo} name={persona.name} size={36} /> : null}<h3>Estás dentro{persona ? `, ${persona.name.split(" ")[0]}` : ""}</h3></div>
                  <p>Tu plaza está confirmada. El evento termina el 13 de diciembre a las 18:00.</p>
                </>
              )}
            </div>
          </section>

          {plugin.active && plugin.block && (visitor
            ? <TrialBlock error={error} onJoin={signUp} />
            : <CoincideBlock me={me} person={person} phase={phase} error={error} onOpen={() => setOpen(true)} />)}

          {plugin.active && plugin.email && phase === "antes" && rem && !rem.dropped && (
            <div className="lu-email">
              <small>Correo del día antes · vista previa simulada, no se envía</small>
              <b>¿Confirmas que vas?</b>
              <p>{[rem.atLeast ? `Al menos ${rem.atLeast} personas que van comparten algo contigo.` : "", rem.pair ? `${rem.pair.split(" ")[0]} te espera.` : ""].filter(Boolean).join(" ") || "Así el organizador sabe con cuántos contar."}</p>
              {rem.confirmed ? <p><b>Has confirmado que vas.</b></p> : (
                <div className="lu-row">
                  <button className="lu-btn" onClick={() => confirm(true)}>Sí, voy</button>
                  <button className="lu-btn ghost" onClick={() => confirm(false)}>No puedo ir</button>
                </div>
              )}
            </div>
          )}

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
      {open && <CoincidePanel onClose={close} />}
    </Frame>
  );
}

// Mismo criterio que dentro de Coincide: una persona, con su pista. Nada más.
function CoincideBlock({ me, person, phase, error, onOpen }: { me: Me | null; person: Card | null; phase: Phase; error: boolean; onOpen: () => void }) {
  if (error) return null; // si Coincide no responde, la página del evento sigue igual
  const ready = me?.ready;
  return (
    <section className="lu-card">
      <div className="lu-card-head lu-between"><span>Con quién coincides</span><span className="lu-by"><Logo size={20} /> Coincide</span></div>
      <div className="lu-card-body">
        {ready && phase === "despues" ? (
          <>
            <h3>{me.meetings ? `Conociste a ${me.meetings} ${me.meetings === 1 ? "persona" : "personas"}` : "Gracias por venir"}</h3>
            <p>Tus chats siguen abiertos. Comparte tu contacto y mira el próximo evento.</p>
            <button className="lu-btn" onClick={onOpen}>Abrir Coincide</button>
          </>
        ) : ready && person ? (
          <>
            <h3>{phase === "antes" ? "También va a ir" : "Te proponemos conocer a"}</h3>
            <div className="lu-matches">
              <button onClick={onOpen}>
                <Avatar src={person.photo} name={person.name} size={44} />
                <span><b>{person.name}</b><small>{person.hint}</small></span>
              </button>
            </div>
            <button className="lu-btn" onClick={onOpen}>Buscar</button>
          </>
        ) : ready ? (
          <>
            <h3>Tu perfil está listo</h3>
            <p>Abre Coincide para ver a quién te proponemos y tus encuentros.</p>
            <button className="lu-btn" onClick={onOpen}>Abrir Coincide</button>
          </>
        ) : (
          <>
            <h3>Descubre con quién tienes algo en común</h3>
            <p>Cuenta dónde has vivido, a qué eventos has ido o qué te gusta. Te proponemos a una persona de la sala.</p>
            <button className="lu-btn" onClick={onOpen}>Empezar</button>
          </>
        )}
      </div>
    </section>
  );
}

const TRIAL: { category: Category; label: string; placeholder: string; from: Category[] }[] = [
  { category: "vivido", label: "Una ciudad donde has vivido", placeholder: "Londres", from: ["vivido", "origen"] },
  { category: "hobby", label: "Una afición", placeholder: "Running", from: ["hobby"] },
  { category: "estudios", label: "Dónde estudiaste", placeholder: "Erasmus en Bolonia", from: ["estudios"] },
  { category: "evento", label: "Un evento al que fuiste", placeholder: "South Summit", from: ["evento"] },
];
const GROUP: Record<Category, (l: string) => string> = {
  evento: (l) => `han ido a ${l}`, origen: (l) => `son de ${l}`, vivido: (l) => `han vivido en ${l}`, viaje: (l) => `han viajado a ${l}`,
  hobby: (l) => `comparten afición: ${l.toLowerCase()}`, estudios: (l) => `comparten estudios: ${l}`, otro: (l) => `comparten ${l}`,
};

/**
 * Sin apuntarse: datos agregados reales de la sala y una prueba anónima. Lo marcado se queda en este
 * navegador; al apuntarse y dar permiso pasa al borrador. El servidor solo devuelve una cifra en tramos.
 */
function TrialBlock({ error, onJoin }: { error: boolean; onJoin: () => void }) {
  const [room, setRoom] = useState<{ count: number; groups: { category: Category; label: string; n: number }[] } | null>(null);
  const [sugg, setSugg] = useState<Partial<Record<Category, string[]>>>({});
  const [vals, setVals] = useState<Partial<Record<Category, string>>>(() => Object.fromEntries(local.trial(CODE).map((f) => [f.category, f.label])));
  const [result, setResult] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.room(CODE).then(setRoom).catch(() => {});
    api.suggestions(CODE).then(setSugg).catch(() => {});
  }, []);
  if (error) return null;
  const facts: Fact[] = TRIAL.filter((t) => vals[t.category]?.trim())
    .map((t) => ({ id: `prueba-${t.category}`, category: t.category, label: vals[t.category]!.trim().slice(0, 80), year: null, visible: true }));
  const check = async () => {
    setBusy(true);
    local.setTrial(CODE, facts);
    try { setResult((await api.preview(CODE, facts)).atLeast); } catch { setResult(null); } finally { setBusy(false); }
  };
  return (
    <section className="lu-card">
      <div className="lu-card-head lu-between"><span>Quién más va</span><span className="lu-by"><Logo size={20} /> Coincide</span></div>
      <div className="lu-card-body lu-trial">
        {room && room.groups.length > 0 && (
          <>
            <h3>{room.count} personas de la sala ya usan Coincide</h3>
            <ul className="lu-groups">{room.groups.map((g) => <li key={g.category + g.label}><b>{g.n}</b> {GROUP[g.category](g.label)}</li>)}</ul>
          </>
        )}
        <h3>¿Qué tienes en común con la sala?</h3>
        <p>Marca hasta 4 cosas. No verás nombres ni fotos: solo cuántas personas comparten algo contigo. Se queda en tu navegador.</p>
        <div className="lu-trial-fields">
          {TRIAL.map((t) => (
            <label key={t.category}>
              <span>{t.label}</span>
              <input list={`trial-${t.category}`} placeholder={t.placeholder} value={vals[t.category] ?? ""} maxLength={80}
                onChange={(e) => { setVals({ ...vals, [t.category]: e.target.value }); setResult(null); }} />
              <datalist id={`trial-${t.category}`}>{[...new Set(t.from.flatMap((c) => sugg[c] ?? []))].map((o) => <option key={o} value={o} />)}</datalist>
            </label>
          ))}
        </div>
        <button className="lu-btn ghost" disabled={!facts.length || busy} onClick={check}>Ver cuántos coinciden conmigo</button>
        {result !== null && (
          <p className="lu-result" aria-live="polite">
            {result > 0
              ? <><b>Al menos {result} personas</b> que van comparten algo contigo.</>
              : "Con eso aún no vemos a nadie, pero la sala tiene de todo. Apúntate y cuéntanos más: te proponemos a alguien antes del evento."}
          </p>
        )}
        <button className="lu-btn" onClick={() => { local.setTrial(CODE, facts); onJoin(); }}>Inscribirme</button>
      </div>
    </section>
  );
}

function CoincidePanel({ onClose }: { onClose: () => void }) {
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
        <iframe title="Coincide" src={`/?embed=1#/e/${CODE}`} />
      </div>
    </div>
  );
}

/* ---------- Organizador: gestión del evento ---------- */

const SYNC = ["Leyendo la lista de invitados", "Escuchando nuevas inscripciones", "Publicando el bloque en tu evento"];

export function LumaHost() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState(false);
  const [prize, setPrize] = useState("");
  const [reset, setReset] = useState(false);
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

  // Datos agregados calculados en el servidor; se refrescan para ver encuentros en directo.
  useEffect(() => {
    const f = () => api.stats(CODE).then((r) => { setError(false); setStats(r); setPrize((p) => p || r.prize); }).catch(() => setError(true));
    f();
    const t = setInterval(f, 5000);
    return () => clearInterval(t);
  }, []);
  const room = stats ?? { attendees: 0, withMatch: 0, pairs: 0, top: [], meetings: 0, raffle: 0, prize: "", phase: "antes" as Phase, report: null };
  const setPhase = async (phase: Phase) => {
    await api.setPhase(CODE, phase).catch(() => {});
    setStats(await api.stats(CODE).catch(() => stats));
  };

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
              <div className="lu-between"><h2>Fase del evento</h2><span className="lu-demo-tag">Control de demo</span></div>
              <div className="lu-phase" role="radiogroup" aria-label="Fase del evento">
                {PHASES.map((p) => (
                  <button key={p} role="radio" aria-checked={room.phase === p} className={room.phase === p ? "on" : ""} onClick={() => setPhase(p)}>{PHASE_LABEL[p]}</button>
                ))}
              </div>
              <p className="lu-note">Antes: una pareja por persona y confirmación. Durante: propuestas, código y puntos. Después: resumen, contacto y próximo evento.</p>
            </section>

            {room.report && (
              <section className="lu-section">
                <h2>Informe del evento</h2>
                <div className="lu-stats">
                  <div><b>{room.report.registered}</b><span>apuntados</span></div>
                  <div><b>{room.report.confirmed}</b><span>han confirmado que van</span></div>
                  <div><b>{room.report.dropped}</b><span>bajas avisadas</span></div>
                  <div><b>{room.report.pairsBefore}</b><span>parejas antes del evento</span></div>
                  <div><b>{room.report.meetings}</b><span>encuentros validados</span></div>
                  <div><b>{room.report.contacts}</b><span>intercambios de contacto</span></div>
                  <div><b>{room.report.next}</b><span>apuntados al siguiente</span></div>
                </div>
                <p className="lu-note">Datos agregados, sin nombres ni parejas. No hay check-in en la puerta: confirmar no es lo mismo que asistir. El próximo evento es simulado.</p>
              </section>
            )}

            <section className="lu-section">
              <div className="lu-between"><h2>Tu sala</h2><a href="#/luma">Ver en la página del evento</a></div>
              {error ? <p>No se han podido cargar los datos. Recarga la página.</p> : (
                <>
                  <div className="lu-stats">
                    <div><b>{room.attendees}</b><span>asistentes en Coincide</span></div>
                    <div><b>{room.withMatch}</b><span>tienen algo en común con alguien</span></div>
                    <div><b>{room.pairs}</b><span>parejas con tema de conversación</span></div>
                    <div><b>{room.meetings}</b><span>encuentros confirmados</span></div>
                    <div><b>{room.raffle}</b><span>personas en el sorteo</span></div>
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
              <h2>Sorteo</h2>
              <p>Cada encuentro confirmado con código suma 10 puntos a cada persona. Con 30 entran en el sorteo.</p>
              <div className="lu-link">
                <input aria-label="Premio del sorteo" placeholder="Describe el premio (p. ej. dos entradas para el próximo evento)" value={prize}
                  onChange={(e) => setPrize(e.target.value)} onBlur={() => api.setPrize(CODE, prize).catch(() => {})} />
                <button onClick={() => api.setPrize(CODE, prize).catch(() => {})}>Guardar</button>
              </div>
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
                  <a className="lu-btn" href={`#/e/${CODE}`}>Crear mi perfil</a>
                </div>
              )}
            </section>

            <section className="lu-section">
              <h2>Enlace directo</h2>
              <p>Pégalo en la descripción del evento o en un mensaje a tus invitados.</p>
              <div className="lu-link"><code>{link}</code><button onClick={copy}>{copied ? "Copiado" : "Copiar"}</button></div>
              <button className="lu-off" onClick={() => update({ active: false })}>Desactivar Coincide en este evento</button>
              <button className="lu-off" onClick={async () => {
                if (!confirm("¿Reiniciar la demo? Se borran perfiles nuevos, solicitudes, chats y puntos.")) return;
                await api.resetDemo(); local.clear(CODE); local.clearTrial(CODE); local.clearRegistered(); await setPhase("antes"); setReset(true); setTimeout(() => setReset(false), 2000);
              }}>{reset ? "Demo reiniciada" : "Reiniciar la demo"}</button>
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
