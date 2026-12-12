import { useEffect, useRef, useState, type CSSProperties } from "react";
import { api } from "../api";
import { POINTS, type Attendee, type PeopleResponse } from "../lib/types";
import { markPoints, useCount } from "./Points";
import { Avatar } from "./ui";

const first = (n: string) => n.split(" ")[0];
const SIZE = 128;
// Distancia entre los dos círculos según las cifras escritas. Al acertar se cruzan, como en el logo.
const GAP = [196, 180, 164, 148, 134], MET = 74;

/** Confirma con el código de la otra persona que habéis hablado. Cada cifra acerca los dos círculos. */
export function Meet({ code, me, other, points, onPeople, onClose, done }: {
  code: string; me: Attendee; other: Attendee; points: number; onPeople: (r: PeopleResponse) => void; onClose: () => void;
  /** La otra persona ya ha metido mi código: se pasa a celebrarlo, aunque esta pantalla ya estuviera abierta. */
  done?: { from: number; to: number };
}) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState(false);
  const [demo, setDemo] = useState("");
  const [mine, setMine] = useState("");
  const [own, setOwn] = useState<{ from: number; to: number } | null>(null);
  const total = own ?? done ?? null;
  const input = useRef<HTMLInputElement>(null);
  const name = first(other.name);

  // Los asistentes de demo no tienen móvil: la maqueta enseña su código para poder probarlo.
  useEffect(() => { if (other.seed) api.demoPin(code, other.id).then((r) => setDemo(r.pin)).catch(() => {}); }, [code, other.id, other.seed]);
  useEffect(() => { api.people(code, me.id).then((r) => setMine(r.pin)).catch(() => {}); }, [code, me.id]);
  useEffect(() => { if (error) input.current?.focus(); }, [error]);

  async function confirm(p: string) {
    if (p.length !== 4 || busy) return;
    setBusy(true); setError("");
    try {
      // Un instante con las cuatro cifras puestas, para que se lea el gesto.
      const [r] = await Promise.all([api.meet(code, me.id, other.id, p), new Promise((ok) => setTimeout(ok, 420))]);
      navigator.vibrate?.([14, 50, 28]);
      markPoints(`${code}/${me.id}`, r.points);
      setOwn({ from: points, to: r.points });
      onPeople(r);
    } catch (e) { setError((e as Error).message); setPin(""); setBusy(false); }
  }

  const d = total ? MET : GAP[pin.length];
  return (
    <div className={`meet ${total ? "met" : ""}`}>
      <div className="meet-stage" style={{ "--d": `${d}px`, "--s": `${SIZE}px` } as CSSProperties} aria-hidden>
        {total && <div className="meet-burst"><i /><i />{Array.from({ length: 14 }, (_, i) => <b key={i} style={{ "--a": `${(i * 360) / 14}deg` } as CSSProperties} />)}</div>}
        <div className="meet-face a"><Avatar src={me.photo} name={me.name} size={SIZE} /></div>
        <div className="meet-face b"><Avatar src={other.photo} name={other.name} size={SIZE} /></div>
        <div className="meet-lens"><div /></div>
        {total && <strong className="meet-plus">+{total.to - total.from}</strong>}
      </div>

      {total ? <Won code={code} other={other} name={name} total={total} onClose={onClose} /> : (
        <form onSubmit={(e) => { e.preventDefault(); confirm(pin); }}>
          <label className="meet-title" htmlFor="pin">Pídele a {name} su código</label>
          {/* El error ocupa el sitio de la explicación: la ficha no salta. */}
          <div id="pin-error" className="meet-help" role="alert">{error ? <p className="ob-error">{error}</p> : <p>Le sale en esta misma pantalla y en su perfil. Sumáis {POINTS.meet} puntos cada uno.</p>}</div>
          <div key={error ? "mal" : "ok"} className={`pin ${error ? "bad" : ""} ${busy ? "busy" : ""}`}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`${pin[i] ? "full" : ""} ${focus && i === pin.length ? "on" : ""}`} style={{ "--i": i } as CSSProperties}>{pin[i] && <em>{pin[i]}</em>}</span>
            ))}
            <input ref={input} id="pin" inputMode="numeric" autoComplete="off" value={pin} readOnly={busy} autoFocus aria-invalid={!!error} aria-describedby="pin-error"
              onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
              onChange={(e) => { if (busy) return; const v = e.target.value.replace(/\D/g, "").slice(0, 4); setPin(v); if (v) setError(""); confirm(v); }} />
          </div>
          {mine && <p className="meet-mine">El tuyo es <b>{mine}</b>, por si lo mete {name}.</p>}
          {demo && <p className="mock-note">Maqueta: el código de {name} es {demo}</p>}
          <button type="button" className="btn plain" onClick={onClose}>Cancelar</button>
        </form>
      )}
    </div>
  );
}

function Won({ code, other, name, total, onClose }: { code: string; other: Attendee; name: string; total: { from: number; to: number }; onClose: () => void }) {
  const n = useCount(total.from, total.to, 900, 650);
  return (
    <div className="meet-won">
      <div className="meet-title" role="status">{name} y tú ya os conocéis<span className="sr"> Sumas {total.to - total.from} puntos y llevas {total.to}.</span></div>
      <div className="meet-total" aria-hidden><b>{n}</b> puntos</div>
      <p>{name} también se lleva {POINTS.meet}.</p>
      <a className="btn" href={`#/e/${code}/hablado/${other.id}`}>Contar de qué hemos hablado</a>
      <button className="btn plain" onClick={onClose}>Ahora no</button>
    </div>
  );
}
