import { useEffect, useState } from "react";
import type { Attendee } from "@shared/domain";
import { api } from "@/api/client";
import { useMe } from "@/api/useMe";
import { Avatar, CatIcon, Chevron, MicIcon, Nav, useToast } from "@/ui/components";
import { useDictation } from "@/ui/useDictation";
import { NoteSheet } from "./NoteSheet";
import { minutesLeft, recapText, useNotebook, type Talk } from "./notebook";
import "./focus.css";

const TIMES = [15, 30, 45, 60, 90];
const GOALS = ["Gente de tecnología", "Alguien que esté contratando", "Gente de finanzas"];

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

/**
 * Foco: para quien llega con poco tiempo y poca atención. Le decimos con quién hablar, en qué orden y de qué,
 * apunta en 20 segundos lo que se lleva de cada charla y al final tiene un resumen con lo pendiente.
 */
export function PlanScreen({ code }: { code: string }) {
  const { me, error } = useMe(code);
  if (error) return <p className="subtitle center" style={{ marginTop: 80 }}>{error}. <a href={`#/e/${code}`}>Ir al evento</a></p>;
  if (me === undefined) return <div style={{ display: "grid", placeItems: "center", height: "60vh" }}><span className="spinner" /></div>;
  if (!me)
    return (
      <>
        <Nav left={<a className="nav-btn" href={`#/e/${code}`}><Chevron /> Evento</a>} title="Tu plan" />
        <div className="hero-card pop" style={{ marginTop: 24 }}>
          <h2>Crea tu perfil y te hago un plan</h2>
          <p>Con tres cosas tuyas ya sé con quién te compensa hablar.</p>
          <a className="btn" href={`#/e/${code}`} style={{ marginTop: 18 }}>Crear mi perfil</a>
        </div>
      </>
    );
  return <Plan key={me.id} code={code} me={me} />;
}

function Plan({ code, me }: { code: string; me: Attendee }) {
  const [nb, update, reset] = useNotebook(code, me.id);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<{ who: { id: string; name: string; photo?: string } | null } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [toast, setToast] = useToast();
  const goalMic = useDictation((t) => update((n) => ({ ...n, goal: t })));

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const left = minutesLeft(nb, now);
  const talked = new Set(nb.talks.map((t) => t.id));
  const plan = nb.plan;
  const steps = (plan?.steps ?? []).filter((s) => !nb.skipped.includes(s.id));
  const pending = steps.filter((s) => !talked.has(s.id));

  async function makePlan(minutes: number, fresh: boolean) {
    setBusy(true);
    setErr(null);
    try {
      const next = await api.plan(code, { meId: me.id, minutes, goal: nb.goal.trim() || undefined, skip: [...talked, ...nb.skipped] });
      update((n) => ({ ...n, plan: next, ...(fresh ? { minutes, startedAt: new Date().toISOString() } : {}) }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function saveTalk(t: Talk) {
    update((n) => ({ ...n, talks: [...n.talks.filter((x) => x.id !== t.id), t] }));
    setNoteFor(null);
    setToast(t.note ? "Resumido y guardado" : "Guardado");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(recapText(plan?.event.name ?? code, nb.talks));
      setToast("Resumen copiado");
    } catch {
      setToast("No he podido copiar. Selecciona el texto a mano.");
    }
  }

  const back = <a className="nav-btn" href={`#/e/${code}`}><Chevron /> Evento</a>;

  // ---------- 1. Antes del plan: tiempo y objetivo ----------
  if (!plan)
    return (
      <>
        <Nav left={back} title="Tu plan" />
        <div className="eyebrow" style={{ marginTop: 18 }}>Foco</div>
        <div className="large-title">Tu plan para hoy</div>
        <p className="subtitle">No hace falta hablar con todo el mundo. Dime cuánto tiempo tienes y qué buscas, y te digo con quién hablar, en qué orden y de qué.</p>

        <div className="section-header">¿Cuánto tiempo tienes?</div>
        <div className="chips">
          {TIMES.map((m) => (
            <button key={m} className={`chip ${nb.minutes === m ? "on" : ""}`} onClick={() => update((n) => ({ ...n, minutes: m }))}>{m} min</button>
          ))}
        </div>
        <p className="section-footer">Calculamos unos 10 minutos por persona, contando lo que tardas en encontrarla.</p>

        <div className="section-header">¿Buscas algo concreto? (opcional)</div>
        {goalMic.listening ? (
          <div className="focus-live" aria-live="polite"><span className="zone-dot" /> {goalMic.text || "Te escucho…"}</div>
        ) : (
          <textarea className="big" style={{ minHeight: 72 }} value={nb.goal} onChange={(e) => update((n) => ({ ...n, goal: e.target.value }))}
            placeholder="Ej.: conocer gente de farma, o alguien que juegue al pádel" />
        )}
        {goalMic.error && <p className="section-footer" role="alert">{goalMic.error}</p>}
        <div className="chips" style={{ marginTop: 12 }}>
          {goalMic.listening ? (
            <>
              <button className="chip on" onClick={goalMic.send}>Listo</button>
              <button className="chip" onClick={goalMic.cancel}>Cancelar</button>
            </>
          ) : (
            <>
              <button className="chip" onClick={goalMic.start}><MicIcon size={14} /> Dictar</button>
              {GOALS.map((g) => <button key={g} className="chip" onClick={() => update((n) => ({ ...n, goal: g }))}>{g}</button>)}
            </>
          )}
        </div>

        <div style={{ padding: "28px 24px 0" }}>
          <button className="btn" disabled={busy || goalMic.listening} onClick={() => makePlan(nb.minutes, true)}>{busy ? <span className="spinner" /> : "Hazme el plan"}</button>
          {err && <p className="section-footer" role="alert" style={{ margin: "10px 0 0" }}>{err}</p>}
        </div>
        {toast}
      </>
    );

  // ---------- 2. El plan ----------
  return (
    <>
      <Nav left={back} title="Tu plan" />
      <div className="eyebrow" style={{ marginTop: 18 }}>Foco{nb.goal.trim() ? ` · ${nb.goal.trim()}` : ""}</div>
      <div className="large-title">Tu plan para hoy</div>

      <div className="hero-card pop" style={{ marginTop: 14 }}>
        <div className="tag">{left > 0 ? `Te quedan unos ${left} min` : "Se te ha acabado el tiempo"} · {talked.size} {talked.size === 1 ? "charla" : "charlas"}</div>
        <h2>{pending.length ? `${pending.length === 1 ? "1 persona" : `${pending.length} personas`}, en este orden` : "Plan completado"}</h2>
        <p>{pending.length ? plan.brief : "Has hecho todo lo que tenías en el plan. Si te queda tiempo, pide más gente."}</p>
      </div>

      <div className="focus-steps">
        {steps.map((s, i) => {
          const done = talked.has(s.id);
          return (
            <div key={s.id} className={`focus-step pop ${done ? "done" : ""}`} style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }}>
              <div className="focus-num">{done ? "✓" : i + 1}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <a className="focus-who" href={`#/e/${code}/${s.id}`}>
                  <Avatar src={s.photo} name={s.name} size={44} />
                  <div className="row-main">
                    <div className="person-name">{s.name}{s.common.length > 0 && <span className="person-count">{s.common.length} EN COMÚN</span>}</div>
                    <div className="row-sub">{s.reason}</div>
                  </div>
                </a>
                {!done && s.nearby && <div className="focus-near"><span className="zone-dot" /> Está en {s.nearby}, como tú</div>}
                {!done && <div className="focus-opener"><span>Para empezar</span>«{s.opener}»</div>}
                {!done && (
                  <div className="focus-actions">
                    <button className="chip on" onClick={() => setNoteFor({ who: s })}>Ya hemos hablado</button>
                    <button className="chip" onClick={() => update((n) => ({ ...n, skipped: [...n.skipped, s.id] }))}>Ahora no</button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ padding: "8px 24px 0", display: "grid", gap: 10 }}>
        {left >= 10 ? (
          <button className="btn secondary" disabled={busy} onClick={() => makePlan(left, false)}>
            {busy ? <span className="spinner" /> : `Rehacer el plan con los ${left} min que me quedan`}
          </button>
        ) : (
          <button className="btn secondary" disabled={busy} onClick={() => makePlan(30, true)}>
            {busy ? <span className="spinner" /> : "Tengo 30 minutos más"}
          </button>
        )}
        {err && <p className="section-footer" role="alert" style={{ margin: 0 }}>{err}</p>}
      </div>

      {(plan.meetup || plan.topics.length > 0) && (
        <>
          <div className="section-header">En grupo</div>
          {plan.meetup && (
            <div className="focus-meetup">
              <time>{hhmm(plan.meetup.at)}</time>
              <div>
                <b><CatIcon cat={plan.meetup.category} size={16} /> Quedada de {plan.meetup.label}</b>
                <span>En {plan.meetup.zone.name}. {plan.meetup.count} personas de la sala comparten esto contigo. Conoces a varias de una vez.</span>
              </div>
            </div>
          )}
          {plan.topics.length > 0 && (
            <>
              <div className="chips">
                {plan.topics.map((t) => <span key={t.label} className="chip"><CatIcon cat={t.category} size={14} /> {t.label} · {t.count}</span>)}
              </div>
              <p className="section-footer">Tus temas que más se repiten en la sala. Si oyes un corrillo hablando de esto, súmate: ya tienes de qué hablar.</p>
            </>
          )}
        </>
      )}

      <div className="section-header">Tu resumen</div>
      {nb.talks.length === 0 ? (
        <p className="section-footer" style={{ marginTop: 0 }}>Cuando hables con alguien, pulsa «Ya hemos hablado» y dicta en 20 segundos qué te llevas. Aquí se irá montando tu resumen.</p>
      ) : (
        <div className="focus-talks">
          {nb.talks.map((t) => (
            <div key={t.id} className="focus-talk">
              <div className="person-name">{t.name}<span className="zone-count"> {hhmm(t.at)}</span></div>
              {t.note ? (
                <>
                  <div className="row-sub">{t.note.summary}</div>
                  {t.note.points.length > 1 && <ul>{t.note.points.map((p) => <li key={p}>{p}</li>)}</ul>}
                  {t.note.followUp && <div className="focus-follow">Pendiente: {t.note.followUp}</div>}
                </>
              ) : t.text ? <div className="row-sub">{t.text}</div> : <div className="row-sub">Sin nota.</div>}
            </div>
          ))}
        </div>
      )}
      <div style={{ padding: "14px 24px 0", display: "grid", gap: 10 }}>
        <button className="btn secondary" onClick={() => setNoteFor({ who: null })}>Apuntar una conversación en grupo</button>
        {nb.talks.length > 0 && <button className="btn secondary" onClick={copy}>Copiar mi resumen</button>}
        <button className="btn plain" onClick={() => { if (confirm("¿Borrar el plan y tus notas de este móvil?")) reset(); }}>Empezar de cero</button>
      </div>
      <div style={{ height: 40 }} />

      {noteFor && <NoteSheet who={noteFor.who} onSave={saveTalk} onClose={() => setNoteFor(null)} />}
      {toast}
    </>
  );
}
