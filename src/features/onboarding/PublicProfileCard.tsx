import { useEffect, useState } from "react";
import type { Fact } from "@shared/domain";
import { api, type EnrichReply } from "@/api/client";
import { CatIcon, Switch } from "@/ui/components";

/**
 * Completar el perfil con tu perfil profesional público (MCP de Nova Recruiter). Solo aparece si el servidor
 * lo tiene configurado, solo busca si la persona da permiso y solo se añade lo que ella elija.
 * Nunca se enseña el puesto ni la empresa: lo profesional se queda en el servidor para el buscador.
 */
export function PublicProfileCard({ code, name, has, onToggle, onEnrichId }: {
  code: string;
  name: string;
  has: (f: Fact) => boolean;
  onToggle: (f: Fact) => void;
  onEnrichId: (id: string | null) => void;
}) {
  const [available, setAvailable] = useState(false);
  const [consent, setConsent] = useState(false);
  const [hints, setHints] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EnrichReply | null>(null);

  useEffect(() => { api.health().then((h) => setAvailable(!!h.nova)).catch(() => setAvailable(false)); }, []);
  if (!available) return null;

  async function search() {
    setBusy(true);
    setError(null);
    try {
      const { jobId } = await api.enrich(code, { name, hints: hints.trim() || undefined, consent: true });
      // Nova puede tardar un par de minutos: preguntamos cada 4 s. Mientras, se puede seguir con el onboarding.
      let r: EnrichReply | undefined;
      for (let i = 0; i < 90 && !r; i++) {
        await new Promise((ok) => setTimeout(ok, 4000));
        const st = await api.enrichStatus(code, jobId);
        if (st.status === "error") throw new Error(st.error ?? "No he podido consultar tu perfil público");
        if (st.status === "listo") r = st.result;
      }
      if (!r) throw new Error("Nova está tardando demasiado. Prueba otra vez más tarde.");
      setResult(r);
      onEnrichId(r.enrichId);
      r.facts.forEach((f) => { if (!has(f)) onToggle(f); }); // propuestos ya marcados; se pueden quitar
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="section-header">Tu perfil público (Nova)</div>
      {!result ? (
        <div className="group">
          <div className="row">
            <div className="row-main">
              <div className="row-title">Buscar mi perfil profesional público</div>
              <div className="row-sub">Te proponemos sitios y estudios que salgan en él. Tú eliges qué añadir. Tu puesto y tu empresa nunca se enseñan.</div>
            </div>
            <Switch on={consent} onChange={setConsent} label="Doy permiso para buscar mi perfil público" />
          </div>
          {consent && (
            <div className="row">
              <input placeholder="Opcional: URL de LinkedIn o ciudad, para encontrarte" value={hints} onChange={(e) => setHints(e.target.value)} />
              <button className="nav-btn" disabled={busy} onClick={search}>{busy ? <span className="spinner" /> : "Buscar"}</button>
            </div>
          )}
          {busy && <div className="row"><div className="row-main row-sub">Buscando en Nova… puede tardar un par de minutos. Puedes seguir mientras tanto.</div></div>}
        </div>
      ) : (
        <div className="group">
          <div className="row"><div className="row-main row-sub">{result.summary}</div></div>
          {result.facts.map((f) => (
            <div className="row" key={f.id}>
              <div className="row-emoji"><CatIcon cat={f.category} /></div>
              <div className="row-main">
                <div className="row-title">{f.label}{f.year ? <span className="muted"> · {f.year}</span> : null}</div>
                {f.detail && <div className="row-sub">{f.detail}</div>}
              </div>
              <Switch on={has(f)} onChange={() => onToggle(f)} label={`Añadir ${f.label}`} />
            </div>
          ))}
        </div>
      )}
      {error && <p className="section-footer" role="alert">{error}</p>}
    </>
  );
}
