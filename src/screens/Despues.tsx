import { useEffect, useState } from "react";
import { BellRing, Check, ChevronRight, Copy, PenLine } from "lucide-react";
import { GlassButton, GlassTabs } from "../components/liquid-glass";
import { Avatar, ErrorBox, Link, Loading, ViaNote } from "../components/ui";
import { api, type Bootstrap } from "../lib/api";
import { href } from "../lib/router";
import type { Conversation, Stats, Via } from "../lib/types";
import { usePair } from "./Ensayo";
import { useSuggestions } from "./Sugerencias";

function useStats() {
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => {
    api.bootstrap().then((b: Bootstrap) => setS(b.stats), () => {});
  }, []);
  return s;
}

const fmt = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });

export function Despues({ ev, me, other }: { ev: string; me: string; other?: string }) {
  return other ? <FollowUp ev={ev} me={me} other={other} /> : <Lista ev={ev} me={me} />;
}

function Lista({ ev, me }: { ev: string; me: string }) {
  const { data, error } = useSuggestions(ev, me);
  const [convs, setConvs] = useState<Record<string, Conversation> | null>(null);
  const stats = useStats();
  useEffect(() => {
    api.conversations(ev, me).then(setConvs, () => setConvs({}));
  }, [ev, me]);
  if (error) return <ErrorBox error={error} />;
  if (!data || !convs) return <Loading label="Cargando tus conversaciones…" />;
  const talked = data.matches.filter((m) => convs[m.persona.id]?.hablado);

  return (
    <div className="px-4 pt-5">
      <div className="px-1">
        <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em]">Después del evento</h1>
        {stats && (
          <p className="mt-1.5 text-[14px] leading-snug text-ink-2">
            En el kit, {stats.eventosSinContacto6m} de {stats.relacionesEnEventos} relaciones nacidas en eventos llevan más de seis meses sin contacto. Que no te pase.
          </p>
        )}
      </div>

      {talked.length === 0 ? (
        <div className="mt-5 rounded-[22px] border border-line bg-paper p-4 text-[14.5px] leading-snug text-ink-2">
          Aún no has marcado ninguna conversación. En{" "}
          <Link to={href.sala(ev, me)} className="font-semibold text-ink underline">
            la sala
          </Link>
          , desliza cuando hables con alguien y aquí prepararás el seguimiento.
        </div>
      ) : (
        <ul className="mt-5 overflow-hidden rounded-[22px] border border-line bg-paper">
          {talked.map((m, i) => {
            const c = convs[m.persona.id];
            return (
              <li key={m.persona.id} className={i ? "border-t border-line" : ""}>
                <Link to={href.despues(ev, me, m.persona.id)} className="flex items-center gap-3 px-4 py-3 hover:bg-ground">
                  <Avatar id={m.persona.id} name={m.persona.nombre} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{m.persona.nombre}</span>
                    <span className="mt-0.5 block truncate text-[13px] text-ink-2">
                      {c.recordatorio ? `Recordatorio: ${fmt(c.recordatorio)}` : c.mensaje ? "Mensaje redactado, sin recordatorio" : "Falta el mensaje de seguimiento"}
                    </span>
                  </span>
                  {c.recordatorio ? <BellRing className="size-4 text-ok" /> : <ChevronRight className="size-4 text-ink-3" />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

type When = "1" | "3" | "7";

function FollowUp({ ev, me, other }: { ev: string; me: string; other: string }) {
  const { data, error } = usePair(ev, me, other);
  const [notas, setNotas] = useState("");
  const [msg, setMsg] = useState("");
  const [via, setVia] = useState<Via | null>(null);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const [when, setWhen] = useState<When>("3");
  const [saved, setSaved] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const c = data?.conversation;
    if (!c) return;
    if (c.notas) setNotas(c.notas);
    if (c.mensaje) {
      setMsg(c.mensaje);
      setVia(c.mensajeVia ?? null);
    }
    if (c.recordatorio) setSaved(c.recordatorio);
  }, [data]);

  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading label="Cargando…" />;
  const o = data.match.persona;
  const oFirst = o.nombre.split(" ")[0];

  async function draft() {
    setBusy(true);
    setFail(null);
    try {
      const r = await api.followup(ev, me, other, notas);
      setMsg(r.mensaje);
      setVia(r.via);
    } catch (e) {
      setFail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remind() {
    const d = new Date();
    d.setDate(d.getDate() + Number(when));
    d.setHours(9, 0, 0, 0);
    const c = await api.saveConversation(ev, me, other, { recordatorio: d.toISOString(), mensaje: msg, hablado: true });
    setSaved(c.recordatorio ?? null);
  }

  return (
    <div className="space-y-4 px-4 pt-5">
      <div className="flex items-center gap-3 px-1">
        <Avatar id={o.id} name={o.nombre} size={44} />
        <div className="min-w-0">
          <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.01em]">Seguimiento a {oFirst}</h1>
          <p className="truncate text-[13.5px] text-ink-2">
            {o.rol}
            {o.empresaActual ? ` · ${o.empresaActual}` : ""}
          </p>
        </div>
      </div>

      <section className="rounded-[22px] border border-line bg-paper p-4">
        <label htmlFor="notas" className="text-[15px] font-semibold">
          ¿De qué hablasteis?
        </label>
        <p className="mt-0.5 text-[13px] text-ink-2">Una línea basta. Si lo dejas vacío, usamos las razones para hablar.</p>
        <textarea
          id="notas"
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          rows={3}
          placeholder={`Por ejemplo: me contó cómo son las pruebas técnicas y quedó en pasarme el contacto de su equipo`}
          className="mt-3 w-full resize-none rounded-2xl border border-line bg-ground px-3.5 py-3 text-[14.5px] leading-snug outline-none placeholder:text-ink-3 focus:border-ink-3"
        />
        <div className="mt-3">
          <GlassButton size="md" icon={<PenLine />} iconPosition="start" onClick={draft} disabled={busy}>
            {busy ? "Redactando…" : msg ? "Volver a redactar" : "Redactar el mensaje"}
          </GlassButton>
        </div>
        {fail && <p className="mt-2 text-[13px] text-hull-ink">No se pudo redactar: {fail}.</p>}
      </section>

      {msg && (
        <section className="rise rounded-[22px] border border-line bg-paper p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-semibold">Mensaje para {oFirst}</h2>
            {via && <ViaNote via={via} />}
          </div>
          <textarea
            aria-label={`Mensaje para ${oFirst}`}
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            rows={7}
            className="mt-2.5 w-full resize-none rounded-2xl border border-line bg-ground px-3.5 py-3 text-[14.5px] leading-[1.5] outline-none focus:border-ink-3"
          />
          <p className="mt-1.5 text-[12.5px] leading-snug text-ink-2">Lo que le hace contestar: «{o.queLeHaceContestar}»</p>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(msg);
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              } catch {
                setCopied(false);
              }
            }}
            className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-medium text-ink-2 hover:text-ink"
          >
            {copied ? <Check className="size-4 text-ok" /> : <Copy className="size-4" />} {copied ? "Copiado" : "Copiar mensaje"}
          </button>

          <div className="mt-4 border-t border-line pt-4">
            <h3 className="text-[15px] font-semibold">Recuérdamelo</h3>
            {saved ? (
              <p className="mt-1.5 flex items-center gap-2 text-[14.5px] text-ok">
                <BellRing className="size-4" /> Te avisaremos el {fmt(saved)}.
              </p>
            ) : (
              <div className="mt-2.5 flex flex-wrap items-center gap-3">
                <GlassTabs<When>
                  aria-label="Cuándo recordártelo"
                  size="sm"
                  value={when}
                  onValueChange={setWhen}
                  options={[
                    { value: "1", label: "Mañana" },
                    { value: "3", label: "En 3 días" },
                    { value: "7", label: "En una semana" },
                  ]}
                />
                <button onClick={remind} className="rounded-full bg-night px-4 py-2 text-[14px] font-semibold text-white hover:bg-night-2">
                  Guardar
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      <Link to={href.despues(ev, me)} className="block px-1 text-[13.5px] font-medium text-ink-2 hover:text-ink">
        Ver todas tus conversaciones
      </Link>
    </div>
  );
}
