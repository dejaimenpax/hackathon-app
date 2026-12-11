import { Logo, Nav, Venn, useToast } from "../components/ui";

export function Landing() {
  const [toast] = useToast();

  return (
    <>
      <Nav left={<span className="brand"><Logo size={30} /> Coincide</span>} />
      <div className="eyebrow" style={{ marginTop: 18 }}>Networking para eventos</div>
      <div className="large-title">Lo que tenéis en común, <em>antes de saludar.</em></div>
      <p className="subtitle">
        En cada evento hay alguien que estuvo en tu mismo concierto, vivió en tu ciudad o juega a lo mismo que tú. Coincide te lo enseña, con cara y nombre.
      </p>

      <div className="hero-card pop">
        <Venn />
        <div className="tag">Evento de demo</div>
        <h2>Claude x Nova Hackathon</h2>
        <p>11–13 dic · Oficina de Nova, Madrid</p>
        <a href="#/e/nova-claude" className="btn">Entrar al evento</a>
      </div>

      <div className="section-header">Cómo funciona</div>
      <div className="group steps">
        {[
          ["01", "Cuentas cosas tuyas", "Dónde has vivido, a qué eventos has ido, tus aficiones. Nada de cargos."],
          ["02", "Ves quién coincide contigo", "Foto y nombre de cada asistente, con lo que compartís."],
          ["03", "Vas a saludar", "Con un motivo concreto para empezar a hablar."],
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
