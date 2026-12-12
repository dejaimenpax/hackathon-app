import { useEffect, useState } from "react";
import { ChevronDown, MessageCircleMore, Quote, ScanFace } from "lucide-react";
import { GlassButton } from "../components/liquid-glass";
import { Avatar, Bridge, ErrorBox, Link, Loading, ReasonList, ViaNote } from "../components/ui";
import { api } from "../lib/api";
import { href, navigate } from "../lib/router";
import type { SuggestionsResponse } from "../lib/types";

export function useSuggestions(ev: string, me: string) {
  const [data, setData] = useState<SuggestionsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    setError(null);
    api.suggestions(ev, me).then(setData, (e: Error) => setError(e.message));
  }, [ev, me, n]);
  return { data, error, retry: () => setN((x) => x + 1) };
}

export function Sugerencias({ ev, me }: { ev: string; me: string }) {
  const { data, error, retry } = useSuggestions(ev, me);
  if (error) return <ErrorBox error={error} retry={retry} />;
  if (!data) return <Loading label="Buscando sinergias en la sala…" />;
  const first = data.me.nombre.split(" ")[0];

  return (
    <div className="px-4 pt-5">
      <section className="px-1">
        <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em]">Hola, {first}</h1>
        <p className="mt-1.5 text-[14.5px] leading-snug text-ink-2">
          Buscas: <span className="text-ink">«{data.me.busca}»</span>
        </p>
        {data.me.empresasObjetivo.length > 0 && (
          <p className="mt-2 text-[13.5px] leading-snug text-ink-2">
            Empresas donde quieres conocer a alguien: <span className="font-medium text-ink">{data.me.empresasObjetivo.map((e) => e.nombre).join(", ")}</span>
          </p>
        )}
      </section>

      <div className="mt-6 mb-3 flex items-baseline justify-between gap-2 px-1">
        <h2 className="text-[17px] font-semibold">
          <span className="num">{data.matches.length}</span> personas para hoy
        </h2>
        <span className="num text-[12.5px] text-ink-3">de {data.evaluados} asistentes</span>
      </div>

      {data.matches.length === 0 && (
        <p className="rounded-2xl border border-line bg-paper p-4 text-[14.5px] text-ink-2">
          No hemos encontrado sinergias profesionales claras en esta sala. Prueba a añadir empresas objetivo o más objetivos a tu perfil.
        </p>
      )}

      <ol className="space-y-3">
        {data.matches.map((m, i) => (
          <li key={m.persona.id} className="rise rounded-[22px] border border-line bg-paper p-4" style={{ animationDelay: `${i * 70}ms` }}>
            <div className="flex items-start gap-3">
              <Avatar id={m.persona.id} name={m.persona.nombre} size={44} />
              <div className="min-w-0 flex-1">
                <h3 className="text-[16.5px] leading-tight font-semibold">{m.persona.nombre}</h3>
                <p className="mt-0.5 text-[13.5px] leading-snug text-ink-2">
                  {m.persona.rol}
                  {m.persona.empresaActual ? <span className="text-ink-3"> · {m.persona.empresaActual}</span> : null}
                </p>
              </div>
              <span className="num shrink-0 rounded-full bg-ice px-2 py-0.5 text-[12px] font-semibold text-ink-2" title="Puntuación determinista de sinergia">
                {m.score}
              </span>
            </div>

            <div className="mt-3.5">
              <Bridge me={{ id: data.me.id, nombre: data.me.nombre }} other={m.persona} reason={m.reasons[0]} />
            </div>

            <p className="mt-3.5 text-[14.5px] leading-[1.45] text-ink">{m.pitch.porque}</p>

            <figure className="mt-3 rounded-2xl bg-ice px-3.5 py-3">
              <figcaption className="mb-1 flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-2">
                <Quote className="size-3.5" /> Para empezar
              </figcaption>
              <blockquote className="text-[14.5px] leading-[1.45] text-ink">{m.pitch.frase}</blockquote>
              <p className="mt-1.5 text-[12.5px] leading-snug text-ink-2">{m.pitch.pista}</p>
            </figure>

            <details className="group mt-3">
              <summary className="flex cursor-pointer list-none items-center gap-1 text-[13px] font-medium text-ink-2 hover:text-ink">
                Cómo lo hemos calculado
                <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
              </summary>
              <div className="mt-2.5">
                <ReasonList reasons={m.reasons} max={6} />
                {m.reverse.length > 0 && (
                  <p className="mt-2.5 text-[13px] leading-snug text-ink-2">
                    <span className="font-medium text-ink">A cambio, tú le aportas:</span> {m.reverse.slice(0, 2).map((r) => (/^[A-ZÁÉÍÓÚÑ]{2}/.test(r.texto) ? r.texto : r.texto.charAt(0).toLowerCase() + r.texto.slice(1))).join("; ")}.
                  </p>
                )}
              </div>
            </details>

            <div className="mt-4 flex items-center gap-2">
              <GlassButton size="md" icon={<MessageCircleMore />} iconPosition="start" onClick={() => navigate(href.ensayo(ev, me, m.persona.id))}>
                Ensayar
              </GlassButton>
              <Link
                to={href.intro(ev, me, m.persona.id)}
                className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium text-ink-2 hover:bg-ground hover:text-ink"
              >
                <ScanFace className="size-4" /> Presentación mutua
              </Link>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3 px-1">
        <ViaNote via={data.via} />
      </div>
    </div>
  );
}
