import {
  AlertTriangle,
  ArrowRight,
  Check,
  Flag,
  Hash,
  HelpingHand,
  Megaphone,
  Pause,
  Play,
  RefreshCw,
  SendHorizontal,
  SkipForward,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, horaSim, useMinuto, useSala } from "../api.ts";
import { recordarSala } from "../App.tsx";
import { GlassButton, GlassSlideToConfirm } from "../components/liquid-glass";
import { toast } from "../components/liquid-glass/glass-toast";
import { Avatar, Boton, Cargando, Fuente, Pill } from "../components/ui.tsx";
import type { EventoGuion, Mensaje, SalaPublica, TipoEvento } from "../lib/types.ts";
import { enlace, navegar } from "../lib/router.ts";

const ICONO: Record<TipoEvento, LucideIcon> = {
  inicio: Megaphone,
  peticion: HelpingHand,
  cliente: AlertTriangle,
  cambio: RefreshCw,
  recordatorio: Timer,
  cierre: Flag,
};

export function SalaScreen({ id }: { id: string }) {
  const onEvento = useCallback((ev: EventoGuion, de: string) => {
    toast(ev.titulo, { description: `${de.split(" ")[0]}: ${ev.texto.length > 110 ? ev.texto.slice(0, 107) + "…" : ev.texto}` });
  }, []);
  const { sala, escribiendo, error } = useSala(id, onEvento);
  useEffect(() => {
    if (id !== "demo") recordarSala(id);
  }, [id]);

  if (error)
    return (
      <div className="mx-auto max-w-xl px-6 py-20">
        <p className="text-bad">{error}</p>
        <p className="mt-3 text-sm text-ink-2">
          <a className="underline" {...enlace("/demo?minuto=120")}>Abrir la sala de ejemplo a las 11:00</a> ·{" "}
          <a className="underline" {...enlace("/empresa/E008")}>Configurar una nueva</a>
        </p>
      </div>
    );
  if (!sala)
    return (
      <div className="p-10">
        <Cargando texto="Entrando en la sala…" />
      </div>
    );
  return <Sala sala={sala} escribiendo={escribiendo} />;
}

function Sala({ sala, escribiendo }: { sala: SalaPublica; escribiendo: string[] }) {
  const minuto = useMinuto(sala);
  const antesDeEmpezar = sala.estado === "pausada" && sala.mensajes.length === 0;
  const humanos = sala.participantes.filter((p) => p.tipo === "humano");
  const agentes = sala.participantes.filter((p) => p.tipo === "agente");

  return (
    <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-[15rem_minmax(0,1fr)_23rem]">
      {/* Barra lateral del espacio de trabajo */}
      <aside className="scroll-side hidden min-h-0 flex-col overflow-y-auto bg-side text-side-ink lg:flex">
        <div className="border-b border-white/10 px-4 py-3.5">
          <div className="text-[15px] font-semibold">{sala.empresa.nombre}</div>
          <div className="text-xs text-side-ink-2">Primer día · {sala.rol}</div>
        </div>
        <div className="px-2 py-3">
          <div className="px-2 pb-1 text-xs font-medium text-side-ink-2">Canales</div>
          <div className="flex items-center gap-1.5 rounded-md bg-side-2 px-2 py-1 text-sm font-medium">
            <Hash size={14} aria-hidden /> equipo
          </div>
          <div className="flex items-center gap-1.5 px-2 py-1 text-sm text-side-ink-2">
            <Hash size={14} aria-hidden /> {sala.escenario.cliente.empresa.toLowerCase().replace(/\s+/g, "-")}
          </div>
        </div>
        <Personas titulo="Candidatos" items={[...humanos, ...agentes].map((p) => ({ id: p.id, nombre: p.nombre, sub: p.tipo === "humano" ? "tú, en directo" : p.rol, tipo: p.tipo }))} escribiendo={escribiendo} />
        <Personas titulo="De la empresa" items={sala.escenario.npcs.map((n) => ({ id: n.id, nombre: n.nombre, sub: n.cargo, tipo: "npc" as const }))} escribiendo={escribiendo} />
        <p className="mt-auto px-4 pt-6 pb-4 text-xs leading-snug text-side-ink-2">
          Los candidatos son personas reales del dataset interpretadas por Claude a partir de su perfil. El estado vive en el servidor: abrirla a varios humanos es el siguiente paso.
        </p>
      </aside>

      {/* Canal */}
      <section className="flex min-h-[70dvh] flex-col border-line bg-panel lg:min-h-0 lg:border-r" aria-label="Canal #equipo">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div className="min-w-0">
            <h1 className="flex items-center gap-1 text-[15px] font-semibold">
              <Hash size={15} aria-hidden className="text-ink-3" /> equipo
            </h1>
            <p className="truncate text-[13px] text-ink-2">
              {sala.escenario.proyecto.nombre} · cliente {sala.escenario.cliente.nombre}, {sala.escenario.cliente.empresa}
            </p>
          </div>
          {sala.estado === "en_curso" && (
            <Pill tono="ok" className="shrink-0">
              <span className="size-1.5 animate-pulse rounded-full bg-ok" aria-hidden /> En directo
            </Pill>
          )}
          {sala.estado === "pausada" && sala.mensajes.length > 0 && <Pill className="shrink-0">En pausa</Pill>}
          {sala.esDemo && <Pill tono="warn">Sesión de ejemplo guardada</Pill>}
        </header>
        <Mensajes sala={sala} escribiendo={escribiendo} antesDeEmpezar={antesDeEmpezar} />
        <Composer sala={sala} />
      </section>

      {/* Panel derecho */}
      <aside className="min-h-0 overflow-y-auto bg-paper">
        <Reloj sala={sala} minuto={minuto} />
        <Entregable sala={sala} />
        <Uso sala={sala} />
      </aside>
    </div>
  );
}

function Personas({ titulo, items, escribiendo }: { titulo: string; items: { id: string; nombre: string; sub: string; tipo: "humano" | "agente" | "npc" }[]; escribiendo: string[] }) {
  return (
    <div className="px-2 py-2">
      <div className="px-2 pb-1 text-xs font-medium text-side-ink-2">{titulo}</div>
      <ul>
        {items.map((p) => (
          <li key={p.id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
            <span className="relative">
              <Avatar id={p.id} nombre={p.nombre} size={26} tipo={p.tipo} />
              <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-side bg-[oklch(0.75_0.15_150)]" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm leading-tight">{p.nombre}</span>
              <span className="block truncate text-[11px] leading-tight text-side-ink-2">{escribiendo.includes(p.nombre) ? "escribiendo…" : p.sub}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Mensajes({ sala, escribiendo, antesDeEmpezar }: { sala: SalaPublica; escribiendo: string[]; antesDeEmpezar: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const pegado = useRef(true);
  const onScroll = () => {
    const el = ref.current;
    if (el) pegado.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };
  const ultimo = sala.mensajes.at(-1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && pegado.current) el.scrollTop = el.scrollHeight;
  }, [sala.mensajes.length, ultimo?.texto, escribiendo.length]);

  if (antesDeEmpezar) return <Briefing sala={sala} />;

  return (
    <div ref={ref} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto px-2 py-4 sm:px-3">
      <div className="px-3 pb-3 text-center text-xs text-ink-3">Hoy · 09:00, primer día en {sala.empresa.nombre}</div>
      {sala.mensajes.map((m, i) => {
        const prev = sala.mensajes[i - 1];
        const seguido = prev && prev.autor.id === m.autor.id && !m.eventoId && m.minuto - prev.minuto < 4;
        return <Burbuja key={m.id} m={m} sala={sala} seguido={!!seguido} />;
      })}
      <div className="h-6 px-3 pt-1 text-xs text-ink-2" aria-live="polite">
        {escribiendo.length > 0 && (
          <span className="inline-flex items-center gap-2">
            <span className="punto-escribe inline-flex gap-0.5 text-ink-3">
              <span />
              <span />
              <span />
            </span>
            {escribiendo.join(", ")} está escribiendo
          </span>
        )}
      </div>
    </div>
  );
}

function Burbuja({ m, sala, seguido }: { m: Mensaje; sala: SalaPublica; seguido: boolean }) {
  const ev = m.eventoId ? sala.escenario.eventos.find((e) => e.id === m.eventoId) : null;
  if (m.autor.tipo === "sistema")
    return (
      <div className="llega my-3 flex items-center gap-3 px-3 text-xs text-ink-2">
        <span className="h-px flex-1 bg-line" />
        <span className="flex items-center gap-1.5">
          <Check size={13} aria-hidden /> {m.texto}
        </span>
        <span className="h-px flex-1 bg-line" />
      </div>
    );
  const part = sala.participantes.find((p) => p.id === m.autor.id);
  const npc = sala.escenario.npcs.find((n) => n.id === m.autor.id);
  const Icono = ev ? ICONO[ev.tipo] : null;
  const tonoEvento = ev?.tipo === "cliente" ? "bg-bad-soft/70" : ev?.tipo === "cambio" ? "bg-warn-soft" : ev ? "bg-sunk" : "";
  return (
    <div className={`llega group rounded-lg px-3 ${seguido ? "py-0.5" : "mt-2 py-1.5"} ${ev ? `${tonoEvento} my-2 py-2.5` : "hover:bg-sunk/60"}`}>
      {ev && Icono && (
        <div className="mb-1.5 flex items-center gap-1.5 pl-11 text-xs font-medium text-ink-2">
          <Icono size={13} aria-hidden /> {ev.titulo}
          {ev.requisitoNuevo && <span className="font-normal text-ink-3">· nuevo requisito en el entregable</span>}
        </div>
      )}
      <div className="flex gap-3">
        <div className="w-8 shrink-0">{!seguido && <Avatar id={m.autor.id} nombre={m.autor.nombre} size={32} tipo={m.autor.tipo} />}</div>
        <div className="min-w-0 flex-1">
          {!seguido && (
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-sm font-semibold">{m.autor.nombre}</span>
              {npc && <span className="text-xs text-ink-3">{npc.cargo}</span>}
              {part?.tipo === "agente" && <span className="text-xs text-ink-3">{part.rol}</span>}
              <span className="num font-mono text-[11px] text-ink-3">{horaSim(m.minuto)}</span>
              <Fuente fuente={m.fuente} className="ml-0.5" />
            </div>
          )}
          <p className="text-[15px] leading-relaxed whitespace-pre-wrap">
            {m.texto}
            {m.enCurso && <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-pulse bg-accent" aria-hidden />}
          </p>
        </div>
      </div>
    </div>
  );
}

function Briefing({ sala }: { sala: SalaPublica }) {
  const e = sala.escenario;
  const [cargando, setCargando] = useState(false);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-8 sm:px-10">
      <div className="mx-auto max-w-[40rem]">
        <p className="text-sm text-ink-2">
          {sala.empresa.nombre} · {sala.rol}
        </p>
        <h2 className="mt-1 text-[1.6rem] leading-tight font-semibold tracking-[-0.01em]">Tu primer día empieza a las 09:00</h2>
        <p className="mt-3 text-ink-2">{e.proyecto.contexto}</p>
        <p className="mt-3 text-ink-2">
          Tenéis hasta las 12:00 para entregar <span className="font-medium text-ink">«{e.entregable.titulo}»</span>. Durante la mañana irán llegando mensajes de {e.npcs.map((n) => n.nombre.split(" ")[0]).join(" y ")}. Trabajad en este canal y escribid el entregable en el panel de la derecha.
        </p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {sala.participantes.map((p) => (
            <li key={p.id} className="flex items-center gap-3">
              <Avatar id={p.id} nombre={p.nombre} size={34} tipo={p.tipo} />
              <span className="min-w-0 text-sm leading-tight">
                <span className="block font-medium">{p.nombre}</span>
                <span className="block truncate text-ink-2">{p.tipo === "humano" ? "Tú, en directo" : p.rol}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <GlassButton
            size="lg"
            material="tinted"
            className="bg-accent text-white"
            icon={<Play />}
            iconPosition="start"
            disabled={cargando}
            onClick={() => {
              setCargando(true);
              api.accion(sala.id, "iniciar").finally(() => setCargando(false));
            }}
          >
            Empezar el día
          </GlassButton>
          <span className="text-sm text-ink-2">3 horas simuladas en {Math.round((sala.msPorMinuto * 180) / 60000)} minutos reales</span>
        </div>
      </div>
    </div>
  );
}

function Composer({ sala }: { sala: SalaPublica }) {
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const abierto = ["en_curso", "pausada", "entregada", "tiempo_agotado"].includes(sala.estado) && !sala.esDemo && !(sala.estado === "pausada" && sala.mensajes.length === 0);
  const enviar = async () => {
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true);
    setTexto("");
    try {
      await api.mensaje(sala.id, t);
    } catch (e) {
      toast((e as Error).message);
      setTexto(t);
    } finally {
      setEnviando(false);
    }
  };
  const nombres = sala.participantes.filter((p) => p.tipo === "agente").map((p) => p.nombre.split(" ")[0]);
  return (
    <div className="border-t border-line px-4 py-3">
      <div className={`flex items-end gap-2 rounded-xl border bg-paper px-3 py-2 transition-colors ${abierto ? "border-line-2 focus-within:border-accent" : "border-line opacity-60"}`}>
        <textarea
          rows={1}
          value={texto}
          disabled={!abierto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void enviar();
            }
          }}
          placeholder={abierto ? `Escribe a #equipo… menciona a ${nombres[0] ?? "alguien"} o a ${sala.escenario.npcs[0].nombre.split(" ")[0]} por su nombre` : sala.esDemo ? "Sesión de ejemplo: solo lectura" : "El canal se abre al empezar el día"}
          aria-label="Mensaje para #equipo"
          className="max-h-40 min-h-7 flex-1 resize-none bg-transparent py-1 text-[15px] leading-relaxed placeholder:text-ink-3 focus:outline-none"
          style={{ fieldSizing: "content" } as React.CSSProperties}
        />
        <button
          type="button"
          onClick={() => void enviar()}
          disabled={!abierto || !texto.trim()}
          aria-label="Enviar"
          className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-white transition-colors hover:bg-accent-2 disabled:bg-line disabled:text-ink-3"
        >
          <SendHorizontal size={16} />
        </button>
      </div>
      <p className="mt-1.5 px-1 text-[11px] text-ink-3">Intro para enviar · Mayús+Intro para salto de línea</p>
    </div>
  );
}

function Reloj({ sala, minuto }: { sala: SalaPublica; minuto: number }) {
  const restante = Math.max(0, 180 - minuto);
  const h = Math.floor(restante / 60);
  const mm = Math.floor(restante % 60);
  const siguiente = sala.escenario.eventos.find((e) => !sala.eventosLanzados.includes(e.id));
  const vivo = sala.estado === "en_curso" || sala.estado === "pausada";
  return (
    <section className="border-b border-line px-5 py-4" aria-label="Reloj de la simulación">
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="num font-mono text-[2.6rem] leading-none font-medium tracking-[-0.03em]">{horaSim(minuto)}</div>
          <div className="mt-1.5 text-[13px] text-ink-2">
            {sala.estado === "entregada" || sala.estado === "cerrada" || sala.estado === "evaluando"
              ? `Entregado a las ${horaSim(sala.entregadoMin ?? minuto)}`
              : sala.estado === "tiempo_agotado"
                ? "Se acabó el tiempo"
                : `Quedan ${h ? `${h} h` : ""}${h && mm ? " " : ""}${mm || !h ? `${mm} min` : ""} de jornada`}
          </div>
        </div>
        {vivo && !sala.esDemo && (
          <div className="flex gap-1.5">
            {sala.estado === "en_curso" ? (
              <Boton aria-label="Pausar" title="Pausar" onClick={() => api.accion(sala.id, "pausar")} className="px-2.5">
                <Pause />
              </Boton>
            ) : (
              <Boton aria-label="Reanudar" title="Reanudar" onClick={() => api.accion(sala.id, "iniciar")} className="px-2.5" disabled={sala.mensajes.length === 0}>
                <Play />
              </Boton>
            )}
            <Boton title={siguiente ? `Saltar a ${horaSim(siguiente.minuto)}: ${siguiente.titulo}` : "No quedan eventos"} onClick={() => api.accion(sala.id, "avanzar")} disabled={!siguiente || sala.mensajes.length === 0}>
              <SkipForward /> Siguiente
            </Boton>
          </div>
        )}
      </div>
      {/* Línea del día con los eventos del guion */}
      <div className="relative mt-4 h-6" aria-hidden>
        <div className="absolute top-2.5 right-0 left-0 h-1 rounded-full bg-line" />
        <div className="absolute top-2.5 left-0 h-1 rounded-full bg-accent transition-[width] duration-300" style={{ width: `${(minuto / 180) * 100}%` }} />
        {sala.escenario.eventos.map((e) => {
          const hecho = sala.eventosLanzados.includes(e.id);
          return (
            <span
              key={e.id}
              title={`${horaSim(e.minuto)} · ${e.titulo}`}
              className={`absolute top-1.5 size-3 -translate-x-1/2 rounded-full border-2 ${hecho ? "border-accent bg-accent" : "border-line-2 bg-paper"}`}
              style={{ left: `${(e.minuto / 180) * 100}%` }}
            />
          );
        })}
      </div>
      <div className="flex justify-between font-mono text-[11px] text-ink-3">
        <span>09:00</span>
        <span>10:30</span>
        <span>12:00</span>
      </div>
      {siguiente && vivo && (
        <p className="mt-2 text-xs text-ink-2">
          Próximo aviso hacia las <span className="num font-mono">{horaSim(siguiente.minuto)}</span>
        </p>
      )}
    </section>
  );
}

function Entregable({ sala }: { sala: SalaPublica }) {
  const e = sala.escenario.entregable;
  const nuevos = new Set(sala.escenario.eventos.map((x) => x.requisitoNuevo).filter(Boolean));
  const [texto, setTexto] = useState(sala.borrador);
  const editando = useRef(false);
  const t = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!editando.current) setTexto(sala.borrador);
  }, [sala.borrador]);
  const cambiar = (v: string) => {
    setTexto(v);
    editando.current = true;
    clearTimeout(t.current);
    t.current = window.setTimeout(() => {
      api.borrador(sala.id, v).finally(() => (editando.current = false));
    }, 600);
  };
  const editable = !sala.esDemo && ["en_curso", "pausada", "tiempo_agotado"].includes(sala.estado) && sala.mensajes.length > 0;
  const [cerrando, setCerrando] = useState(false);

  return (
    <section className="px-5 py-4" aria-label="Entregable">
      <h2 className="text-[13px] font-semibold text-ink-2">Entregable</h2>
      <p className="mt-1 text-[15px] leading-snug font-semibold">{e.titulo}</p>
      <p className="mt-1 text-[13px] leading-snug text-ink-2">{e.descripcion}</p>
      <ul className="mt-3 space-y-1.5">
        {e.requisitos.map((r) => (
          <li key={r} className={`flex gap-2 rounded-md text-[13px] leading-snug ${nuevos.has(r) ? "resalta" : ""}`}>
            <span className="mt-[3px] grid size-3.5 shrink-0 place-items-center rounded-[4px] border border-line-2" aria-hidden />
            <span>
              {r}
              {nuevos.has(r) && (
                <Pill tono="warn" className="ml-1.5 align-[1px]">
                  nuevo
                </Pill>
              )}
            </span>
          </li>
        ))}
      </ul>
      <label htmlFor="borrador" className="mt-4 block text-[13px] font-medium">
        Borrador compartido
      </label>
      <textarea
        id="borrador"
        value={texto}
        onChange={(ev) => cambiar(ev.target.value)}
        disabled={!editable}
        placeholder={editable ? "Escribid aquí lo que enviaréis al cliente. Los demás candidatos lo leen." : "Se abre al empezar el día"}
        className="mt-1.5 h-44 w-full resize-y rounded-lg border border-line bg-panel px-3 py-2 text-[13px] leading-relaxed placeholder:text-ink-3 focus:border-accent focus:outline-none disabled:opacity-70"
      />

      <div className="mt-4">
        {editable && (
          <div className="rounded-full bg-[oklch(0.91_0.02_60)] p-1">
          <GlassSlideToConfirm onConfirm={() => api.accion(sala.id, "entregar")} pendingLabel="Entregando…" successLabel="Entregado" resetAfter={0} fillClassName="bg-accent text-white">
            Desliza para entregar
          </GlassSlideToConfirm>
          </div>
        )}
        {(sala.estado === "entregada" || (sala.estado === "tiempo_agotado" && !editable)) && !sala.esDemo && (
          <GlassButton
            size="lg"
            material="tinted"
            className="w-full bg-accent text-white"
            disabled={cerrando}
            onClick={() => {
              setCerrando(true);
              api.accion(sala.id, "cerrar");
            }}
          >
            Cerrar el día y evaluar
          </GlassButton>
        )}
        {sala.estado === "evaluando" && (
          <div className="rounded-xl border border-line bg-panel p-4">
            <Cargando texto="Evaluando la sesión y preparando las cohortes…" />
            <p className="mt-2 text-xs text-ink-3">Claude lee el canal completo, puntúa con citas literales y comprobamos cada cita contra el registro.</p>
          </div>
        )}
        {sala.estado === "cerrada" && (
          <div className="space-y-2">
            <GlassButton size="lg" material="tinted" className="w-full bg-accent text-white" icon={<ArrowRight />} onClick={() => navegar(`/informe/${sala.id}`)}>
              Ver informes
            </GlassButton>
            {sala.esDemo && (
              <Boton className="w-full" onClick={() => navegar("/demo?minuto=120")}>
                Repetir desde las 11:00 en directo
              </Boton>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function Uso({ sala }: { sala: SalaPublica }) {
  const u = sala.uso;
  return (
    <p className="border-t border-line px-5 py-3 text-xs leading-relaxed text-ink-3">
      {sala.respaldo ? "Sala en modo respaldo: guion fijo, sin llamadas a Claude." : `Escenario ${sala.escenario.generadoPor === "claude" ? "generado por Claude" : "de respaldo"}.`}{" "}
      {u.llamadas > 0 && (
        <span className="num">
          {u.llamadas} llamadas a Claude en esta sala · {u.costeUsd.toFixed(3)} $
          {u.tokensCache > 0 && ` · ${u.tokensCache.toLocaleString("es-ES")} tokens de caché`}
        </span>
      )}
      {u.respaldo > 0 && <span className="num"> · {u.respaldo} respuestas de respaldo</span>}
    </p>
  );
}
