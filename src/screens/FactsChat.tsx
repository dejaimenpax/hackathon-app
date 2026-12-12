import { useEffect, useState } from "react";
import { api, local } from "../api";
import { Completeness } from "../components/Completeness";
import { FactRow, tag } from "../components/FactRow";
import { TalkChat, type TalkMsg } from "../components/TalkChat";
import { completeness } from "../lib/complete";
import type { Fact } from "../lib/types";

interface State { step: "chat" | "lista"; msgs: TalkMsg[]; facts: Fact[]; skipped: string[] }
const MORE = "Dime, ¿qué más cambio?";
const same = (a: Fact, b: Fact) => a.visible === b.visible && tag(a) === tag(b) && (a.detail ?? "") === (b.detail ?? "");

/** Qué ha cambiado en un turno, para enseñarlo en el chat. */
const changes = (prev: Fact[], next: Fact[]) => {
  const old = new Map(prev.map((f) => [f.id, f])), now = new Set(next.map((f) => f.id));
  return [
    ...next.filter((f) => !old.has(f.id) || !same(old.get(f.id)!, f)).map((f) => {
      const was = old.get(f.id);
      return was && was.visible !== f.visible ? `${tag(f)} (${f.visible ? "visible" : "oculto"})` : tag(f);
    }),
    ...prev.filter((f) => !now.has(f.id)).map((f) => `${tag(f)} (quitado)`),
  ];
};

/** Editar tus facts hablando con la IA. Nada cambia en la sala hasta que lo guardas. */
export function FactsChat({ code, fill }: { code: string; fill?: boolean }) {
  const [me] = useState(() => local.getMe(code));
  const KEY = `coincide:facts:${code}`;
  const back = `#/e/${code}/perfil`;
  const [s, setS] = useState<State | null>(() => {
    if (!me) return null;
    try {
      const saved: State | null = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
      if (saved) return { ...saved, skipped: saved.skipped ?? [], msgs: saved.msgs.map((m) => ({ ...m, fresh: false })) };
    } catch { /* empieza de cero */ }
    const skipped = local.getSkipped(code);
    const ask = fill && completeness(me.facts, skipped).missing[0];
    return { step: "chat", skipped, facts: me.facts, msgs: [{ role: "assistant", fresh: true, content: ask ? `Vamos a completar tu perfil. ${ask.ask}` : "¿Qué quieres cambiar de tus facts? Puedo añadir, corregir, quitar u ocultar lo que me digas." }] };
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { if (!me) location.hash = `/e/${code}`; }, [code, me]);
  useEffect(() => { if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); }, [KEY, s]);
  if (!me || !s) return null;

  const patch = (x: Partial<State>) => setS((c) => c && { ...c, ...x });
  const leave = () => { sessionStorage.removeItem(KEY); setS(null); location.hash = back; };

  async function save() {
    if (!me || !s) return;
    setSaving(true); setError("");
    try { local.setMe(code, await api.saveMe(code, me.id, { name: me.name, photo: me.photo, facts: s.facts })); local.setSkipped(code, s.skipped); leave(); }
    catch (e) { setError((e as Error).message); setSaving(false); }
  }

  if (s.step === "chat") return (
    <TalkChat msgs={s.msgs} setMsgs={(f) => setS((c) => c && { ...c, msgs: f(c.msgs) })} canFinish canSkip={fill} endLabel="Revisar y guardar" addedLabel="Cambios"
      ask={(history) => api.onboard(code, { name: me.name, history, facts: s.facts, skipped: s.skipped, edit: fill ? "fill" : true })}
      onReply={(r) => { patch({ facts: r.facts, skipped: r.skipped }); return changes(s.facts, r.facts); }}
      top={<Completeness id={code} facts={s.facts} skipped={s.skipped} />}
      left={<button className="text-link" onClick={leave}>Cancelar</button>}
      notice="Claude, de Anthropic, lee lo que escribas para cambiar tus facts. Nadie ve los cambios hasta que los guardes."
      onFinish={() => patch({ step: "lista" })} />
  );

  return (
    <main className="ob ob-summary pop">
      <h1>Así quedan tus facts</h1>
      <p>Los asistentes solo ven los que dejes encendidos.</p>
      <Completeness id={code} facts={s.facts} skipped={s.skipped} />
      <div>{s.facts.map((f) => (
        <FactRow key={f.id} f={f} onToggle={() => patch({ facts: s.facts.map((x) => (x.id === f.id ? { ...x, visible: !x.visible } : x)) })} onRemove={() => patch({ facts: s.facts.filter((x) => x.id !== f.id) })} />
      ))}</div>
      {!s.facts.length && <p>No queda ninguno. Cuéntame algo para poder encontrar coincidencias.</p>}
      {error && <div className="ob-error" role="alert">{error}</div>}
      <div className="ob-actions">
        <button className="btn" disabled={saving || !s.facts.length} onClick={save}>{saving ? <span className="spinner" /> : "Guardar"}</button>
        <button className="btn secondary" onClick={() => patch({ step: "chat", msgs: s.msgs.at(-1)?.content === MORE ? s.msgs : [...s.msgs, { role: "assistant", content: MORE, fresh: true }] })}>Cambiar algo más</button>
        <button className="btn plain" onClick={leave}>Cancelar</button>
      </div>
    </main>
  );
}
