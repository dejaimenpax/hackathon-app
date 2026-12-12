import { useEffect, useState } from "react";
import { api } from "../api";
import { joinList, saveVisit, visit, type Visit } from "../lib/visit";
import type { Preview, PreviewKind } from "../lib/types";
import { CODE, type Host } from "./hosts";
import { By } from "./shared";

const TITLES: Record<PreviewKind, string> = { area: "Trabajan en", gusto: "Les gusta", vivido: "Han vivido en", evento: "Han estado en", viaje: "Han viajado a" };
const SKIN = { luma: ["lu-card", "lu-btn"], eventbrite: ["eb-block", "eb-btn"], meetup: ["mu-block", "mu-btn"] } as const;

/** Alguien mira el evento sin haberse apuntado (#/{plataforma}/antes). Null en el resto de vistas. */
export function useVisit() {
  const [v, setV] = useState<Visit>(visit);
  const set = (p: Partial<Visit>) => setV((x) => { const n = { ...x, ...p }; saveVisit(n); return n; });
  if (!/^#\/\w+\/antes$/.test(location.hash)) return null;
  return { ...v, set, join: () => { set({ joined: true }); window.scrollTo({ top: 0, behavior: "smooth" }); } };
}
export type VisitState = NonNullable<ReturnType<typeof useVisit>>;

/** Cuánta gente de la sala comparte algo contigo. Solo recuentos: los nombres llegan al apuntarse y dar permiso. */
export function Before({ host, v }: { host: Host; v: VisitState }) {
  const [room, setRoom] = useState<Preview | null>(null);
  const [failed, setFailed] = useState(false);
  const [hit, setHit] = useState({ atLeast: 0, twice: 0 });
  const [card, btn] = SKIN[host.id];
  const { picks, joined } = v;
  const kept = picks.filter((p) => p.kind !== "area").map((p) => p.label); // el sector solo sirve para contar
  const keys = picks.map((p) => p.key).join("|");

  useEffect(() => { api.preview(CODE).then(setRoom).catch(() => setFailed(true)); }, []);
  useEffect(() => {
    let live = true;
    if (!keys) { setHit({ atLeast: 0, twice: 0 }); return; }
    api.previewMatch(CODE, keys.split("|")).then((r) => { if (live) setHit(r); }).catch(() => {});
    return () => { live = false; };
  }, [keys]);

  if (failed) return null; // la página del evento sigue igual
  if (!room) return <section className={`${card} before`} aria-busy="true" style={{ minHeight: 420 }} />;
  const toggle = (t: Preview["topics"][number]) => v.set({ picks: picks.some((p) => p.key === t.key) ? picks.filter((p) => p.key !== t.key) : [...picks, { key: t.key, kind: t.kind, label: t.label }] });
  const lit = picks.length ? Math.min(hit.atLeast, room.people) : 0;

  const body = (
    <>
      <div className="before-sum" aria-live="polite">
        <h3>{lit ? `Al menos ${lit} de las ${room.people} personas que van tienen algo en común contigo` : `${room.people} personas ya van. ¿Qué tienes en común con ellas?`}</h3>
        {lit > 0 && hit.twice > 0 && <p>Y al menos {hit.twice} coinciden contigo en dos cosas o más.</p>}
        {!lit && <p>Marca lo que también va contigo y mira cuánta gente lo comparte.</p>}
      </div>
      <div className="before-dots" aria-hidden>{Array.from({ length: room.people }, (_, i) => <i key={i} className={i < lit ? "on" : ""} style={{ transitionDelay: `${(i % 20) * 12}ms` }} />)}</div>
      {joined ? (
        <div className="before-end">
          <p>{kept.length ? `Lo que has marcado (${joinList(kept)}) ya irá en tu perfil. ` : ""}Cuéntanos un poco más y te enseñamos quiénes son. Tú decides qué compartes.</p>
          <a className={btn} href={`#/${host.id}/onboarding`}>Ver quiénes son</a>
        </div>
      ) : (
        <>
          {(Object.keys(TITLES) as PreviewKind[]).map((k) => {
            const rows = room.topics.filter((t) => t.kind === k);
            return rows.length > 0 && (
              <div key={k} className="before-row" role="group" aria-label={TITLES[k]}>
                <b>{TITLES[k]}</b>
                <div>{rows.map((t) => { const on = picks.some((p) => p.key === t.key); return <button key={t.key} aria-pressed={on} aria-label={`${t.label}, ${t.n} personas`} onClick={() => toggle(t)}>{t.label}<em>{t.n}</em></button>; })}</div>
              </div>
            );
          })}
          <div className="before-end">
            <button className={btn} onClick={v.join}>{lit ? "Apuntarme y ver quiénes son" : "Apuntarme"}</button>
            <small>Aquí solo hay recuentos, sin nombres ni cargos. Lo que marcas se queda en tu navegador hasta que te apuntes.</small>
          </div>
        </>
      )}
    </>
  );
  return host.id === "luma"
    ? <section className={`${card} before`}><div className="lu-card-head lu-between"><span>Quién va</span><By /></div><div className="lu-card-body">{body}</div></section>
    : <section className={`${card} before`}><div className="lu-between"><h2>Quién va</h2><By /></div>{body}</section>;
}
