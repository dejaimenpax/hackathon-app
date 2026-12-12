import { useCallback, useState } from "react";
import { getPlugin } from "@/integrations/luma/plugin";
import { Avatar } from "@/ui/components";
import { CoincideBlock } from "./CoincideBlock";
import { CoincidePanel } from "./CoincidePanel";
import { COVER, TITLE } from "./constants";
import { Frame } from "./Frame";
import { useRoom } from "./room";

/* ---------- Asistente: página del evento ---------- */

function Cover() {
  const [broken, setBroken] = useState(false);
  return broken
    ? <div className="lu-cover lu-cover-fallback">Reinventing Networking</div>
    : <img className="lu-cover" src={COVER} alt="Portada del evento" onError={() => setBroken(true)} />;
}

export function LumaEvent() {
  const { attendees, me, error, load } = useRoom();
  const [open, setOpen] = useState<string | null>(null); // "" = lista, id = esa persona
  const plugin = getPlugin();
  const close = useCallback(() => { setOpen(null); load(); }, [load]);

  return (
    <Frame view="guest">
      <main className="lu-page">
        <div className="lu-cover-wrap"><Cover /></div>

        <div className="lu-main">
          <h1>{TITLE}</h1>
          <div className="lu-when">
            <div className="lu-cal"><i>DIC</i><b>11</b></div>
            <div><strong>viernes, 11 de diciembre</strong><span>18:00 - 13 dic, 18:00</span></div>
          </div>
          <div className="lu-when">
            <div className="lu-cal lu-pin">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.3" /></svg>
            </div>
            <div><strong>C/ de Aranjuez, 2</strong><span>Madrid, Comunidad de Madrid</span></div>
          </div>

          <section className="lu-card">
            <div className="lu-card-head">Tu inscripción</div>
            <div className="lu-card-body">
              <div className="lu-in">{me && <Avatar src={me.photo} name={me.name} size={36} />}<h3>Estás dentro</h3></div>
              <p>Tu plaza está confirmada. El evento termina el 13 de diciembre a las 18:00.</p>
            </div>
          </section>

          {plugin.active && plugin.block && <CoincideBlock attendees={attendees} me={me} error={error} onOpen={(id = "") => setOpen(id)} />}

          <section className="lu-about">
            <div className="lu-label">Acerca del evento</div>
            <h2>Un fin de semana para reinventar cómo nos conocemos</h2>
            <p>Hackathon de Claude Code en la oficina de Nova en Madrid. Cada equipo elige su enfoque y enseña un prototipo el domingo.</p>
            <h2>Agenda</h2>
            <ul>
              <li><b>Viernes 11.</b> Puertas a las 18:00, presentación del reto y formación de equipos.</li>
              <li><b>Sábado 12.</b> Día de trabajo con mentores.</li>
              <li><b>Domingo 13.</b> Demos a las 15:00 y cierre a las 17:00.</li>
            </ul>
          </section>
        </div>

        <aside className="lu-side">
          <div className="lu-label">Presentado por</div>
          <div className="lu-person"><span className="lu-dot" />Claude Community Events</div>
          <div className="lu-label">Organizado por</div>
          <div className="lu-person"><Avatar name="Geoffrey Rolin" size={24} />Geoffrey Rolin Jacquemyns</div>
          <div className="lu-person"><Avatar name="Eduardo García" size={24} />Eduardo García Garzón</div>
        </aside>
      </main>
      {open !== null && <CoincidePanel person={open} onClose={close} />}
    </Frame>
  );
}
