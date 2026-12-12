import { useEffect, useState } from "react";
import { Check, ChevronRight, ScanFace } from "lucide-react";
import { GlassSlideToConfirm } from "../components/liquid-glass";
import { Avatar, Bridge, ErrorBox, Link, Loading } from "../components/ui";
import { api } from "../lib/api";
import { href, navigate } from "../lib/router";
import type { Conversation } from "../lib/types";
import { useSuggestions } from "./Sugerencias";

export function Sala({ ev, me }: { ev: string; me: string }) {
  const { data, error, retry } = useSuggestions(ev, me);
  const [convs, setConvs] = useState<Record<string, Conversation>>({});
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    api.conversations(ev, me).then(setConvs, () => setConvs({}));
  }, [ev, me]);
  useEffect(() => {
    if (data && open === null) setOpen(data.matches.find((m) => !convs[m.persona.id]?.hablado)?.persona.id ?? null);
  }, [data, convs, open]);

  if (error) return <ErrorBox error={error} retry={retry} />;
  if (!data) return <Loading label="Cargando la sala…" />;
  const done = data.matches.filter((m) => convs[m.persona.id]?.hablado).length;

  return (
    <div className="px-4 pt-5">
      <div className="px-1">
        <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em]">En la sala</h1>
        <p className="mt-1 text-[14.5px] text-ink-2">
          Has hablado con {done} de {data.matches.length}. {done === data.matches.length ? "Buen evento." : "Toca a quien tengas cerca."}
        </p>
      </div>

      <ul className="mt-4 overflow-hidden rounded-[22px] border border-line bg-paper">
        {data.matches.map((m, i) => {
          const c = convs[m.persona.id];
          const isOpen = open === m.persona.id;
          return (
            <li key={m.persona.id} className={i ? "border-t border-line" : ""}>
              <button
                onClick={() => setOpen(isOpen ? null : m.persona.id)}
                aria-expanded={isOpen}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left ${isOpen ? "bg-ice/60" : "hover:bg-ground"}`}
              >
                <span className="relative">
                  <Avatar id={m.persona.id} name={m.persona.nombre} />
                  {c?.hablado && (
                    <span className="absolute -right-0.5 -bottom-0.5 grid size-4.5 place-items-center rounded-full bg-ok text-white ring-2 ring-paper">
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] leading-tight font-semibold">{m.persona.nombre}</span>
                  <span className="mt-0.5 block truncate text-[13px] text-ink-2">{m.reasons[0]?.texto}</span>
                </span>
                {c?.hablado ? (
                  <span className="shrink-0 rounded-full bg-ok-soft px-2 py-0.5 text-[12px] font-semibold text-ok">Hablado</span>
                ) : (
                  <span className="shrink-0 rounded-full bg-ground px-2 py-0.5 text-[12px] font-medium text-ink-3">Pendiente</span>
                )}
              </button>

              {isOpen && (
                <div className="space-y-3.5 bg-ice/60 px-4 pt-1 pb-4">
                  <Bridge me={{ id: data.me.id, nombre: data.me.nombre }} other={m.persona} reason={m.reasons[0]} />
                  <p className="text-[14px] leading-snug text-ink">
                    <span className="font-medium">Abre con:</span> {m.pitch.frase}
                  </p>
                  {c?.hablado ? (
                    <Link
                      to={href.despues(ev, me, m.persona.id)}
                      className="flex items-center justify-between rounded-2xl bg-paper px-4 py-3 text-[14.5px] font-semibold text-ink"
                    >
                      Preparar el seguimiento <ChevronRight className="size-4" />
                    </Link>
                  ) : (
                    <GlassSlideToConfirm
                      className="w-full"
                      size="md"
                      hint
                      fillClassName="bg-ok text-white"
                      pendingLabel="Guardando…"
                      successLabel="Hablado"
                      onConfirm={async () => {
                        const saved = await api.saveConversation(ev, me, m.persona.id, { hablado: true });
                        setConvs((cur) => ({ ...cur, [m.persona.id]: saved }));
                        setTimeout(() => navigate(href.despues(ev, me, m.persona.id)), 650);
                      }}
                    >
                      Desliza: ya hemos hablado
                    </GlassSlideToConfirm>
                  )}
                  <Link to={href.intro(ev, me, m.persona.id)} className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-ink-2 hover:text-ink">
                    <ScanFace className="size-4" /> Enseñarle la presentación mutua
                  </Link>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
