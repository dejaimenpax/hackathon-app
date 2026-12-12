import { useEffect, useState } from "react";
import { GlassTabs } from "./components/liquid-glass";
import { GlassToaster } from "./components/liquid-glass/glass-toast";
import { api, type EstadoApi } from "./api.ts";
import { navegar, useRuta } from "./lib/router.ts";
import { EmpresaScreen } from "./screens/EmpresaScreen.tsx";
import { InformeScreen } from "./screens/InformeScreen.tsx";
import { NegocioScreen } from "./screens/NegocioScreen.tsx";
import { SalaScreen } from "./screens/SalaScreen.tsx";
import { DemoClon } from "./screens/DemoClon.tsx";

type Seccion = "empresa" | "sala" | "informe" | "negocio";

export function ultimaSala(): string {
  try {
    return localStorage.getItem("dia-uno:sala") || "demo";
  } catch {
    return "demo";
  }
}
export function recordarSala(id: string) {
  try {
    localStorage.setItem("dia-uno:sala", id);
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
}

export function App() {
  const { partes, query } = useRuta();
  const [estado, setEstado] = useState<EstadoApi | null>(null);
  useEffect(() => {
    if (new URLSearchParams(location.search).has("captura")) {
      api.estado().then(setEstado).catch(() => setEstado(null));
      return;
    }
    const f = () => api.estado().then(setEstado).catch(() => setEstado(null));
    f();
    const t = setInterval(f, 10_000);
    return () => clearInterval(t);
  }, [partes[0]]);

  useEffect(() => {
    if (partes.length === 0) navegar("/empresa/E008", true);
  }, [partes.length]);

  const seccion = (partes[0] ?? "empresa") as Seccion | "demo";
  const enSala = seccion === "sala";

  const irA = (s: Seccion) => {
    if (s === "empresa") navegar("/empresa/E008");
    if (s === "sala") navegar(`/sala/${ultimaSala()}`);
    if (s === "informe") navegar(`/informe/${ultimaSala()}`);
    if (s === "negocio") navegar("/negocio");
  };

  return (
    <div className={enSala ? "flex h-dvh flex-col" : "min-h-dvh"}>
      <header className="z-30 flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line bg-paper/90 px-4 py-2.5 backdrop-blur-sm sm:px-6">
        <a href="/empresa/E008" onClick={(e) => (e.preventDefault(), navegar("/empresa/E008"))} className="flex items-baseline gap-2.5">
          <span className="font-serif text-[1.45rem] leading-none font-medium tracking-[-0.01em] italic">Día Uno</span>
          <span className="hidden text-[13px] text-ink-2 md:inline">el primer día de trabajo, antes de la oferta</span>
        </a>
        <GlassTabs
          aria-label="Secciones"
          size="md"
          value={seccion === "demo" ? "sala" : seccion}
          onValueChange={(v) => irA(v as Seccion)}
          options={[
            { value: "empresa", label: "Empresa" },
            { value: "sala", label: "Sala" },
            { value: "informe", label: "Informes" },
            { value: "negocio", label: "Negocio" },
          ]}
        />
        <EstadoClaude estado={estado} />
      </header>

      <main className={enSala ? "min-h-0 flex-1" : "min-w-0"}>
        {seccion === "empresa" && <EmpresaScreen empresaId={partes[1] ?? "E008"} salaId={query.get("sala")} />}
        {seccion === "sala" && partes[1] && <SalaScreen id={partes[1]} />}
        {seccion === "informe" && partes[1] && <InformeScreen id={partes[1]} vista={query.get("vista") === "candidatos" ? "candidatos" : "empresa"} candidato={query.get("c")} />}
        {seccion === "negocio" && <NegocioScreen />}
        {seccion === "demo" && <DemoClon minuto={Number(query.get("minuto") ?? 120)} />}
      </main>
      <GlassToaster side="bottom" align="end" labels={{ less: "Ver menos", clear: "Borrar" }} title="Avisos" />
    </div>
  );
}

function EstadoClaude({ estado }: { estado: EstadoApi | null }) {
  if (!estado) return <span className="text-xs text-ink-3">Conectando…</span>;
  return (
    <span className="flex items-center gap-2 text-xs text-ink-2" title={estado.claude ? `Sala: ${estado.modelos.sala} · Escenario: ${estado.modelos.escenario} · Informe: ${estado.modelos.informe}` : "Sin clave o forzado: todo sale de guiones deterministas"}>
      <span className={`size-2 rounded-full ${estado.claude ? "bg-ok" : "bg-warn"}`} aria-hidden />
      {estado.claude ? "Claude activo" : "Modo respaldo"}
      {estado.claude && <span className="num font-mono text-[11px] text-ink-3">{estado.uso.llamadas} llamadas · {estado.uso.costeUsd.toFixed(2)} $</span>}
    </span>
  );
}
