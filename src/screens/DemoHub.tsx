import { useEffect, useState } from "react";
import { api, local } from "../api";
import { Glyph, Logo, Nav, Switch } from "../components/ui";

const CODE = "nova-claude";
const go = (hash: string) => { location.hash = hash; };
const setHelpers = (on: boolean) => { try { localStorage.setItem("coincide:helpers", on ? "1" : "0"); } catch { /* sin almacenamiento */ } };
const getHelpers = () => { try { return localStorage.getItem("coincide:helpers") === "1"; } catch { return false; } };

/** Red de seguridad para presentar: entrar directo a cada pantalla y reiniciar la demo. */
export function DemoHub() {
  const [health, setHealth] = useState<{ claude: boolean; model: string } | null>(null);
  const [helpers, setH] = useState(getHelpers);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { api.health().then(setHealth).catch(() => setHealth(null)); }, []);

  const run = async (key: string, f: () => Promise<void>) => {
    setBusy(key);
    setMsg(null);
    try { await f(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(null); }
  };
  const fresh = () => run("fresh", async () => { local.clearMe(CODE); go("/luma"); });
  const demo = (to: string) => run(to, async () => { local.setMe(CODE, await api.demoMe(CODE)); go(to); });
  const reset = () => run("reset", async () => { await api.reset(); local.clearMe(CODE); setMsg("Demo reiniciada: sin perfiles nuevos ni encuentros."); });

  const rows: { k: string; t: string; s: string; f: () => void }[] = [
    { k: "fresh", t: "Empezar de cero en Luma", s: "Página del evento sin perfil: botón de Coincide, qué compartes, conversación.", f: fresh },
    { k: "/luma", t: "Luma con el perfil de demo", s: "Natalia V. ya ha hecho el onboarding: el bloque enseña a quién saludar.", f: () => demo("/luma") },
    { k: "/e/nova-claude", t: "La sala, con el perfil de demo", s: "Lista de recomendaciones con sus motivos.", f: () => demo("/e/nova-claude") },
    { k: "/e/nova-claude/R037", t: "Ficha de Carla V.", s: "Por qué os viene bien hablar, cómo encontrarla y confirmar el encuentro.", f: () => demo("/e/nova-claude/R037") },
    { k: "org", t: "Organizador en Luma", s: "Métricas de la sala calculadas y ajustes del plug-in.", f: () => go("/luma/organizador") },
  ];

  return (
    <div className="app">
      <Nav left={<span className="brand"><Logo size={30} /> Coincide</span>} />
      <div className="large-title">Modo demo</div>
      <p className="subtitle">
        Accesos directos para presentar. Claude: {health ? (health.claude ? `activo (${health.model})` : "sin clave, textos de respaldo") : "comprobando…"}.
      </p>
      <div className="group">
        {rows.map((r) => (
          <button key={r.k} className="row demo-row" onClick={r.f} disabled={!!busy}>
            <div className="row-main"><div className="row-title">{r.t}</div><div className="row-sub">{r.s}</div></div>
            {busy === r.k ? <span className="spinner" /> : <span className="chev"><Glyph name="arrow" size={14} /></span>}
          </button>
        ))}
      </div>
      <div className="section-header">Ayudas</div>
      <div className="group">
        <div className="row">
          <div className="row-main"><div className="row-title">Ayudas de presentación</div><div className="row-sub">Respuestas de ejemplo en la conversación, LinkedIn de ejemplo y códigos de encuentro visibles.</div></div>
          <Switch on={helpers} onChange={(v) => { setHelpers(v); setH(v); }} label="Ayudas de presentación" />
        </div>
        <button className="row demo-row" onClick={reset} disabled={!!busy}>
          <div className="row-main"><div className="row-title">Reiniciar la demo</div><div className="row-sub">Borra perfiles creados y encuentros. Conserva los textos ya generados con Claude.</div></div>
          {busy === "reset" ? <span className="spinner" /> : null}
        </button>
      </div>
      {msg && <p className="section-footer">{msg}</p>}
    </div>
  );
}
