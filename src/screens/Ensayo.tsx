import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUp, RotateCcw } from "lucide-react";
import { GlassButton } from "../components/liquid-glass";
import { Avatar, ErrorBox, Link, Loading, ViaNote } from "../components/ui";
import { api, rehearseStream, type PairResponse } from "../lib/api";
import { href, navigate } from "../lib/router";
import type { ChatTurn, Via } from "../lib/types";

export function usePair(ev: string, me: string, other: string) {
  const [data, setData] = useState<PairResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setData(null);
    api.pair(ev, me, other).then(setData, (e: Error) => setError(e.message));
  }, [ev, me, other]);
  return { data, error, setData };
}

export function Ensayo({ ev, me, other }: { ev: string; me: string; other: string }) {
  const { data, error } = usePair(ev, me, other);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [via, setVia] = useState<Via | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turns]);

  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading label="Preparando el ensayo…" />;
  const o = data.match.persona;
  const oFirst = o.nombre.split(" ")[0];

  async function send(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    const history: ChatTurn[] = [...turns, { role: "user", content: t }];
    setTurns([...history, { role: "assistant", content: "" }]);
    setDraft("");
    setBusy(true);
    setFail(null);
    try {
      const v = await rehearseStream(ev, me, other, history, (full) =>
        setTurns((cur) => [...cur.slice(0, -1), { role: "assistant", content: full }]),
      );
      setVia(v);
    } catch (e) {
      setFail((e as Error).message);
      setTurns(history.slice(0, -1));
      setDraft(t);
    } finally {
      setBusy(false);
    }
  }

  const userTurns = turns.filter((t) => t.role === "user").length;

  return (
    <div className="flex min-h-full flex-col">
      <header className="floes sticky top-0 z-20 px-4 pt-[calc(env(safe-area-inset-top,0px)+14px)] pb-4 text-white lg:pt-6">
        <Link to={href.sugerencias(ev, me)} className="-ml-1 inline-flex items-center gap-1 py-1 text-[13px] text-white/75 hover:text-white">
          <ArrowLeft className="size-4" /> Sugerencias
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <Avatar id={o.id} name={o.nombre} size={42} />
          <div className="min-w-0">
            <h1 className="text-[18px] leading-tight font-semibold">Ensayo con {oFirst}</h1>
            <p className="truncate text-[13px] text-white/75">
              {o.rol}
              {o.empresaActual ? ` · ${o.empresaActual}` : ""}
            </p>
          </div>
        </div>
      </header>

      <div className="flex-1 space-y-3 px-4 pt-4 pb-4">
        <p className="rounded-2xl border border-line bg-paper px-3.5 py-3 text-[13.5px] leading-snug text-ink-2">
          Estás en {data.event.nombre} y te vas a acercar a {oFirst}. Te responde como lo haría {oFirst}, a partir de su fila del kit, y no te va a dar la razón
          por educación: si suenas a plantilla, lo notarás.
        </p>
        {o.queLeHaceContestar && (
          <p className="px-1 text-[13px] leading-snug text-ink-2">
            <span className="font-medium text-ink">Lo que le hace contestar:</span> «{o.queLeHaceContestar}»
          </p>
        )}

        {turns.map((t, i) =>
          t.role === "user" ? (
            <div key={i} className="ml-10 rounded-[20px] rounded-br-md bg-night px-3.5 py-2.5 text-[14.5px] leading-snug text-white">
              {t.content}
            </div>
          ) : (
            <div key={i} className="mr-8 flex items-end gap-2">
              <Avatar id={o.id} name={o.nombre} size={26} />
              <div
                className={`rounded-[20px] rounded-bl-md border border-line bg-paper px-3.5 py-2.5 text-[14.5px] leading-snug text-ink ${
                  busy && i === turns.length - 1 ? "typing" : ""
                }`}
              >
                {t.content || <span className="text-ink-3">…</span>}
              </div>
            </div>
          ),
        )}
        {fail && <p className="text-[13px] text-hull-ink">No se pudo continuar: {fail}. Vuelve a intentarlo.</p>}
        {via && !busy && <ViaNote via={via} className="px-1" />}

        {userTurns >= 2 && !busy && (
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <GlassButton size="md" onClick={() => navigate(href.sala(ev, me))}>
              Listo, a la sala
            </GlassButton>
            <button
              onClick={() => {
                setTurns([]);
                setVia(null);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[14px] text-ink-2 hover:bg-paper"
            >
              <RotateCcw className="size-4" /> Empezar de nuevo
            </button>
          </div>
        )}
        <div ref={end} />
      </div>

      <div className="sticky bottom-0 z-10 border-t border-line bg-ground/92 px-3 pt-2.5 pb-[calc(env(safe-area-inset-bottom,0px)+12px)] backdrop-blur">
        {turns.length === 0 && data.pitch && (
          <button
            onClick={() => setDraft(data.pitch!.frase)}
            className="mb-2 w-full rounded-2xl border border-dashed border-ice-2 bg-paper px-3 py-2 text-left text-[13px] leading-snug text-ink-2 hover:border-ink-3"
          >
            <span className="font-medium text-ink">Usar la frase sugerida:</span> {data.pitch.frase}
          </button>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
        >
          <label className="sr-only" htmlFor="msg">
            Lo que le dirías
          </label>
          <textarea
            id="msg"
            rows={draft.length > 70 ? 3 : 1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(draft);
              }
            }}
            placeholder={`Lo que le dirías a ${oFirst}…`}
            className="min-h-11 flex-1 resize-none rounded-[22px] border border-line bg-paper px-4 py-2.5 text-[15px] leading-snug outline-none placeholder:text-ink-3 focus:border-ink-3"
          />
          <button
            type="submit"
            disabled={!draft.trim() || busy}
            aria-label="Enviar"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-hull text-white transition-opacity disabled:opacity-35"
          >
            <ArrowUp className="size-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
