import { useCallback, useEffect, useRef, useState } from "react";
import { api, type ZoneView } from "@/api/client";
import { consumeTagArrival } from "@/integrations/tags";
import { Avatar, CatIcon, Chevron, Nav, useToast } from "@/ui/components";
import { hhmm } from "./time";
import { useMe } from "@/api/useMe";
import "./zones.css";

/**
 * Lo que se abre al acercar el móvil a la etiqueta de una zona (o al elegirla en la app).
 * Si llegas desde una etiqueta, fichas solo; si no, con un botón. Fichar caduca solo.
 */
export function ZoneScreen({ code, zoneId }: { code: string; zoneId: string }) {
  const { me, error: meError } = useMe(code);
  const [view, setView] = useState<ZoneView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useToast();
  const arrival = useRef(consumeTagArrival());

  const load = useCallback(() => {
    if (me === undefined) return;
    api.zone(code, zoneId, me?.id).then((v) => { setView(v); setError(null); }).catch((e) => setError((e as Error).message));
  }, [code, zoneId, me]);

  // Al llegar por etiqueta, fichamos una vez y luego cargamos la zona.
  useEffect(() => {
    if (me === undefined) return;
    const src = arrival.current;
    arrival.current = null;
    if (src && me) api.checkIn(code, { attendeeId: me.id, zoneId, source: src }).catch((e) => setToast((e as Error).message)).finally(load);
    else load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [me, code, zoneId, load, setToast]);

  async function checkIn() {
    if (!me) return;
    setBusy(true);
    try { await api.checkIn(code, { attendeeId: me.id, zoneId, source: "manual" }); load(); }
    catch (e) { setToast((e as Error).message); }
    finally { setBusy(false); }
  }
  async function checkOut() {
    if (!me) return;
    setBusy(true);
    try { await api.checkOut(code, me.id); setToast("Listo, ya no apareces en ninguna zona"); load(); }
    catch (e) { setToast((e as Error).message); }
    finally { setBusy(false); }
  }

  const err = meError ?? error;
  if (err) return <p className="subtitle center" style={{ marginTop: 80 }}>{err}. <a href={`#/e/${code}`}>Ir al evento</a></p>;
  if (!view) return <div style={{ display: "grid", placeItems: "center", height: "60vh" }}><span className="spinner" /></div>;

  const { zone, total, matching, people } = view;
  const presence = view.me?.presence ?? null;
  const here = presence?.zoneId === zone.id;
  const others = total - matching;

  return (
    <>
      <Nav
        left={<a className="nav-btn" href={`#/e/${code}`}><Chevron /> Evento</a>}
        title={zone.name}
      />
      <div className="eyebrow" style={{ marginTop: 18 }}>Zona · {view.event.name}</div>
      <div className="large-title">{zone.name}</div>
      {zone.hint && <p className="subtitle">{zone.hint}</p>}

      {!view.me ? (
        <div className="hero-card pop">
          <div className="tag">{total ? `${total} personas aquí ahora` : "Aún no hay nadie aquí"}</div>
          <h2>Crea tu perfil para ver con quién coincides aquí</h2>
          <p>Cuéntanos tres cosas tuyas y te enseñamos quién de esta zona tiene algo en común contigo.</p>
          <a className="btn" href={`#/e/${code}`} style={{ marginTop: 18 }}>Crear mi perfil</a>
        </div>
      ) : here && presence ? (
        <div className="hero-card zone-here pop">
          <div className="tag"><span className="zone-dot" /> Estás aquí hasta las {hhmm(presence.expiresAt)}</div>
          <h2>{matching ? `${matching === 1 ? "1 persona" : `${matching} personas`} de aquí ${matching === 1 ? "coincide" : "coinciden"} contigo` : "Aquí aún no hay nadie con quien coincidas"}</h2>
          <p>{matching ? "Búscalas por su foto. Si te mueves, acerca el móvil a la etiqueta de la siguiente zona." : "Vuelve en un rato o prueba en otra zona: la gente se mueve."}</p>
          <button className="btn secondary" onClick={checkOut} disabled={busy} style={{ marginTop: 18 }}>Me voy de aquí</button>
        </div>
      ) : (
        <div className="hero-card pop">
          <div className="tag">{total ? `${total} ${total === 1 ? "persona" : "personas"} aquí ahora` : "Aún no hay nadie aquí"}</div>
          <h2>{matching ? `${matching === 1 ? "1 persona" : `${matching} personas`} de aquí ${matching === 1 ? "coincide" : "coinciden"} contigo` : `¿Estás en ${zone.name}?`}</h2>
          <p>{presence ? "Ahora mismo te tenemos en otra zona. " : ""}Ficha aquí para ver quiénes son. Solo te ven quienes coinciden contigo y también están aquí, y se borra solo al rato.</p>
          <button className="btn" onClick={checkIn} disabled={busy} style={{ marginTop: 18 }}>{busy ? <span className="spinner" /> : "Estoy aquí"}</button>
        </div>
      )}

      {here && people.length > 0 && (
        <>
          <div className="section-header">Aquí ahora</div>
          <div className="people">
            {people.map((p, i) => (
              <a key={p.id} className="person pop" href={`#/e/${code}/${p.id}`} style={{ animationDelay: `${Math.min(i, 10) * 30}ms`, color: "inherit", textDecoration: "none" }}>
                <Avatar src={p.photo} name={p.name} size={64} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="person-name">{p.name}<span className="person-count">{p.common.length} EN COMÚN</span></div>
                  {p.common.slice(0, 2).map((c) => (
                    <div key={c.text} className="match-line"><CatIcon cat={c.category} size={15} /><span>{c.text}</span></div>
                  ))}
                </div>
              </a>
            ))}
          </div>
        </>
      )}
      {here && others > 0 && <p className="section-footer">Y {others} {others === 1 ? "persona más" : "personas más"} con {others === 1 ? "la" : "las"} que aún no coincides.</p>}
      {toast}
    </>
  );
}
