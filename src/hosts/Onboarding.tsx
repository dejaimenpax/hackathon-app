import { HostLogo } from "./HostLogo";
import { useEffect, useState } from "react";
import { api, local } from "../api";
import { TalkChat, type TalkMsg } from "../components/TalkChat";
import { Completeness } from "../components/Completeness";
import { FactRow, tag } from "../components/FactRow";
import { CatIcon, Logo, Switch } from "../components/ui";
import { ALL, hello, offFacets, SHARE, type Share } from "../lib/share";
import { joinList, saveVisit, visitFacts } from "../lib/visit";
import type { Attendee, Fact } from "../lib/types";
import { CODE, type Host } from "./hosts";
import { Frame } from "./shared";

interface State { step: "permiso" | "chat" | "resumen"; keep: boolean; find: boolean; share: Share; msgs: TalkMsg[]; facts: Fact[]; skipped: string[] }

// Se conserva al cambiar de vista en la maqueta, hasta guardar o empezar de nuevo.
const KEY = "coincide:onboarding";
const EMPTY: State = { step: "permiso", keep: false, find: true, share: ALL, msgs: [], facts: [], skipped: [] };
const saved = (): State => {
  try {
    const s: State = { ...EMPTY, ...JSON.parse(sessionStorage.getItem(KEY) ?? "{}") };
    return { ...s, msgs: s.msgs.map((m) => ({ ...m, fresh: false })) };
  } catch { return EMPTY; }
};

export function Onboarding({ host }: { host: Host }) {
  const [s, setS] = useState<State>(saved);
  const [me, setMe] = useState<Attendee | null>(null);
  const [loadError, setLoadError] = useState(false);
  const patch = (p: Partial<State>) => setS((x) => ({ ...x, ...p }));

  useEffect(() => { sessionStorage.setItem(KEY, JSON.stringify(s)); }, [s]);
  // La persona ya está inscrita en la plataforma: de ahí sale su nombre.
  useEffect(() => {
    api.event(CODE).then(({ attendees }) => setMe(attendees.find((a) => a.demoMe) ?? null)).catch(() => setLoadError(true));
  }, []);

  if (loadError) return <Frame host={host} view="onboarding"><main className="ob"><p>No se ha podido cargar tu inscripción. Recarga la página.</p></main></Frame>;
  if (!me) return <Frame host={host} view="onboarding"><main className="ob" aria-busy="true" /></Frame>;
  const first = me.name.split(" ")[0];

  const start = () => {
    // Lo que marcó antes de apuntarse entra ya en el perfil, si lo permite.
    const off = offFacets(s.share), facts = visitFacts().filter((f) => !off.includes(f.category));
    saveVisit({ joined: true, picks: [] });
    const hi = hello(first, s.share);
    patch({
      step: "chat",
      msgs: [{ role: "assistant", fresh: true, content: facts.length ? hi.replace(/^(Hola, [^.]+\.)/, `$1 Ya tengo apuntado lo que marcaste: ${joinList(facts.map((f) => f.label))}.`).replace("Cuéntame un poco de ti", "Cuéntame algo más") : hi }],
      facts, skipped: off,
    });
  };

  return (
    <Frame host={host} view="onboarding">
      {s.step === "permiso" && <Consent host={host} me={me} s={s} patch={patch} onAccept={start} />}
      {s.step === "chat" && (
        <TalkChat msgs={s.msgs} setMsgs={(f) => setS((x) => ({ ...x, msgs: f(x.msgs) }))} canFinish={s.facts.length > 0} endLabel="Ver mi perfil"
          ask={(history) => api.onboard(CODE, { name: me.name, history, facts: s.facts, skipped: s.skipped, off: offFacets(s.share) })} canSkip
          onReply={(r) => {
            const had = new Set(s.facts.map((f) => f.id));
            patch({ facts: r.facts, skipped: r.skipped });
            return r.facts.filter((f) => !had.has(f.id)).map(tag);
          }}
          left={<span className="brand" style={{ fontSize: 17 }}><Logo size={26} /> Coincide</span>}
          top={<Completeness id="onboarding" facts={s.facts} skipped={s.skipped} />}
          right={<button onClick={() => setS(EMPTY)}>Reiniciar</button>}
          onFinish={() => patch({ step: "resumen" })} />
      )}
      {s.step === "resumen" && <Summary host={host} me={me} s={s} patch={patch} onReset={() => setS(EMPTY)} />}
    </Frame>
  );
}

/* ---------- 1. Permiso ---------- */

function Consent({ host, me, s, patch, onAccept }: { host: Host; me: Attendee; s: State; patch: (p: Partial<State>) => void; onAccept: () => void }) {
  const [restored, setRestored] = useState(false);
  const any = SHARE.some((g) => s.share[g.k]);
  return (
    <main className="ob ob-consent pop">
      <div className="ob-link" aria-hidden><HostLogo id={host.id} /><i /><Logo size={46} /></div>
      <h1>{me.name.split(" ")[0]}, tú decides qué compartes</h1>
      <p>Coincide te enseña con quién tienes algo en común en este evento. Lo que apagues no te lo preguntamos ni lo ve nadie.</p>

      <div className="ob-perms">
        <section>
          <CatIcon cat="evento" size={22} />
          <div><h2>Tu inscripción en {host.name}</h2><p>{host.shares} Los demás siempre ven tu nombre y tu foto, para encontrarte en la sala.</p></div>
          <small>Siempre</small>
        </section>
        {SHARE.map((g) => (
          <section key={g.k} className={s.share[g.k] ? "" : "off"}>
            <CatIcon cat={g.icon} size={22} />
            <div><h2>{g.title}</h2><p>{g.sub}</p></div>
            <Switch on={s.share[g.k]} onChange={(v) => patch({ share: { ...s.share, [g.k]: v } })} label={g.title} />
          </section>
        ))}
        <section className={s.find ? "" : "off"}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.3" /></svg>
          <div><h2>Que te busquen en la sala</h2><p>Quien coincide contigo puede avisarte para quedar. Solo sabe dónde estás si aceptas y se lo dices.</p></div>
          <Switch on={s.find} onChange={(find) => patch({ find })} label="Que te busquen en la sala" />
        </section>
        <section className={s.keep ? "" : "off"}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 11a8 8 0 0 1 14-5l2 2M20 4v4h-4M20 13a8 8 0 0 1-14 5l-2-2M4 20v-4h4" /></svg>
          <div><h2>Guardarlo en Coincide</h2><p>Para tus próximos eventos, sin tener que repetirlo. Es opcional.</p></div>
          <Switch on={s.keep} onChange={(keep) => patch({ keep })} label="Guardar mi perfil en Coincide" />
        </section>
      </div>
      <p className="ob-small">{any ? "Al final revisas cada cosa antes de que la vea nadie, y después puedes ocultarla desde tu perfil." : "Enciende al menos una cosa para que podamos buscar coincidencias."}</p>

      <button className="btn" disabled={!any} onClick={onAccept}>Permitir y empezar</button>
      <a className="btn plain" href={`#/${host.id}`}>Ahora no</a>
      <p className="ob-small">Vas a hablar con una IA: Claude, de Anthropic, lee tus respuestas para crear el perfil. Si hablas por el micrófono, tu navegador convierte el audio en texto y Coincide no guarda la grabación. Nadie de la sala ve nada hasta que tú lo apruebes al final.</p>
      <button className="ob-restore" disabled={restored} onClick={() => api.restoreDemoMe(CODE).then((a) => { local.setMe(CODE, a); setRestored(true); }).catch(() => {})}>
        {restored ? "Perfil de demo restaurado" : "Maqueta: restaurar el perfil de demo"}
      </button>
    </main>
  );
}

/* ---------- 3. Resumen ---------- */

function Summary({ host, me, s, patch, onReset }: { host: Host; me: Attendee; s: State; patch: (p: Partial<State>) => void; onReset: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fun = s.facts.filter((f) => f.fun);
  const rest = s.facts.filter((f) => !f.fun);
  const toggle = (id: string) => patch({ facts: s.facts.map((f) => (f.id === id ? { ...f, visible: !f.visible } : f)) });
  const remove = (id: string) => patch({ facts: s.facts.filter((f) => f.id !== id) });

  async function save() {
    setSaving(true); setError("");
    try {
      const mine = await api.saveMe(CODE, me.id, { name: me.name, photo: me.photo, facts: s.facts, noFind: !s.find, consent: { coincide: true, host: host.id, keep: s.keep, share: s.share, at: new Date().toISOString() } });
      local.setMe(CODE, mine); local.setSkipped(CODE, s.skipped);
      sessionStorage.removeItem(KEY); // se sale de la pantalla: la próxima vez empieza de cero
      location.hash = `#/${host.id}`;
    } catch (e) { setError((e as Error).message); setSaving(false); }
  }

  const row = (f: Fact) => <FactRow key={f.id} f={f} onToggle={() => toggle(f.id)} onRemove={() => remove(f.id)} />;

  return (
    <main className="ob ob-summary pop">
      <h1>Esto es lo que he entendido de ti</h1>
      <p>Apaga lo que no quieras enseñar o bórralo. Los asistentes solo verán lo que dejes encendido.</p>
      <Completeness id="onboarding" facts={s.facts} skipped={s.skipped} />
      {fun.length > 0 && <><h2>{fun.length === 1 ? "Tu fun fact" : "Tus fun facts"}</h2><div className="ob-fun">{fun.map(row)}</div></>}
      {rest.length > 0 && <><h2>{fun.length ? "Y además" : "Tu perfil"}</h2><div>{rest.map(row)}</div></>}
      {!s.facts.length && <p>No hay nada en tu perfil todavía. Vuelve al chat y cuéntame algo.</p>}
      {error && <div className="ob-error" role="alert">{error}</div>}
      <div className="ob-actions">
        <button className="btn" disabled={saving || !s.facts.length} onClick={save}>{saving ? <span className="spinner" /> : "Guardar y ver con quién coincido"}</button>
        <button className="btn secondary" onClick={() => patch({ step: "chat" })}>Contar algo más</button>
        <button className="btn plain" onClick={onReset}>Reiniciar</button>
      </div>
    </main>
  );
}
