import { useCallback, useEffect, useState } from "react";
import { api, local } from "../api";
import { Completeness } from "../components/Completeness";
import { completeness } from "../lib/complete";
import { Points } from "../components/Points";
import { Reminders, TalkNote } from "../components/Talked";
import { Avatar, Chevron, Nav, Switch } from "../components/ui";
import { dayName, dayOf, demoDay, setDemoDay } from "../lib/day";
import { POINTS, type Attendee, type EventInfo, type PeopleResponse } from "../lib/types";
import { FactsList } from "./EventScreen";
import { Onboarding } from "./Onboarding";

/** Los borradores de charlas viven en la pestaña: se van con las conversaciones. */
const clearDrafts = (code: string) => Object.keys(sessionStorage).filter((k) => k.startsWith(`coincide:hablado:${code}:`)).forEach((k) => sessionStorage.removeItem(k));

/** Tu perfil: puntos, tu código, lo pendiente y la gente con la que has hablado. */
export function Profile({ code, as }: { code: string; as?: string }) {
  // "as" es solo de la maqueta: enseña el perfil de un asistente simulado para ver lo que le llega.
  const [me, setMe] = useState<Attendee | null>(() => (as ? null : local.getMe(code)));
  const [room, setRoom] = useState<{ event: EventInfo; attendees: Attendee[] } | null>(null);
  const [data, setData] = useState<PeopleResponse | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [day, setDay] = useState(demoDay);
  const meId = me?.id;

  const load = useCallback(() => {
    if (!meId) { if (as) return; location.hash = `/e/${code}`; return; }
    api.people(code, meId).then((r) => { setData(r); setError(""); }).catch((e) => setError(e.message));
  }, [code, meId, as]);
  useEffect(() => {
    load();
    const t = setInterval(load, 5000); // si alguien mete tu código, lo ves al momento
    return () => clearInterval(t);
  }, [load, day]);
  useEffect(() => { 
    api.event(code).then((r) => {
      setRoom(r);
      const mine = !as && r.attendees.find((x) => x.id === meId);
      if (mine) setMe(local.sync(code, mine));
      if (!as) return;
      const a = r.attendees.find((x) => x.id === as && x.seed);
      if (a) setMe(a); else location.hash = `/e/${code}/perfil`;
    }).catch((e) => setError(e.message));
  }, [code, as]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me) return error ? <p className="subtitle center" style={{ marginTop: 80 }}>{error}</p> : null;
  if (editing && room) return (
    <Onboarding event={room.event} attendees={room.attendees.filter((a) => a.id !== me.id)} existing={me} onCancel={() => setEditing(false)}
      onDone={(saved) => { local.setMe(code, saved); setMe(saved); setEditing(false); }} />
  );

  const back = <a className="nav-btn" href={as ? `#/e/${code}/perfil` : `#/e/${code}`} style={{ textDecoration: "none" }}><Chevron /> {as ? "Volver a tu perfil" : "La sala"}</a>;
  if (!data) return <><Nav left={back} /><p className="subtitle center" style={{ marginTop: 80 }}>{error || <span className="spinner" style={{ display: "inline-block" }} />}</p></>;

  // Para la maqueta: salta al día en que toca el primer paso pendiente.
  const next = data.people.flatMap((p) => [...(p.note?.steps ?? []), ...p.received]).filter((s) => !s.done && !s.dropped && !data.reminders.some((r) => r.id === s.id)).map((s) => s.due).sort()[0];
  const jump = (d: string | null) => { setDemoDay(d); setDay(demoDay()); };
  const mine = me.facts.filter((f) => f.visible);

  return (
    <>
      <Nav left={back} title={me.name} />
      {as && <p className="mock-as">Maqueta: así ve {me.name} su perfil</p>}
      <header className="me-head">
        <Avatar src={me.photo} name={me.name} size={72} />
        <div><h1>{me.name}</h1><p>{data.people.length === 0 ? "Aún no has hablado con nadie" : data.people.length === 1 ? "Has hablado con 1 persona" : `Has hablado con ${data.people.length} personas`}</p></div>
      </header>

      <div className="me-stats">
        <div><b><Points id={`${code}/${me.id}`} value={data.points} /></b><span>puntos</span></div>
        <div><b className="code">{data.pin}</b><span>tu código</span></div>
      </div>
      <p className="section-footer">Enséñale tu código a quien hable contigo: sumáis {POINTS.meet} puntos cada uno. Contarme de qué hablasteis suma {POINTS.note} más, y cumplir lo que quedasteis, otros {POINTS.step}.</p>

      <div style={{ height: 24 }} />
      <Reminders code={code} meId={me.id} items={data.reminders} onChange={setData} />

      <h2 className="me-h2">Tu gente</h2>
      {data.people.length === 0 && (
        <p className="subtitle">Cuando hables con alguien, abre su ficha y pulsa «Ya hemos hablado». Se quedará aquí para que no le pierdas la pista.</p>
      )}
      <div className="people">
        {data.people.map((p) => (
          <article key={p.id} className="talked">
            <a href={as ? undefined : `#/e/${code}/${p.id}`} aria-label={`Ver la ficha de ${p.name}`}><Avatar src={p.photo} name={p.name} size={56} /></a>
            <div>
              <h3><a href={as ? undefined : `#/e/${code}/${p.id}`}>{p.name}</a><small>{dayName(dayOf(p.at))}</small></h3>
              {p.common && <p className="row-sub">{p.common}</p>}
              <TalkNote code={code} meId={me.id} p={p} onChange={setData} preview={!!as} />
              {!as && me.demoMe && p.note?.steps.some((s) => s.owner !== "me") && <a className="mock-link" href={`#/e/${code}/perfil/${p.id}`}>Maqueta: ver el perfil de {p.name.split(" ")[0]}</a>}
            </div>
          </article>
        ))}
      </div>
      {error && <p className="ob-error" role="alert" style={{ margin: "12px 24px" }}>{error}</p>}

      {!as && <>
      <div className="me-findable">
        <div><b>Que me busquen en la sala</b><p>Quien coincide contigo puede avisarte para quedar. Tú decides si aceptas.</p></div>
        <Switch label="Que me busquen en la sala" on={!me.noFind} onChange={(v) => api.saveMe(code, me.id, { name: me.name, photo: me.photo, facts: me.facts, noFind: !v }).then((a) => { local.setMe(code, a); setMe(a); }).catch((e) => setError(e.message))} />
      </div>
      <h2 className="me-h2">Tu perfil</h2>
      <div className="me-complete">
        <Completeness id={code} facts={me.facts} skipped={local.getSkipped(code)} />
        {completeness(me.facts, local.getSkipped(code)).missing.length > 0 && <a className="text-link" href={`#/e/${code}/facts/completar`}>Completar con un chat</a>}
      </div>
      <h2 className="me-h2">Lo que enseñas de ti</h2>
      <p className="row-sub" style={{ margin: "0 24px" }}>{mine.length === 1 ? "1 fact visible" : `${mine.length} facts visibles`}{me.facts.length > mine.length && ` y ${me.facts.length - mine.length} ${me.facts.length - mine.length === 1 ? "oculto" : "ocultos"}`}</p>
      <FactsList facts={mine} />
      <div style={{ padding: "20px 24px 0", display: "grid", gap: 8 }}>
        <a className="btn secondary" href={`#/e/${code}/facts`}>Editar mis facts con un chat</a>
        <button className="btn plain" disabled={!room} onClick={() => setEditing(true)}>Cambiar nombre, foto o editar a mano</button>
        <button className="btn plain" onClick={() => { local.clearMe(code); location.hash = `/e/${code}`; }}>Salir de este dispositivo</button>
      </div>

      </>}

      {(me.demoMe || as) && (
        <div className="mock-tools">
          <span>Maqueta{day ? `: es el ${new Date(`${day}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "long" })}` : ""}</span>
          {!as && <button onClick={() => api.demoFind(code, me.id).then((l) => { location.hash = `/e/${code}/buscar/${l.at(-1)!.person.id}`; }).catch((e) => setError(e.message))}>Que alguien me busque</button>}
          {next && <button onClick={() => jump(next)}>Ir al día del próximo recordatorio</button>}
          {day && <button onClick={() => jump(null)}>Volver a hoy</button>}
          {!as && data.people.length > 0 && <button onClick={() => { jump(null); clearDrafts(code); api.demoClearPeople(code, me.id).then(setData).catch((e) => setError(e.message)); }}>Borrar mis conversaciones</button>}
        </div>
      )}
    </>
  );
}
