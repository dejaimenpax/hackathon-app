import { useEffect, useMemo, useState } from "react";
import { api } from "@/api/client";
import { Logo, Switch } from "@/ui/components";
import { matchFacts } from "@shared/matching";
import { getPlugin, setPlugin, type PluginState } from "@/integrations/plugin";
import type { Attendee } from "@shared/domain";
import { CODE, TITLE, type Host } from "./hosts";
import { Frame } from "./shared";

const SYNC = ["Leyendo la lista de invitados", "Escuchando nuevas inscripciones", "Publicando el bloque en tu evento"];

export function Organizer({ host }: { host: Host }) {
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => { api.event(CODE).then((r) => setAttendees(r.attendees)).catch(() => setError(true)); }, []);
  const [plugin, set] = useState<PluginState>(() => getPlugin(host.id));
  const [step, setStep] = useState(-1);
  const [copied, setCopied] = useState(false);
  const update = (p: Partial<PluginState>) => { const n = { ...getPlugin(host.id), ...p }; setPlugin(host.id, n); set(n); };
  const link = `${location.origin}/#/e/${CODE}`;

  useEffect(() => {
    if (step < 0) return;
    const t = setTimeout(() => {
      if (step < SYNC.length - 1) setStep(step + 1);
      else { setStep(-1); update({ active: true, block: true }); }
    }, 800);
    return () => clearTimeout(t);
  }, [step]);

  const room = useMemo(() => {
    let pairs = 0;
    const withMatch = new Set<string>();
    const topics = new Map<string, Set<string>>();
    attendees.forEach((a, i) => attendees.slice(i + 1).forEach((b) => {
      const ms = matchFacts(a.facts, b);
      if (!ms.length) return;
      pairs++; withMatch.add(a.id).add(b.id);
      ms.forEach((m) => {
        const k = m.theirs.label;
        if (!topics.has(k)) topics.set(k, new Set());
        topics.get(k)!.add(a.id).add(b.id);
      });
    }));
    const top = [...topics].map(([label, ids]) => ({ label, n: ids.size })).sort((x, y) => y.n - x.n).slice(0, 5);
    return { pairs, withMatch: withMatch.size, top };
  }, [attendees]);

  const copy = () => navigator.clipboard.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => {});

  return (
    <Frame host={host} view="host">
      <header className="lu-nav"><span className={`wm wm-${host.id}`}>{host.wordmark}</span></header>
      <main className="lu-host">
        <h1>{TITLE}</h1>
        <div className="lu-tabs">
          {host.tabs.map((t) => (
            <span key={t} className={t === "Coincide" ? "on" : ""} aria-current={t === "Coincide" ? "page" : undefined}>{t}</span>
          ))}
        </div>

        {!plugin.active ? (
          <section className="lu-card lu-install">
            <Logo size={64} />
            <h2>Que tus invitados sepan a quién saludar</h2>
            <p>Coincide enseña a cada asistente con quién comparte conciertos, ciudades o aficiones. Aparece dentro de la página de tu evento.</p>
            {step < 0
              ? <button className="lu-btn" onClick={() => setStep(0)}>Activar en este evento</button>
              : <ul className="lu-sync" aria-live="polite">{SYNC.map((s, i) => <li key={s} className={i < step ? "done" : i === step ? "now" : ""}>{s}</li>)}</ul>}
          </section>
        ) : (
          <>
            <section className="lu-section">
              <div className="lu-between"><h2>Tu sala</h2><a href={`#/${host.id}`}>Ver en la página del evento</a></div>
              {error ? <p>No se han podido cargar los datos. Recarga la página.</p> : (
                <>
                  <div className="lu-stats">
                    <div><b>{attendees.length}</b><span>asistentes en Coincide</span></div>
                    <div><b>{room.withMatch}</b><span>tienen algo en común con alguien</span></div>
                    <div><b>{room.pairs}</b><span>parejas con tema de conversación</span></div>
                  </div>
                  {room.top.length > 0 && (
                    <div className="lu-card lu-top">
                      <div className="lu-card-head">Lo que más une a tu sala</div>
                      {room.top.map((t) => (
                        <div key={t.label}><span>{t.label}</span><i><u style={{ width: `${(t.n / room.top[0].n) * 100}%` }} /></i><b>{t.n}</b></div>
                      ))}
                    </div>
                  )}
                  <p className="lu-note">Solo ves datos agregados. Cada asistente elige qué comparte y con quién coincide lo ve él, no tú.</p>
                </>
              )}
            </section>

            <section className="lu-section">
              <h2>Dónde aparece</h2>
              <div className="lu-card lu-settings">
                <Setting title="Bloque en la página del evento" sub="Lo ven los invitados con plaza confirmada." on={plugin.block} onChange={(block) => update({ block })} />
                <Setting title="Chat para encontrar gente" sub="El asistente escribe a quién busca y Coincide le propone personas." on={plugin.chat} onChange={(chat) => update({ chat })} />
                <Setting title={host.message} sub="Cada invitado rellena su perfil antes de llegar." on={plugin.email} onChange={(email) => update({ email })} />
              </div>
              {plugin.email && (
                <div className="lu-email">
                  <small>Vista previa</small>
                  <b>Tu plaza está confirmada</b>
                  <p>Antes de venir, cuenta tres cosas tuyas y te diremos con quién coincides en la sala.</p>
                  <a className="lu-btn" href={`#/${host.id}/onboarding`}>Crear mi perfil</a>
                </div>
              )}
            </section>

            <section className="lu-section">
              <h2>Enlace directo</h2>
              <p>Pégalo en la descripción del evento o en un mensaje a tus invitados.</p>
              <div className="lu-link"><code>{link}</code><button onClick={copy}>{copied ? "Copiado" : "Copiar"}</button></div>
              <button className="lu-off" onClick={() => update({ active: false })}>Desactivar Coincide en este evento</button>
            </section>
          </>
        )}
      </main>
    </Frame>
  );
}

function Setting({ title, sub, on, onChange }: { title: string; sub: string; on: boolean; onChange: (v: boolean) => void }) {
  return <div><div><b>{title}</b><span>{sub}</span></div><Switch on={on} onChange={onChange} label={title} /></div>;
}
