import { Avatar } from "../components/ui";
import { COVER, HOSTS, TITLE } from "./hosts";
import { About, By, Cover, Frame, useEmbed } from "./shared";

const host = HOSTS.eventbrite;

// Eventbrite: la entrada manda, así que Coincide va como una sección más de la ficha, con tarjetas.
export function EventbriteEvent() {
  const c = useEmbed(host);
  return (
    <Frame host={host} view="guest" api={c.m}>
      <header className="eb-nav"><span className="wm wm-eventbrite">eventbrite</span></header>
      <main className="eb-page">
        <div className="eb-hero"><div style={{ backgroundImage: `url("${COVER}")` }} /><Cover /></div>
        <div className="eb-cols">
          <div className="eb-main">
            <time>viernes, 11 de diciembre</time>
            <h1>{TITLE}</h1>
            <div className="eb-org"><span className="lu-dot" /><span>Por <b>Claude Community Events</b></span></div>
            {c.show && <Block {...c} />}
            <h2>Fecha y hora</h2>
            <p>vie, 11 dic 2026 18:00 - dom, 13 dic 2026 18:00 CET</p>
            <h2>Ubicación</h2>
            <p><b>Oficina de Nova</b><br />C/ de Aranjuez, 2, 28039 Madrid</p>
            <About />
          </div>
          <aside className="eb-ticket">
            <small>Tu pedido</small>
            <b>1 entrada, gratis</b>
            <p>vie, 11 dic · 18:00</p>
            <span>Tienes plaza para este evento</span>
          </aside>
        </div>
      </main>
      {c.panel}
    </Frame>
  );
}

function Block({ m, open }: Pick<ReturnType<typeof useEmbed>, "m" | "open">) {
  if (m.status === "loading") return <section className="eb-block eb-skeleton" aria-busy="true" />;
  const data = m.status === "ready" ? m.data : null;
  return (
    <section className="eb-block">
      <div className="lu-between"><h2>Conoce a quien viene</h2><By /></div>
      {data?.total ? (
        <>
          <p>{data.total === 1 ? "Tienes algo en común con 1 asistente." : `Tienes algo en común con ${data.total} asistentes.`}</p>
          <div className="eb-cards">
            {data.people.slice(0, 3).map((p) => (
              <button key={p.id} onClick={() => open(p.id)}>
                <Avatar src={p.photo} name={p.name} size={72} />
                <b>{p.name}</b>
                <span>{p.common[0].text}</span>
                {p.common.length > 1 && <small>y {p.common.length - 1} más en común</small>}
              </button>
            ))}
          </div>
          <button className="eb-btn" onClick={() => open()}>Ver todos</button>
        </>
      ) : (
        <>
          <p>Cuenta dónde has vivido, a qué eventos has ido o qué te gusta y verás con qué asistentes coincides.</p>
          <a className="eb-btn" href="#/eventbrite/onboarding">Empezar</a>
        </>
      )}
    </section>
  );
}
