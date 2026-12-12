import { Avatar } from "../components/ui";
import { Before, useVisit } from "./Before";
import { HOSTS, TITLE } from "./hosts";
import { About, By, Cover, Frame, HostReminder, useEmbed } from "./shared";

const host = HOSTS.meetup;

// Meetup: la gente ya mira la lista de asistentes, así que Coincide la ordena por lo que tenéis en común.
export function MeetupEvent() {
  const c = useEmbed(host);
  const v = useVisit();
  return (
    <Frame host={host} view="guest">
      <main className="mu-page">
        <div className="mu-title">
          <h1>{TITLE}</h1>
          <div className="mu-org"><Avatar name="Geoffrey Rolin" size={40} /><span>Organizado por <b>Geoffrey R.</b><br /><b>Claude Community Events</b></span></div>
        </div>
        <aside className="mu-side">
          <Cover />
          <div className="mu-info">
            <div><CalIcon /><span><b>vie, 11 dic 2026 · 18:00</b><br />hasta el dom, 13 dic · 18:00 CET</span></div>
            <div><PinIcon /><span><b>Oficina de Nova</b><br />C/ de Aranjuez, 2, Madrid</span></div>
          </div>
        </aside>
        <div className="mu-main">
          {c.show && (v ? <Before host={host} v={v} /> : <Block {...c} />)}
          <About />
        </div>
      </main>
      <div className="mu-bar"><div><b>{v && !v.joined ? "Gratis" : "Vas a ir"}</b><span>vie, 11 dic · 18:00</span></div>{v && !v.joined ? <button className="mu-btn" onClick={v.join}>Asistir</button> : <i>Gratis</i>}</div>
      {c.panel}
    </Frame>
  );
}

function Block({ m, open }: Pick<ReturnType<typeof useEmbed>, "m" | "open">) {
  if (m.status === "loading") return <section className="mu-block mu-skeleton" aria-busy="true" />;
  const data = m.status === "ready" ? m.data : null;
  return (
    <section className="mu-block">
      <div className="lu-between"><h2>Asistentes con los que coincides{data?.total ? ` (${data.total})` : ""}</h2><By /></div>
      <HostReminder m={m} open={open} />
      {data?.total ? (
        <>
          <ul>
            {data.people.slice(0, 6).map((p) => (
              <li key={p.id}><button onClick={() => open(p.id)}>
                <Avatar src={p.photo} name={p.name} size={64} />
                <b>{p.name}</b>
                <span>{p.common.length} en común</span>
              </button></li>
            ))}
          </ul>
          <div className="mu-first">
            <p><b>Empieza por {data.people[0].name}</b>{data.people[0].common[0].text}.</p>
            <button className="mu-btn" onClick={() => open()}>Ver todos</button>
          </div>
        </>
      ) : (
        <div className="mu-first">
          <p>Cuenta algo de ti y verás con qué asistentes tienes algo en común.</p>
          <a className="mu-btn" href="#/meetup/onboarding">Empezar</a>
        </div>
      )}
    </section>
  );
}

const icon = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const CalIcon = () => <svg {...icon}><rect x="4" y="5.5" width="16" height="14.5" rx="3" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></svg>;
const PinIcon = () => <svg {...icon}><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.3" /></svg>;
