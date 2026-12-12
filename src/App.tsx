import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Presentation } from "lucide-react";
import { GlassTabs } from "./components/liquid-glass";
import { Link } from "./components/ui";
import { api, type Bootstrap } from "./lib/api";
import { href, isFallback, navigate, parse, useLocation, type Route } from "./lib/router";
import { Inicio } from "./screens/Inicio";
import { Sugerencias } from "./screens/Sugerencias";
import { Ensayo } from "./screens/Ensayo";
import { Sala } from "./screens/Sala";
import { Intro } from "./screens/Intro";
import { Despues } from "./screens/Despues";
import { Organizador } from "./screens/Organizador";
import { Perfil } from "./screens/Perfil";
import { Narrative } from "./screens/Narrative";

export default function App() {
  const { path, query } = useLocation();
  const route = parse(path, query);
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [bootError, setBootError] = useState(false);

  useEffect(() => {
    api.bootstrap().then(setBoot, () => setBootError(true));
  }, [path]);

  if (route.name === "organizador") return <Organizador ev={route.ev} empresa={route.empresa} boot={boot} />;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,36rem)_auto] lg:justify-center lg:gap-16 lg:px-12 xl:gap-28">
      <aside className="hidden lg:block">
        <Narrative route={route} boot={boot} />
      </aside>
      <div className="lg:flex lg:h-dvh lg:items-center lg:py-6">
        <div className="relative lg:h-[min(860px,calc(100dvh-48px))] lg:w-[400px] lg:rounded-[52px] lg:bg-night lg:p-[11px] lg:shadow-[0_30px_60px_-20px_oklch(0.25_0.05_258/0.45),0_8px_20px_-8px_oklch(0.25_0.05_258/0.3)]">
          <div
            id="app-scroll"
            className="scroll-thin relative h-dvh overflow-y-auto overflow-x-hidden bg-ground lg:h-full lg:rounded-[42px]"
          >
            {bootError ? (
              <p className="p-6 text-[15px] text-ink-2">No se puede conectar con la API. ¿Está arrancada con `npm run dev`?</p>
            ) : (
              <Screen route={route} boot={boot} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Screen({ route, boot }: { route: Route; boot: Bootstrap | null }) {
  switch (route.name) {
    case "inicio":
    case "evento":
      return <Inicio boot={boot} ev={route.name === "evento" ? route.ev : undefined} />;
    case "perfil":
      return <Perfil ev={route.ev} />;
    case "sugerencias":
      return (
        <PhaseShell route={route} phase="antes">
          <Sugerencias ev={route.ev} me={route.me} />
        </PhaseShell>
      );
    case "sala":
      return (
        <PhaseShell route={route} phase="sala">
          <Sala ev={route.ev} me={route.me} />
        </PhaseShell>
      );
    case "despues":
      return (
        <PhaseShell route={route} phase="despues">
          <Despues ev={route.ev} me={route.me} other={route.other} />
        </PhaseShell>
      );
    case "ensayo":
      return <Ensayo ev={route.ev} me={route.me} other={route.other} />;
    case "intro":
      return <Intro ev={route.ev} me={route.me} other={route.other} />;
  }
}

type Phase = "antes" | "sala" | "despues";

/** Encabezado común de las tres fases del evento, con el cambio de fase en cristal. */
function PhaseShell({ route, phase, children }: { route: { ev: string; me: string }; phase: Phase; children: ReactNode }) {
  const [title, setTitle] = useState<{ ev: string; me: string } | null>(null);
  useEffect(() => {
    api.suggestions(route.ev, route.me).then(
      (s) => setTitle({ ev: s.event.nombre, me: s.me.nombre }),
      () => setTitle(null),
    );
  }, [route.ev, route.me]);
  const go = (p: Phase) =>
    navigate(p === "antes" ? href.sugerencias(route.ev, route.me) : p === "sala" ? href.sala(route.ev, route.me) : href.despues(route.ev, route.me));
  return (
    <div className="min-h-full">
      <header className="floes sticky top-0 z-20 px-4 pt-[calc(env(safe-area-inset-top,0px)+14px)] pb-3 text-white lg:pt-6">
        <div className="flex items-center justify-between gap-3">
          <Link to={href.evento(route.ev)} className="-ml-1 inline-flex items-center gap-1 rounded-full px-1 py-1 text-[13px] text-white/75 hover:text-white">
            <ArrowLeft className="size-4" />
            <span className="max-w-[15rem] truncate">{title?.ev ?? "Evento"}</span>
          </Link>
          <span className="max-w-[9rem] truncate text-[13px] text-white/75">{title ? `Eres ${title.me}` : ""}</span>
        </div>
        <div className="mt-3 flex justify-center">
          <GlassTabs<Phase>
            aria-label="Fase del evento"
            size="md"
            value={phase}
            onValueChange={go}
            options={[
              { value: "antes", label: "Antes" },
              { value: "sala", label: "En la sala" },
              { value: "despues", label: "Después" },
            ]}
          />
        </div>
      </header>
      {children}
      <footer className="flex items-center justify-between gap-3 px-5 pt-4 pb-8 text-[12px] text-ink-3">
        <span>Evento simulado con perfiles del kit del reto</span>
        <span className="flex items-center gap-3">
          {isFallback() && <span>Modo respaldo</span>}
          <Link to={href.organizador(route.ev)} className="inline-flex items-center gap-1 hover:text-ink">
            <Presentation className="size-3.5" /> Organizador
          </Link>
        </span>
      </footer>
    </div>
  );
}
