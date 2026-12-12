import { useEffect, useState } from "react";
import { api, local } from "../api";
import { Chevron, Logo, Nav } from "../components/ui";
import { CODE, HOSTS, HOST_IDS, type HostId } from "../hosts/hosts";
import { setDemoDay } from "../lib/day";
import { getPlugin, setPlugin } from "../lib/plugin";

/** to: lo que se abre detrás de #/{plataforma}. "ver/…" abre el panel de Coincide en esa pantalla. */
const SCENES: { title: string; rows: { id: string; to: string; t: string; s: string }[] }[] = [
  { title: "Antes de apuntarse", rows: [
    { id: "antes", to: "/antes", t: "Mirar el evento sin estar apuntado", s: "Marcas lo que va contigo y ves cuánta gente de la que va lo comparte. Sin nombres hasta que te apuntas." },
  ] },
  { title: "Antes de saludar", rows: [
    { id: "nuevo", to: "/onboarding", t: "Entrar por primera vez", s: "Permisos, charla con la IA y resumen. Sin nada contado todavía." },
    { id: "sala", to: "", t: "Ver con quién coincides", s: "El perfil ya está hecho y la página del evento enseña a 25 personas." },
    { id: "persona", to: "/ver/R183", t: "Abrir la ficha de Camille", s: "Lo que compartís, cómo saludarla y el botón para buscarla." },
  ] },
  { title: "En la sala", rows: [
    { id: "te-buscan", to: "", t: "Clara te está buscando", s: "El aviso ocupa toda la pantalla. Puedes aceptar o decir «Ahora no»." },
    { id: "encontraros", to: "/ver/buscar/R081", t: "Encontrarte con Joaquín", s: "Ya ha aceptado. Os decís dónde estáis y, después de hablar, lo confirmáis con su código." },
  ] },
  { title: "Después de hablar", rows: [
    { id: "hablado", to: "/ver/hablado/R183", t: "Contar de qué hablasteis", s: "Acabas de hablar con Camille. La IA te pregunta y apunta los próximos pasos." },
    { id: "recordatorio", to: "", t: "Recordar lo que quedasteis", s: "Hablasteis ayer y hoy toca mandarle algo. Lo ves en la página del evento." },
    { id: "otra-persona", to: "/ver/perfil/R183", t: "Lo que le llega a Camille", s: "Su perfil, con lo que le toca a ella. Puede eliminarlo." },
  ] },
];
const TWO = "Encontraros con dos móviles", GUEST = "R056"; // Clara
const EVERY = SCENES.flatMap((g) => g.rows);

/** Elegir en qué momento entrar para enseñar la demo. Lo tuyo se guarda aparte y vuelve cuando quieras. */
export function Scenes() {
  const [host, setHost] = useState<HostId>("luma");
  const [active, setActive] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { api.scene(CODE).then((r) => setActive(r.active)).catch((e) => setError(e.message)); }, []);

  const plug = (active: boolean) => setPlugin(host, { ...getPlugin(host), active, ...(active && { block: true }) });

  async function enter(id: string, to?: string) {
    setBusy(id); setError("");
    try {
      setDemoDay(null);
      const r = await api.enterScene(CODE, id);
      // Los chats a medias son de la situación anterior.
      Object.keys(sessionStorage).filter((k) => k.startsWith("coincide:")).forEach((k) => sessionStorage.removeItem(k));
      if (id === "mio") local.unstash(CODE, r.me);
      else { local.stash(CODE); local.setMe(CODE, r.me); }
      setActive(r.active);
      if (id !== "mio") plug(true);
      if (to !== undefined) location.hash = `#/${host}${to}`;
    } catch (e) { setError((e as Error).message); }
    setBusy("");
  }

  /** El segundo móvil entra como Clara. Si el escenario no está en marcha, lo empieza. */
  async function enterGuest() {
    setBusy("clara"); setError("");
    try {
      if ((await api.scene(CODE)).active !== "dos") await api.enterScene(CODE, "dos");
      const clara = (await api.event(CODE)).attendees.find((a) => a.id === GUEST);
      if (!clara) throw new Error("No encuentro a Clara en este evento");
      local.stash(CODE); local.setMe(CODE, clara);
      plug(true);
      location.hash = `#/${host}/ver/sala`;
    } catch (e) { setError((e as Error).message); }
    setBusy("");
  }

  return (
    <div className="app">
      <Nav left={<a className="nav-btn" href="#/" style={{ textDecoration: "none" }}><Chevron /> Inicio</a>} right={<Logo size={28} />} />
      <div className="large-title">Escenarios</div>
      <p className="subtitle">Elige en qué momento quieres entrar. Cada uno deja la demo preparada.</p>

      {active && (
        <div className="scene-on">
          <span>Estás en «{active === "dos" ? TWO : EVERY.find((r) => r.id === active)?.t}». Tu perfil y tus conversaciones están guardados.</span>
          <button disabled={!!busy} onClick={() => enter("mio")}>Volver a lo mío</button>
        </div>
      )}
      {error && <p className="subtitle" role="alert">{error}</p>}

      <div className="segmented" role="group" aria-label="Plataforma">
        {HOST_IDS.map((h) => <button key={h} className={h === host ? "on" : ""} aria-pressed={h === host} onClick={() => setHost(h)}>{HOSTS[h].name}</button>)}
      </div>

      {SCENES.map((g) => (
        <section key={g.title}>
          <h2 className="me-h2">{g.title}</h2>
          <div className="scenes">
            {g.rows.map((r) => (
              <button key={r.id} disabled={!!busy} aria-busy={busy === r.id} onClick={() => enter(r.id, r.to)}>
                <span><b>{r.t}</b><small>{r.s}</small></span>{busy === r.id ? <i className="spinner" /> : <Chevron />}
              </button>
            ))}
          </div>
        </section>
      ))}
      <h2 className="me-h2">{TWO}</h2>
      <div className="scenes">
        <button disabled={!!busy} onClick={() => enter("dos", `/ver/${GUEST}`)}><span><b>Móvil 1: eres Sergio</b><small>Abre la ficha de Clara para buscarla. Empieza de cero cada vez.</small></span>{busy === "dos" ? <i className="spinner" /> : <Chevron />}</button>
        <button disabled={!!busy} onClick={enterGuest}><span><b>Móvil 2: eres Clara</b><small>Espera en la sala a que Sergio la busque. Aquí nadie contesta solo.</small></span>{busy === "clara" ? <i className="spinner" /> : <Chevron />}</button>
      </div>
      <h2 className="me-h2">Quien organiza</h2>
      <div className="scenes">
        <button onClick={() => { plug(false); location.hash = `#/${host}/organizador`; }}><span><b>Activar Coincide en el evento</b><small>Un botón en el panel de {HOSTS[host].name} y listo.</small></span><Chevron /></button>
        <button onClick={() => { plug(true); location.hash = `#/${host}/organizador`; }}><span><b>Ver qué está pasando en la sala</b><small>El mapa, quién falta por conocer a alguien, la mejor hora y lo que queda después.</small></span><Chevron /></button>
      </div>
      <div style={{ height: 40 }} />
    </div>
  );
}
