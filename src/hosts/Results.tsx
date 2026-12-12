import { useEffect, useState } from "react";
import { api } from "../api";
import type { Insights } from "../lib/types";
import { CODE, TITLE } from "./hosts";
import { RoomMap, type MapView } from "./RoomMap";

const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const dayOf = (at: string) => DAYS[new Date(`${at.slice(0, 10)}T12:00:00`).getDay()];
const hourOf = (at: string) => Number(at.slice(11, 13));

const VIEWS: [MapView, string][] = [["before", "Antes"], ["possible", "Con Coincide"], ["now", "Ya han hablado"]];

/** Qué está pasando en la sala, qué puede hacer quien organiza y qué queda después. */
export function Results() {
  const [d, setD] = useState<Insights | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const load = () => api.insights(CODE).then((r) => { setD(r); setError(false); }).catch(() => setError(true));
    load();
    const t = setInterval(load, 6000); // los encuentros se confirman en directo
    return () => clearInterval(t);
  }, []);
  if (!d) return error ? <p className="lu-note">No se han podido cargar los datos. Recarga la página.</p> : <div className="lu-card lu-skeleton" style={{ marginTop: 24 }} aria-busy="true" />;
  return (
    <>
      <Headline d={d} />
      <Room d={d} />
      <Actions d={d} />
      <div className="or-two"><Hours d={d} /><Topics d={d} /></div>
      <After d={d} />
    </>
  );
}

function Headline({ d }: { d: Insights }) {
  const [copied, setCopied] = useState(false);
  const peak = [...d.hours].sort((a, b) => b.n - a.n)[0];
  const report = [
    TITLE, "",
    `${d.met} de ${d.people} asistentes han conocido a alguien (${pct(d.met, d.people)} %).`,
    `${n(d.talks, "encuentro confirmado", "encuentros confirmados")} con código. ${d.fresh} son entre personas que no se conocían.`,
    `${d.crossed} unen a gente de grupos distintos.`,
    `Han quedado en ${n(d.steps, "cosa", "cosas")} y ya han cumplido ${d.done}.`,
    `Lo que más une a la sala: ${d.topics.slice(0, 3).map((t) => t.label).join(", ")}.`,
    peak?.n ? `La mejor hora: ${dayOf(peak.at)} a las ${hourOf(peak.at)}:00.` : "",
    ...(d.simulated ? ["", `Datos de demo: ${d.simulated} de los ${d.talks} encuentros son simulados.`] : []),
  ].join("\n");
  const copy = () => navigator.clipboard.writeText(report).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => {});
  return (
    <section className="or-head">
      <div>
        <h2><b>{d.met}</b> de {d.people} asistentes ya han conocido a alguien</h2>
        <button className="or-btn" onClick={copy}>{copied ? "Copiado" : "Copiar resumen para patrocinadores"}</button>
      </div>
      <dl>
        <div><dt>Encuentros confirmados</dt><dd>{d.talks}</dd></div>
        <div><dt>Entre gente que no se conocía</dt><dd>{d.fresh}</dd></div>
        <div><dt>Cosas en las que han quedado</dt><dd>{d.steps}</dd></div>
      </dl>
      {d.simulated > 0 && <p className="or-sim">Demo: {d.simulated} de los {d.talks} encuentros son simulados, con lo que salió de ellos. {d.live ? `${n(d.live, "es real, confirmado", "son reales, confirmados")} con código en esta demo.` : "Los que confirmes tú se suman al momento."}</p>}
    </section>
  );
}

function Room({ d }: { d: Insights }) {
  const [view, setView] = useState<MapView>("now");
  const [focus, setFocus] = useState<number | null>(null);
  const g = focus === null ? null : d.map.groups[focus];
  const text: Record<MapView, string> = {
    before: `${n(d.known, "pareja ya se conocía", "parejas ya se conocían")}. ${n(d.alone, "persona llegó", "personas llegaron")} sin conocer a nadie.`,
    possible: `${n(d.pairs, "pareja tiene", "parejas tienen")} algo en común de lo que hablar. Son ${Math.round(d.pairs / Math.max(1, d.known))} veces las que ya se conocían.`,
    now: `${n(d.talks, "pareja ya ha hablado", "parejas ya han hablado")}. ${d.crossed} unen a gente de grupos distintos.`,
  };
  const detail = g && (view === "now" ? `${g.label}: ${g.met} de ${g.n} ya han hablado con alguien.` : `${g.label}: ${n(g.n, "persona", "personas")}.`);
  return (
    <section className="or-sec">
      <div className="or-map-head">
        <h2>El mapa de tu sala</h2>
        <div className="or-seg" role="group" aria-label="Qué enseña el mapa">
          {VIEWS.map(([v, label]) => <button key={v} aria-pressed={view === v} className={view === v ? "on" : ""} onClick={() => setView(v)}>{label}</button>)}
        </div>
      </div>
      <p aria-live="polite">{text[view]}</p>
      <div className="lu-card or-map">
        <RoomMap map={d.map} view={view} focus={focus} onFocus={setFocus} label={`Mapa de la sala. ${text[view]} La tabla de debajo tiene los datos por grupo.`} />
        <p className="or-map-note">{detail ?? "Cada punto es una persona, sin nombre, junto al tema que la une a más gente."}</p>
      </div>
      <details className="or-table">
        <summary>Ver el mapa como tabla</summary>
        <table>
          <thead><tr><th scope="col">Grupo</th><th scope="col">Personas</th><th scope="col">Ya han hablado</th><th scope="col">Aún no</th></tr></thead>
          <tbody>{d.map.groups.map((x) => <tr key={x.label}><th scope="row">{x.label}</th><td>{x.n}</td><td>{x.met}</td><td>{x.n - x.met}</td></tr>)}</tbody>
        </table>
      </details>
    </section>
  );
}

function Actions({ d }: { d: Insights }) {
  const [sent, setSent] = useState(false);
  const [copied, setCopied] = useState("");
  const waiting = d.people - d.met;
  const tables = [...d.topics].filter((t) => t.waiting >= 3).sort((a, b) => b.waiting - a.waiting || b.people - a.people).slice(0, 2);
  const call = (label: string) => `Si ${/summit|congress|sound|final|marat|sanferm/i.test(label) ? `estuviste en ${label}` : `lo tuyo es ${label}`}, nos juntamos en 10 minutos en la barra del café.`;
  const copy = (label: string) => navigator.clipboard.writeText(call(label)).then(() => { setCopied(label); setTimeout(() => setCopied(""), 1800); }).catch(() => {});
  if (!waiting && !tables.length) return null;
  return (
    <section className="or-sec">
      <h2>Qué puedes hacer ahora</h2>
      <ul className="or-do">
        {waiting > 0 && (
          <li>
            <div><b>{n(waiting, "persona aún no ha hablado", "personas aún no han hablado")} con nadie</b><p role={sent ? "status" : undefined}>{sent ? "Aviso preparado. En la demo no se envía nada." : "Mándales un aviso con alguien con quien coinciden. Cada uno ve a quién, tú no."}</p></div>
            <button className="or-btn" disabled={sent} onClick={() => setSent(true)}>{sent ? "Hecho" : "Avisarles"}</button>
          </li>
        )}
        {tables.map((t) => (
          <li key={t.label}>
            <div><b>Junta a la gente de {t.label}</b><p>Son {t.people} en la sala y {t.waiting} aún no han hablado con nadie.</p></div>
            <button className="or-btn" onClick={() => copy(t.label)}>{copied === t.label ? "Copiado" : "Copiar anuncio"}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Hours({ d }: { d: Insights }) {
  const max = Math.max(1, ...d.hours.map((h) => h.n));
  const peak = d.hours.find((h) => h.n === max);
  const days = [...new Set(d.hours.map((h) => h.at.slice(0, 10)))];
  return (
    <section className="or-sec">
      <h2>Cuándo se conocen</h2>
      <p>{peak && peak.n ? `La mejor hora fue el ${dayOf(peak.at)} a las ${hourOf(peak.at)}:00. Deja un descanso largo a esa hora.` : "Aún no hay encuentros."}</p>
      <div className="or-hours" role="img" aria-label={`Encuentros por hora. ${d.hours.map((h) => `${dayOf(h.at)} a las ${hourOf(h.at)}: ${h.n}`).join("; ")}.`}>
        {days.map((day) => {
          const list = d.hours.filter((h) => h.at.startsWith(day));
          return (
            <div key={day} style={{ flexGrow: list.length }}>
              <div className="or-cols">
                {list.map((h) => (
                  <span key={h.at} data-tip={`${hourOf(h.at)}:00, ${n(h.n, "encuentro", "encuentros")}`}>
                    {h === peak && h.n > 0 && <b>{h.n}</b>}<i style={{ height: `${(h.n / max) * 120}px` }} /><small>{hourOf(h.at)}</small>
                  </span>
                ))}
              </div>
              <em>{dayOf(`${day}T12`)}</em>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Topics({ d }: { d: Insights }) {
  const top = d.topics.slice(0, 6), max = Math.max(1, ...top.map((t) => t.people));
  return (
    <section className="or-sec">
      <h2>Lo que une a tu sala</h2>
      <p>Temas que comparten al menos 3 personas. Te sirven para la charla, la música o el patrocinador.</p>
      <div className="or-bars">
        {top.map((t) => <div key={t.label}><span>{t.label}</span><i><u style={{ width: `${(t.people / max) * 100}%` }} /></i><b>{t.people}</b></div>)}
      </div>
    </section>
  );
}

function After({ d }: { d: Insights }) {
  const rows: [string, number, number][] = [
    ["Tienen algo en común con alguien", d.withMatch, d.people],
    ["Han hablado con alguien", d.met, d.people],
    ["Encuentros en los que apuntaron de qué hablaron", d.noted, d.talks],
    ["Cosas en las que quedaron, ya cumplidas", d.done, d.steps],
  ];
  return (
    <section className="or-sec">
      <h2>Del saludo a lo que queda después</h2>
      <p>En los datos de Nova, 85 de las 121 relaciones que nacieron en un evento llevan más de seis meses sin contacto. Coincide les recuerda lo que quedaron en hacer.</p>
      <div className="or-steps">
        {rows.map(([label, a, b]) => <div key={label}><span>{label}</span><b>{a} de {b}</b><i><u style={{ width: `${pct(a, b)}%` }} /></i></div>)}
      </div>
      <p className="lu-note">Solo ves recuentos. No ves quién ha hablado con quién, ni lo que ha contado cada persona, ni sus notas.</p>
    </section>
  );
}
