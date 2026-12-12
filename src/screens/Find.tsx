import { useCallback, useEffect, useRef, useState } from "react";
import { api, local } from "../api";
import { useFind } from "../components/Find";
import { Meet } from "../components/Meet";
import { markPoints } from "../components/Points";
import { Avatar, Chevron, Nav, Sheet, useToast } from "../components/ui";
import type { Attendee, Finding } from "../lib/types";

/** Encontrar a alguien en la sala: aviso, aceptar, deciros dónde estáis y, después de hablar, confirmarlo con el código. */
export function Find({ code, otherId }: { code: string; otherId: string }) {
  const [me] = useState(() => local.getMe(code));
  const [list, setList] = useFind(code, me?.id);
  const [other, setOther] = useState<Attendee | null>(null);
  const [ready, setReady] = useState(false);
  const [points, setPoints] = useState(0);
  const [won, setWon] = useState<{ from: number; to: number } | undefined>();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [meeting, setMeeting] = useState(false);
  const [toast, setToast] = useToast();
  const end = useRef<HTMLDivElement>(null);
  const home = `#/e/${code}`;

  const load = useCallback(() => {
    if (!me) { location.hash = `/e/${code}`; return; }
    Promise.all([api.event(code), api.find(code, me.id), api.people(code, me.id)]).then(([r, l, p]) => {
      setOther(r.attendees.find((a) => a.id === otherId) ?? null); setList(l); setPoints(p.points); setReady(true);
    }).catch((e) => setToast(e.message));
  }, [code, me, otherId, setList, setToast]);
  useEffect(load, [load]);

  const f = list.find((x) => x.person.id === otherId);
  const said = f?.messages ?? [];
  // Mientras escribe, se mira más a menudo para que la respuesta no tarde en salir.
  const typing = f?.typing;
  useEffect(() => {
    if (!typing || !me) return;
    const t = setInterval(() => api.find(code, me.id).then(setList).catch(() => {}), 700);
    return () => clearInterval(t);
  }, [typing, code, me, setList]);
  useEffect(() => { if (said.length) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [said.length, typing]);

  // Si la otra persona mete mi código antes, este móvil también se entera.
  const on = f?.status === "accepted";
  const together = on && f.together;
  const was = useRef(false), own = useRef(false); // own: lo he confirmado yo en este móvil
  useEffect(() => {
    if (on) { was.current = true; return; }
    if (!was.current || own.current || !me) return;
    was.current = false;
    api.people(code, me.id).then((p) => {
      if (!p.people.some((x) => x.id === otherId)) return;
      markPoints(`${code}/${me.id}`, p.points);
      setWon({ from: points, to: p.points }); setMeeting(true);
    }).catch(() => {});
  }, [on, me, code, otherId, points]);

  if (!me || !ready) return <div style={{ display: "grid", placeItems: "center", height: "60vh" }}><span className="spinner" /></div>;
  const back = <a className="nav-btn" href={home} style={{ textDecoration: "none" }}><Chevron /> La sala</a>;
  if (!other) return <><Nav left={back} /><p className="subtitle center" style={{ marginTop: 80 }}>No encuentro a esa persona en este evento.</p></>;
  const first = other.name.split(" ")[0];

  const run = async (go: () => Promise<Finding[]>, then?: () => void) => {
    if (busy) return;
    setBusy(true);
    try { setList(await go()); then?.(); } catch (e) { setToast((e as Error).message); } finally { setBusy(false); }
  };
  const search = () => run(() => api.findStart(code, me.id, otherId));
  const stop = () => run(() => api.findStop(code, me.id, otherId), () => { location.hash = `/e/${code}`; });

  return (
    <main className="find">
      <Nav left={back} title={other.name} />
      <div className="find-who">
        <div className={f?.status === "waiting" && f.sent ? "find-pulse" : ""}><Avatar src={other.photo} name={other.name} size={on ? 112 : 148} /></div>
        <h1>{!f ? other.name : together ? `Estás con ${first}` : on ? `Busca a ${first}` : f.status === "expired" ? `${first} no ha contestado` : f.sent ? `Esperando a ${first}` : `${first} quiere conocerte`}</h1>
        {f?.common && <p>{f.common}</p>}
      </div>

      {(!f || f.status === "expired") && (
        <div className="find-act">
          <p>{f ? "Puede que esté en una charla. Prueba otra vez o busca a otra persona." : `Le llega un aviso. Si acepta, os decís dónde estáis.`}</p>
          <button className="btn" disabled={busy} onClick={search}>{f ? "Avisar otra vez" : `Buscar a ${first}`}</button>
          <a className="btn plain" href={home}>Buscar a otra persona</a>
        </div>
      )}

      {f?.status === "waiting" && (f.sent ? (
        <div className="find-act">
          <p role="status">Le hemos avisado. En cuanto acepte, os decís dónde estáis.</p>
          <button className="btn secondary" disabled={busy} onClick={stop}>Dejar de buscar</button>
        </div>
      ) : (
        <div className="find-act">
          <p>Si aceptas, os decís dónde estáis para encontraros. Si no, {first} no sabrá que has dicho que no.</p>
          <button className="btn" disabled={busy} onClick={() => run(() => api.findAnswer(code, me.id, otherId, true))}>Aceptar</button>
          <button className="btn plain" disabled={busy} onClick={() => run(() => api.findAnswer(code, me.id, otherId, false), () => { location.hash = `/e/${code}`; })}>Ahora no</button>
        </div>
      ))}

      {together && (
        <div className="find-act">
          <p>Ya tenéis de qué hablar. Cuando acabéis, confirmadlo con el código para sumar los puntos.</p>
          <button className="btn" onClick={() => setMeeting(true)}>Ya hemos hablado</button>
          <button className="btn plain" disabled={busy} onClick={() => run(() => api.findTogether(code, me.id, otherId, false))}>Aún no nos hemos encontrado</button>
        </div>
      )}

      {on && !together && (
        <>
          {!said.length && <div className="find-act"><p>Decíos dónde estáis para encontraros.</p></div>}
          <div className="find-msgs" aria-live="polite">
            {said.map((m) => <div key={m.at} className={m.mine ? "msg-user" : "find-them"}>{m.text}{m.simulated && <small>Respuesta simulada</small>}</div>)}
            {f.typing && <div className="find-them find-typing" role="status">{first} está escribiendo…</div>}
            <div ref={end} />
          </div>
          <form className="find-say" onSubmit={(e) => { e.preventDefault(); const t = text.trim(); if (t) run(() => api.findSay(code, me.id, otherId, t), () => setText("")); }}>
            <input aria-label={`Mensaje para ${first}`} placeholder="Estoy en la barra del café…" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
            <button className="ask-send on" type="submit" disabled={busy || !text.trim()} aria-label="Enviar">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
            </button>
          </form>
          <div className="find-act">
            <button className="btn" disabled={busy} onClick={() => run(() => api.findTogether(code, me.id, otherId, true))}>Ya estamos juntos</button>
            <button className="btn plain" disabled={busy} onClick={stop}>Dejar de buscar</button>
          </div>
        </>
      )}
      {meeting && <Sheet onClose={() => setMeeting(false)}><Meet code={code} me={me} other={other} points={points} done={won} onPeople={() => { own.current = true; }} onClose={() => { setMeeting(false); api.find(code, me.id).then((l) => { setList(l); if (!l.some((x) => x.person.id === otherId)) location.hash = `/e/${code}/perfil`; }).catch(() => {}); }} /></Sheet>}
      {toast}
    </main>
  );
}
