import { Logo, Nav, Venn, useToast } from "../components/ui";

export function Landing() {
  const [toast] = useToast();

  return (
    <>
      <Nav left={<span className="brand"><Logo size={30} /> Coincide</span>} />
      <div className="eyebrow" style={{ marginTop: 18 }}>Para organizadores de Luma</div>
      <div className="large-title">Lo que tenéis en común, <em>antes de saludar.</em></div>
      <p className="subtitle">
        Coincide se añade a tu evento de Luma y le dice a cada invitado a quién saludar: quién le puede abrir la puerta que busca y qué tienen en común para empezar a hablar.
      </p>

      <div className="hero-card pop">
        <Venn />
        <div className="tag">Evento de demo</div>
        <h2>Claude x Nova Hackathon</h2>
        <p>11–13 dic · Oficina de Nova, Madrid</p>
        <a href="#/luma" className="btn">Verlo en la página de Luma</a>
        <a href="#/luma/organizador" className="btn secondary" style={{ marginTop: 10 }}>Activarlo como organizador</a>
        <a href="#/demo" className="btn plain" style={{ marginTop: 4 }}>Modo demo</a>
      </div>

      <div className="section-header">Cómo funciona</div>
      <div className="group steps">
        {[
          ["01", "Lo activas en tu evento", "Tus invitados de Luma reciben el acceso al confirmar su plaza."],
          ["02", "Cada invitado cuenta qué busca", "En una conversación corta, por escrito o de viva voz. Elige qué comparte: su LinkedIn, sus respuestas, cosas personales."],
          ["03", "Se saludan con un motivo", "Ven foto, nombre, por qué les viene bien hablar y qué tienen en común. Confirman el encuentro con un código."],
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
