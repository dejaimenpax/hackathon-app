import { Logo, Nav, Venn, useToast } from "../components/ui";

export function Landing() {
  const [toast] = useToast();

  return (
    <>
      <Nav left={<span className="brand"><Logo size={30} /> Coincide</span>} />
      <div className="eyebrow" style={{ marginTop: 18 }}>Para organizadores de eventos</div>
      <div className="large-title">Lo que tenéis en común, <em>antes de saludar.</em></div>
      <p className="subtitle">
        Coincide se añade a tu evento de Luma, Eventbrite o Meetup y enseña a cada invitado quién estuvo en su mismo concierto, vivió en su ciudad o juega a lo mismo que él.
      </p>

      <div className="hero-card pop">
        <Venn />
        <div className="tag">Evento de demo</div>
        <h2>Claude x Nova Hackathon</h2>
        <p>11–13 dic · Oficina de Nova, Madrid</p>
        <a href="#/demo" className="btn">Elegir un escenario</a>
        <a href="#/luma" className="btn secondary" style={{ marginTop: 10 }}>Verlo en Luma</a>
        <a href="#/eventbrite" className="btn secondary" style={{ marginTop: 10 }}>Verlo en Eventbrite</a>
        <a href="#/meetup" className="btn secondary" style={{ marginTop: 10 }}>Verlo en Meetup</a>
        <a href="#/luma/organizador" className="btn plain">Activarlo como organizador</a>
      </div>

      <div className="section-header">Cómo funciona</div>
      <div className="group steps">
        {[
          ["01", "Lo activas en tu evento", "Tus invitados reciben el acceso al confirmar su plaza."],
          ["02", "Cada invitado cuenta cosas suyas", "Dónde ha vivido, a qué eventos ha ido, sus aficiones. Nada de cargos."],
          ["03", "Se saludan con un motivo", "Ven foto, nombre y lo que comparten, en la misma página del evento."],
        ].map(([n, t, s]) => (
          <div className="row" key={t}>
            <div className="row-emoji">{n}</div>
            <div className="row-main"><div className="row-title">{t}</div><div className="row-sub">{s}</div></div>
          </div>
        ))}
      </div>

      {toast}
    </>
  );
}
