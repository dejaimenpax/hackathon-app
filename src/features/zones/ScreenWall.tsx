import { useEffect, useState } from "react";
import { api, type ScreenView } from "@/api/client";
import { eventJoinUrl } from "@/integrations/tags";
import { CatIcon, Logo } from "@/ui/components";
import { QrCode } from "@/ui/QrCode";
import { hhmm } from "./time";
import "./zones.css";

/**
 * Pantalla para proyectar en la sala: dónde hay gente, qué une a la sala y quedadas por tema.
 * Solo números y temas: nunca nombres ni fotos.
 */
export function ScreenWall({ code }: { code: string }) {
  const [view, setView] = useState<ScreenView | null>(null);
  const [error, setError] = useState(false);
  const [now, setNow] = useState(() => new Date().toISOString());

  useEffect(() => {
    const load = () => api.screen(code).then((v) => { setView(v); setError(false); }).catch(() => setError(true));
    load();
    const t = setInterval(() => { load(); setNow(new Date().toISOString()); }, 10000);
    return () => clearInterval(t);
  }, [code]);

  if (!view) return <div className="wall wall-empty">{error ? "No se puede conectar con Coincide. Reintentando…" : <span className="spinner" />}</div>;
  const max = Math.max(1, ...view.zones.map((z) => z.count));

  return (
    <div className="wall">
      <header className="wall-head">
        <span className="wall-brand"><Logo size={40} stroke="#fff" accent="#fff" /> Coincide</span>
        <span className="wall-event">{view.event.name}</span>
        <span className="wall-clock">{hhmm(now)}</span>
      </header>

      <div className="wall-grid">
        <section className="wall-stats">
          <div><b>{view.present}</b><span>personas fichadas en las zonas</span></div>
          <div><b>{view.pairs}</b><span>parejas con algo en común en la sala ahora</span></div>
          <div className="wall-zones">
            {view.zones.map((z) => (
              <div key={z.id}><span>{z.name}</span><i><u style={{ width: `${(z.count / max) * 100}%` }} /></i><b>{z.count}</b></div>
            ))}
          </div>
        </section>

        <section className="wall-meetups">
          <h2>Quedadas</h2>
          {view.meetups.length ? view.meetups.map((m) => (
            <div key={m.label} className="wall-meetup">
              <time>{hhmm(m.at)}</time>
              <div>
                <b><CatIcon cat={m.category} size={22} /> {m.label}</b>
                <span>{m.count} personas de la sala · {m.zone.name}</span>
              </div>
            </div>
          )) : <p>Cuando la sala se llene, aquí aparecerán quedadas por tema.</p>}
        </section>

        <section className="wall-side">
          <h2>Lo que más une a la sala</h2>
          <div className="wall-topics">
            {view.topics.map((t) => <span key={t.label}><CatIcon cat={t.category} size={16} /> {t.label} <b>{t.count}</b></span>)}
          </div>
          <div className="wall-join">
            <QrCode text={eventJoinUrl(code)} size={150} />
            <p><b>¿Aún no estás?</b> Escanea, cuenta tres cosas tuyas y acerca el móvil a las etiquetas de cada zona.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
