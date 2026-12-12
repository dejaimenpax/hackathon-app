import { useEffect, useState } from "react";
import { api, local } from "../api";
import { Glyph, Logo, Nav, Switch } from "../components/ui";

const CODE = "nova-claude";
const go = (hash: string) => { location.hash = hash; };
const setHelpers = (on: boolean) => { try { localStorage.setItem("coincide:helpers", on ? "1" : "0"); } catch { /* sin almacenamiento */ } };
const getHelpers = () => { try { return localStorage.getItem("coincide:helpers") === "1"; } catch { return false; } };

/** Red de seguridad para presentar: entrar directo a cada pantalla y reiniciar la demo. */
export function DemoHub() {
  const [health, setHealth] = useState<{ claude: boolean; hasKey: boolean; model: string; usage: { usd: number; calls: number } } | null>(null);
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
  const reset = () => run("reset", async () => { await api.reset(); local.clearMe(CODE); setMsg("Demo reiniciada: sin perfiles nuevos, mensajes ni notas, y solo con los encuentros simulados del mapa de la sala."); });
  const nextDay = (preload: boolean) => run(preload ? "after" : "next", async () => {
    const r = await api.nextDay(CODE, preload);
    if (preload) local.setMe(CODE, r.demoMe);
    if (local.getMe(CODE)) go("/e/nova-claude/despues");
    else setMsg("Listo: los encuentros de hoy pasan a ayer. Entra con un perfil para verlo.");
  });
  const useClaude = (on: boolean) => run("claude", async () => { await api.claudeOff(!on); setHealth(await api.health()); });

  const rows: { k: string; t: string; s: string; f: () => void }[] = [
    { k: "fresh", t: "Empezar de cero en Luma", s: "Página del evento sin perfil: botón de Coincide, qué compartes, conversación.", f: fresh },
    { k: "/luma", t: "Luma con el perfil de demo", s: "Natalia V. ya ha hecho el onboarding: el bloque enseña a quién saludar.", f: () => demo("/luma") },
    { k: "/e/nova-claude", t: "La sala, con el perfil de demo", s: "Lista de recomendaciones con sus motivos.", f: () => demo("/e/nova-claude") },
    { k: "/e/nova-claude/R037", t: "Ficha de Carla V.", s: "Por qué os viene bien hablar, cómo encontrarla, escribirle y confirmar el encuentro.", f: () => demo("/e/nova-claude/R037") },
    { k: "/e/nova-claude/chat/R037", t: "Chat con Carla V.", s: "Mensajes para quedar en la sala. Carla contesta simulada a partir de lo que ha compartido.", f: () => demo("/e/nova-claude/chat/R037") },
    { k: "/e/nova-claude/perfil", t: "Tu perfil (Natalia V.)", s: "Puntos, encuentros confirmados, tu código y QR, mensajes y lo que compartes.", f: () => demo("/e/nova-claude/perfil") },
    { k: "after", t: "Al día siguiente (precargado)", s: "Natalia ayer conoció a Carla V. (con su nota), Camille D. y Pilar C.: compromisos, seguimiento redactado y volvéis a coincidir.", f: () => nextDay(true) },
    { k: "next", t: "Pasar al día siguiente", s: "Para el recorrido en directo: lo confirmado hoy pasa a ayer y se abre Al día siguiente.", f: () => nextDay(false) },
    { k: "org", t: "Organizador en Luma", s: "Métricas de la sala y después del evento, calculadas, y ajustes del plug-in.", f: () => go("/luma/organizador") },
    { k: "sala", t: "La sala, antes y ahora", s: "Mapa de relaciones del organizador: quién se conocía y qué encuentros ha habido (simulados entre otros invitados, marcados). Cierre de la demo: pasa de Antes a Ahora.", f: () => go("/luma/organizador/sala") },
  ];

  return (
    <div className="app">
      <Nav left={<span className="brand"><Logo size={30} /> Coincide</span>} />
      <div className="large-title">Modo demo</div>
      <p className="subtitle">
        Accesos directos para presentar. Claude: {health ? (health.claude ? `activo (${health.model}), ${health.usage.usd.toFixed(3)} USD en esta sesión del servidor` : health.hasKey ? "apagado, textos de respaldo" : "sin clave, textos de respaldo") : "comprobando…"}.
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
        {health?.hasKey && (
          <div className="row">
            <div className="row-main"><div className="row-title">Usar Claude</div><div className="row-sub">Apágalo para enseñar el modo respaldo: textos y respuestas del chat por reglas. Vuelve a encenderse al reiniciar el servidor.</div></div>
            <Switch on={health.claude} onChange={useClaude} label="Usar Claude" />
          </div>
        )}
        <button className="row demo-row" onClick={reset} disabled={!!busy}>
          <div className="row-main"><div className="row-title">Reiniciar la demo</div><div className="row-sub">Borra perfiles creados, encuentros en directo, mensajes, notas y seguimientos. Deja los encuentros simulados del mapa de la sala y conserva los textos y respuestas ya generados con Claude.</div></div>
          {busy === "reset" ? <span className="spinner" /> : null}
        </button>
      </div>
      {msg && <p className="section-footer">{msg}</p>}
    </div>
  );
}
