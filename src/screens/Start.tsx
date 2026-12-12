import { useState } from "react";
import { CATEGORIES, type Category, type EventInfo, type Fact } from "../lib/types";
import { Avatar, CatIcon, Nav } from "../components/ui";

/** Primera pantalla desde Luma: qué es, qué datos usa, quién los ve y que se pueden borrar. */
export function Welcome({ event, as, busy, onAccept, onLeave }: {
  event: EventInfo;
  as?: { name: string; photo: string };
  busy: boolean;
  onAccept: () => void;
  onLeave: () => void;
}) {
  return (
    <>
      <Nav left={<button className="nav-btn" onClick={onLeave}>Salir</button>} title="Coincide" />
      <div className="pop">
        <div className="eyebrow">{event.name}</div>
        <div className="large-title">Alguien aquí tiene algo <em>en común contigo.</em></div>
        <p className="subtitle">
          Coincide te propone personas del evento con las que compartes algo personal, usando solo lo que tú decidas contar
          (sitios, eventos, aficiones; nunca tu puesto ni tu empresa): los demás solo ven tu foto, tu nombre y una pista
          hasta que los dos aceptáis conoceros, y puedes borrar tus datos cuando quieras.
        </p>
        {as && (
          <div className="group">
            <div className="row">
              <Avatar src={as.photo} name={as.name} size={40} />
              <div className="row-main"><div className="row-title">{as.name}</div><div className="row-sub">Entras con tu cuenta de Luma</div></div>
            </div>
          </div>
        )}
      </div>
      <div className="pad-cta" />
      <div className="footer-cta fixed">
        <button className="btn" onClick={onAccept} disabled={busy}>{busy ? <><span className="spinner" /> Leyendo tu inscripción…</> : "Acepto y empiezo"}</button>
        <button className="btn plain" onClick={onLeave}>Ahora no</button>
      </div>
    </>
  );
}

/** "Esto es lo que usaremos": todo viene activado; la persona quita lo que no quiera con la X. Lo quitado se borra. */
export function Draft({ draft, onConfirm }: { draft: Fact[]; onConfirm: (keep: string[]) => Promise<void> }) {
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const kept = draft.filter((f) => !gone.has(f.id));
  const cats = (Object.keys(CATEGORIES) as Category[]).filter((c) => kept.some((f) => f.category === c));
  return (
    <>
      <Nav title="Esto es lo que usaremos" />
      <div className="pop">
        <div className="large-title">Esto es lo que usaremos</div>
        <p className="subtitle">{draft.every((f) => f.from === "prueba") ? "Es lo que marcaste en la prueba de la página del evento." : "Lo sacamos de lo que diste al inscribirte en el evento."} Quita lo que no quieras: se borra. Nadie lo ve hasta que los dos aceptáis conoceros.</p>
        {cats.map((c) => (
          <div key={c}>
            <div className="section-header"><CatIcon cat={c} size={14} /> {CATEGORIES[c].title}</div>
            <div className="group">
              {kept.filter((f) => f.category === c).map((f) => (
                <div className="row" key={f.id}>
                  <div className="row-main">
                    <div className="row-title">{f.label}{f.year ? <span className="muted"> · {f.year}</span> : null}</div>
                    {(f.detail || f.from) && <div className="row-sub">{[f.detail, f.from && `De tu ${f.from === "Inscripción" ? "inscripción" : f.from}`].filter(Boolean).join(" · ")}</div>}
                  </div>
                  <button className="del" aria-label={`Quitar ${f.label}`} onClick={() => setGone((s) => new Set(s).add(f.id))}>
                    <svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M2 2l8 8M10 2l-8 8" /></svg>
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
        {!kept.length && <p className="subtitle center">Has quitado todo. Puedes contarnos algo en el siguiente paso.</p>}
        {gone.size > 0 && <div style={{ padding: "12px 24px 0" }}><button className="btn plain" onClick={() => setGone(new Set())}>Deshacer</button></div>}
      </div>
      <div className="pad-cta" />
      <div className="footer-cta fixed">
        <button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await onConfirm(kept.map((f) => f.id)); } finally { setBusy(false); } }}>
          {busy ? <span className="spinner" /> : kept.length ? "Vale" : "Seguir"}
        </button>
      </div>
    </>
  );
}
