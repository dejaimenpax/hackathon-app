import { ArrowLeft, Check } from "lucide-react";
import { GlassButton } from "../components/liquid-glass";
import { Avatar, ErrorBox, Link, Loading, ReasonList } from "../components/ui";
import { api } from "../lib/api";
import { href, navigate } from "../lib/router";
import { usePair } from "./Ensayo";

export function Intro({ ev, me, other }: { ev: string; me: string; other: string }) {
  const { data, error } = usePair(ev, me, other);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading label="Preparando la presentación…" />;
  const o = data.match.persona;
  const oFirst = o.nombre.split(" ")[0];
  const mFirst = data.me.nombre.split(" ")[0];

  return (
    <div className="min-h-full pb-10">
      <header className="floes px-4 pt-[calc(env(safe-area-inset-top,0px)+14px)] pb-6 text-white lg:pt-6">
        <Link to={href.sala(ev, me)} className="-ml-1 inline-flex items-center gap-1 py-1 text-[13px] text-white/75 hover:text-white">
          <ArrowLeft className="size-4" /> Sala
        </Link>
        <div className="mt-5 flex items-center justify-center">
          <Avatar id={data.me.id} name={data.me.nombre} size={56} className="ring-3 ring-night" />
          <span className="h-[3px] w-16 bg-hull" />
          <Avatar id={o.id} name={o.nombre} size={56} className="ring-3 ring-night" />
        </div>
        <h1 className="mt-4 text-center text-[23px] leading-tight font-semibold tracking-[-0.015em]">
          {mFirst} y {oFirst}, os conviene hablar
        </h1>
        <p className="mt-1.5 text-center text-[13.5px] text-white/75">Enseña esta pantalla: cada uno ve lo que gana.</p>
      </header>

      <div className="space-y-3 px-4 pt-4">
        <section className="rounded-[22px] border border-line bg-paper p-4">
          <div className="mb-3 flex items-center gap-2.5">
            <Avatar id={o.id} name={o.nombre} size={30} />
            <h2 className="text-[16px] font-semibold">
              Para {oFirst}: por qué hablar con {mFirst}
            </h2>
          </div>
          {data.match.reverse.length ? (
            <ReasonList reasons={data.match.reverse} max={4} points={false} />
          ) : (
            <p className="text-[14px] leading-snug text-ink-2">
              {mFirst} trabaja como {data.me.rol} y busca: «{data.me.busca}». Puede que conozcas a quien necesita.
            </p>
          )}
        </section>

        <section className="rounded-[22px] border border-line bg-paper p-4">
          <div className="mb-3 flex items-center gap-2.5">
            <Avatar id={data.me.id} name={data.me.nombre} size={30} />
            <h2 className="text-[16px] font-semibold">
              Para {mFirst}: por qué hablar con {oFirst}
            </h2>
          </div>
          <ReasonList reasons={data.match.reasons} max={4} points={false} />
        </section>

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <GlassButton
            size="lg"
            icon={<Check />}
            iconPosition="start"
            onClick={async () => {
              await api.saveConversation(ev, me, other, { hablado: true });
              navigate(href.despues(ev, me, other));
            }}
          >
            Ya hemos hablado
          </GlassButton>
          <Link to={href.ensayo(ev, me, other)} className="inline-flex h-12 items-center rounded-full px-4 text-[14.5px] font-medium text-ink-2 hover:bg-paper hover:text-ink">
            Ensayar antes
          </Link>
        </div>
      </div>
    </div>
  );
}
