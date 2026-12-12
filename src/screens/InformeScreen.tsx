import { ClipboardCopy, MessageSquareQuote, ShieldAlert, ShieldCheck, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { api, horaSim } from "../api.ts";
import { GlassTabs } from "../components/liquid-glass";
import { toast } from "../components/liquid-glass/glass-toast";
import { Avatar, Boton, Cargando, Fuente, Pill } from "../components/ui.tsx";
import type { InformeCandidato, SalaPublica } from "../lib/types.ts";
import { enlace, navegar } from "../lib/router.ts";

const DIM: Record<string, string> = {
  impulso: "Impulso",
  liderazgo: "Liderazgo",
  resolucion: "Resolución de problemas",
  adaptabilidad: "Adaptabilidad",
  comunicacion: "Comunicación",
  colaboracion: "Colaboración",
};
const DIM_CORTO: Record<string, string> = { ...DIM, resolucion: "Resolución" };

const RECO = {
  avanzar: { texto: "Avanzar", tono: "ok" as const },
  dudas: { texto: "Con dudas", tono: "warn" as const },
  no_avanzar: { texto: "No avanzar", tono: "bad" as const },
};

export function InformeScreen({ id, vista, candidato }: { id: string; vista: "empresa" | "candidatos"; candidato: string | null }) {
  const [sala, setSala] = useState<(SalaPublica & { relacionesAntes: number }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.sala(id).then(setSala).catch((e) => setError(e.message));
  }, [id]);

  if (error)
    return (
      <div className="mx-auto max-w-xl px-6 py-20">
        <p className="text-bad">{error}</p>
        <a className="mt-3 inline-block text-sm underline" {...enlace("/informe/demo")}>
          Ver los informes de la sesión de ejemplo
        </a>
      </div>
    );
  if (!sala)
    return (
      <div className="p-10">
        <Cargando texto="Cargando informe…" />
      </div>
    );
  if (!sala.informe)
    return (
      <div className="mx-auto max-w-xl px-6 py-20">
        <h1 className="text-xl font-semibold">Esta sesión aún no tiene informe</h1>
        <p className="mt-2 text-ink-2">Los informes se generan al cerrar el día desde la sala.</p>
        <div className="mt-5 flex gap-2">
          <Boton variante="primario" onClick={() => navegar(`/sala/${id}`)}>
            Volver a la sala
          </Boton>
          <Boton onClick={() => navegar("/informe/demo")}>Ver el ejemplo</Boton>
        </div>
      </div>
    );

  const base = `/informe/${id}`;
  return (
    <div className="mx-auto max-w-[78rem] px-4 py-7 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-2">
            {sala.empresa.nombre} · {sala.rol} · {sala.escenario.entregable.titulo}
          </p>
          <h1 className="mt-1 text-[1.9rem] leading-tight font-semibold tracking-[-0.015em]">{vista === "empresa" ? "Informe para la empresa" : "Informe para cada candidato"}</h1>
        </div>
        <GlassTabs
          aria-label="Destinatario del informe"
          size="md"
          value={vista}
          onValueChange={(v) => navegar(`${base}?vista=${v}`, true)}
          options={[
            { value: "empresa", label: "Para la empresa" },
            { value: "candidatos", label: "Para los candidatos" },
          ]}
        />
      </div>
      {sala.esDemo && <p className="mt-2 text-[13px] text-ink-3">Sesión de ejemplo guardada de una ejecución real de la app.</p>}
      {vista === "empresa" ? <VistaEmpresa sala={sala} sel={candidato} base={base} /> : <VistaCandidatos sala={sala} sel={candidato} base={base} />}
    </div>
  );
}

function Nota({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-2" aria-label={`${n} de 5`}>
      <span className="flex gap-[3px]" aria-hidden>
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={`h-3.5 w-1.5 rounded-[2px] ${i <= n ? (n >= 4 ? "bg-ok" : n === 3 ? "bg-ink-2" : "bg-warn") : "bg-line"}`} />
        ))}
      </span>
      <span className="num font-mono text-xs text-ink-2">{n}</span>
    </span>
  );
}

function VistaEmpresa({ sala, sel, base }: { sala: SalaPublica; sel: string | null; base: string }) {
  const inf = sala.informe!;
  const actual = inf.candidatos.find((c) => c.id === sel) ?? inf.candidatos[0];
  const rol = (id: string) => sala.participantes.find((p) => p.id === id)?.rol ?? "";
  return (
    <>
      <div className="mt-5 flex max-w-[72ch] items-start gap-3">
        <p className="text-[1.05rem] leading-relaxed">{inf.resumen}</p>
      </div>
      <div className="mt-2 flex items-center gap-3 text-xs text-ink-3">
        <Fuente fuente={inf.generadoPor} />
        {inf.modelo && <span className="font-mono whitespace-nowrap">{inf.modelo}</span>}
        <span>Notas de 1 a 5 sobre lo que cada persona hizo en el canal, no sobre su CV.</span>
      </div>

      <div className="mt-6 overflow-x-auto rounded-xl border border-line bg-panel">
        <table className="w-full min-w-[58rem] text-left text-sm">
          <thead className="text-xs text-ink-3">
            <tr className="border-b border-line">
              <th className="py-2.5 pl-4 font-medium">Candidato</th>
              {Object.entries(DIM_CORTO).map(([k, v]) => (
                <th key={k} className="py-2.5 font-medium">
                  {v}
                </th>
              ))}
              <th className="py-2.5 font-medium">Media</th>
              <th className="py-2.5 pr-4 font-medium">Recomendación</th>
            </tr>
          </thead>
          <tbody>
            {inf.candidatos.map((c) => {
              const media = c.puntuaciones.reduce((a, b) => a + b.nota, 0) / c.puntuaciones.length;
              const activo = c.id === actual.id;
              return (
                <tr
                  key={c.id}
                  onClick={() => navegar(`${base}?vista=empresa&c=${c.id}`, true)}
                  className={`cursor-pointer border-b border-line last:border-0 ${activo ? "bg-accent-soft/50" : "hover:bg-sunk/70"}`}
                  aria-selected={activo}
                >
                  <td className="py-3 pr-3 pl-4">
                    <div className="flex items-center gap-2.5">
                      <Avatar id={c.id} nombre={c.nombre} size={30} tipo={c.id === "tu" ? "humano" : "agente"} />
                      <div className="min-w-0">
                        <div className="font-medium">{c.nombre}</div>
                        <div className="max-w-[16rem] truncate text-xs text-ink-2">{c.id === "tu" ? "En directo" : rol(c.id)}</div>
                      </div>
                    </div>
                  </td>
                  {c.puntuaciones.map((p) => (
                    <td key={p.dimension} className="py-3 pr-2">
                      <Nota n={p.nota} />
                    </td>
                  ))}
                  <td className="num py-3 font-mono text-[13px] font-medium">{media.toFixed(1)}</td>
                  <td className="py-3 pr-4">
                    <Pill tono={RECO[c.recomendacion].tono}>{RECO[c.recomendacion].texto}</Pill>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Detalle c={actual} rol={actual.id === "tu" ? "En directo" : rol(actual.id)} />
    </>
  );
}

function Detalle({ c, rol }: { c: InformeCandidato; rol: string }) {
  const s = c.senales;
  return (
    <section className="llega mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]" key={c.id} aria-label={`Detalle de ${c.nombre}`}>
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          <Avatar id={c.id} nombre={c.nombre} size={40} tipo={c.id === "tu" ? "humano" : "agente"} />
          <div>
            <h2 className="text-xl font-semibold">{c.nombre}</h2>
            <p className="text-[13px] text-ink-2">{rol}</p>
          </div>
        </div>
        <dl className="mt-5 divide-y divide-line border-y border-line">
          {c.puntuaciones.map((p) => (
            <div key={p.dimension} className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt>
                <div className="text-sm font-medium">{DIM[p.dimension]}</div>
                <div className="mt-1">
                  <Nota n={p.nota} />
                </div>
              </dt>
              <dd className="space-y-3">
                {p.evidencias.length === 0 && <p className="text-[13px] text-ink-3">Sin evidencias en el canal.</p>}
                {p.evidencias.map((e, i) => (
                  <figure key={i}>
                    <blockquote className="font-serif text-[1.05rem] leading-snug italic">«{e.cita}»</blockquote>
                    <figcaption className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-2">
                      {e.verificada ? (
                        <span className="inline-flex items-center gap-1 text-ok" title="La cita aparece literalmente en un mensaje de esta persona">
                          <ShieldCheck size={13} aria-hidden /> {e.minuto != null ? horaSim(e.minuto) : ""} · comprobada en el canal
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-warn" title="No aparece literal en el registro: posible paráfrasis">
                          <ShieldAlert size={13} aria-hidden /> no literal
                        </span>
                      )}
                      <span>{e.comentario}</span>
                    </figcaption>
                  </figure>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <aside className="space-y-6 lg:sticky lg:top-6 lg:self-start">
        <div>
          <h3 className="text-[13px] font-semibold text-ink-2">Recomendación</h3>
          <div className="mt-1.5">
            <Pill tono={RECO[c.recomendacion].tono}>{RECO[c.recomendacion].texto}</Pill>
          </div>
          <p className="mt-2 text-sm leading-relaxed">{c.justificacion}</p>
        </div>
        <div>
          <h3 className="text-[13px] font-semibold text-ink-2">Fortalezas</h3>
          <ul className="mt-1.5 space-y-1.5 text-sm leading-snug">
            {c.fortalezas.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-[13px] font-semibold text-ink-2">Riesgos</h3>
          <ul className="mt-1.5 space-y-1.5 text-sm leading-snug">
            {c.riesgos.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-line bg-panel p-4">
          <h3 className="text-[13px] font-semibold text-ink-2">Señales medidas en el canal</h3>
          <dl className="mt-2 space-y-1.5 text-sm">
            <Fila k="Mensajes" v={String(s.mensajes)} />
            <Fila k="Eventos respondidos" v={`${s.eventosRespondidos} de ${s.eventosTotales}`} />
            <Fila k="Reacción media" v={s.reaccionMediaMin != null ? `${s.reaccionMediaMin} min` : "—"} />
            <Fila k="Mensajes que nombran a alguien" v={String(s.menciones)} />
          </dl>
          <p className="mt-2 text-xs leading-snug text-ink-3">Calculadas sin modelo, a partir del registro de la sala.</p>
        </div>
      </aside>
    </section>
  );
}

const Fila = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between gap-3">
    <dt className="text-ink-2">{k}</dt>
    <dd className="num font-mono text-[13px]">{v}</dd>
  </div>
);

function VistaCandidatos({ sala, sel, base }: { sala: SalaPublica & { relacionesAntes?: number }; sel: string | null; base: string }) {
  const inf = sala.informe!;
  const actual = inf.cohortes.find((c) => c.id === sel) ?? inf.cohortes[0];
  const part = (id: string) => sala.participantes.find((p) => p.id === id);
  const totalConexiones = new Set(inf.cohortes.flatMap((c) => c.conexiones.map((x) => [c.id, x.conId].sort().join("-")))).size;
  const n = sala.participantes.length;
  return (
    <>
      <p className="mt-5 max-w-[72ch] text-[1.05rem] leading-relaxed">
        Antes de hoy, entre los <span className="num">{n - 1}</span> candidatos del dataset de esta sala había <span className="num font-semibold">{inf.relacionesAntes}</span>{" "}
        {inf.relacionesAntes === 1 ? "relación" : "relaciones"} en el grafo. Salen del día con <span className="num font-semibold">{totalConexiones}</span> conexiones sugeridas, cada una con un motivo
        que se ha visto trabajando.
      </p>
      <div className="mt-2 text-xs text-ink-3">
        <Fuente fuente={inf.cohorteFuente} /> <span className="ml-2">Datos en común sacados del dataset (empresas objetivo, ciudad, qué ofrece y qué busca cada uno).</span>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <nav aria-label="Candidatos" className="flex gap-1 overflow-x-auto lg:block lg:space-y-1">
          {inf.cohortes.map((c) => {
            const activo = c.id === actual.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => navegar(`${base}?vista=candidatos&c=${c.id}`, true)}
                aria-current={activo}
                className={`flex w-full shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors lg:shrink ${activo ? "bg-panel ring-1 ring-line" : "hover:bg-sunk"}`}
              >
                <Avatar id={c.id} nombre={c.nombre} size={30} tipo={c.id === "tu" ? "humano" : "agente"} />
                <span className="min-w-0">
                  <span className={`block truncate text-sm ${activo ? "font-semibold" : "font-medium"}`}>{c.nombre}</span>
                  <span className="block truncate text-xs text-ink-3">{c.id === "tu" ? "En directo" : part(c.id)?.rol}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <section className="llega min-w-0" key={actual.id}>
          <h2 className="text-xl font-semibold">Hola, {actual.nombre.split(" ")[0]}. Esta es tu cohorte de {sala.empresa.nombre}.</h2>
          <p className="mt-2 max-w-[68ch] leading-relaxed text-ink-2">{actual.comoTrabajaste}</p>
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {actual.conexiones.map((x) => {
              const p = part(x.conId);
              return (
                <li key={x.conId} className="grid gap-5 py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
                  <div>
                    <div className="flex items-center gap-3">
                      <Avatar id={x.conId} nombre={x.nombre} size={36} tipo={x.conId === "tu" ? "humano" : "agente"} />
                      <div>
                        <div className="font-semibold">{x.nombre}</div>
                        <div className="text-[13px] text-ink-2">{x.conId === "tu" ? "Candidato/a en directo" : p?.rol}</div>
                      </div>
                    </div>
                    <p className="mt-3 leading-relaxed">{x.porQue}</p>
                    {x.enComun.length > 0 && (
                      <ul className="mt-3 flex flex-wrap gap-1.5">
                        {x.enComun.map((t) => (
                          <li key={t}>
                            <Pill className="whitespace-normal">{t}</Pill>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <figure className="rounded-xl bg-sunk p-4">
                    <figcaption className="flex items-center justify-between gap-2 text-xs font-medium text-ink-2">
                      <span className="inline-flex items-center gap-1.5">
                        <MessageSquareQuote size={14} aria-hidden /> Borrador para {x.nombre.split(" ")[0]}
                      </span>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-line/60 hover:text-ink"
                        onClick={() => {
                          navigator.clipboard?.writeText(x.borradorMensaje).then(
                            () => toast("Mensaje copiado"),
                            () => toast("No se pudo copiar"),
                          );
                        }}
                      >
                        <ClipboardCopy size={13} aria-hidden /> Copiar
                      </button>
                    </figcaption>
                    <p className="mt-2 text-[14px] leading-relaxed whitespace-pre-wrap">{x.borradorMensaje}</p>
                    <div className="mt-3 flex items-center gap-1.5 text-xs text-ink-3">
                      <UserPlus size={13} aria-hidden /> Se envía cuando los dos aceptáis la conexión
                    </div>
                  </figure>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </>
  );
}
