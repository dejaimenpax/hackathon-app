import { useMemo } from "react";
import type { Attendee } from "@shared/domain";
import { rankAttendees } from "@shared/matching";
import { Avatar, CatIcon, Logo } from "@/ui/components";

/** Bloque de Coincide dentro de la página del evento de Luma. */
export function CoincideBlock({ attendees, me, error, onOpen }: { attendees: Attendee[]; me: Attendee | null; error: boolean; onOpen: (id?: string) => void }) {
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
            <button className="lu-btn" onClick={() => onOpen()}>{me ? "Ver quién viene" : "Empezar"}</button>
          </>
        )}
      </div>
    </section>
  );
}
