import { useEffect, useState } from "react";
import { ArrowLeft, Building2, Users } from "lucide-react";
import { GlassTabs } from "../components/liquid-glass";
import { Avatar, ErrorBox, Link, Loading, ResetButton } from "../components/ui";
import { Logo } from "./Narrative";
import { api, type Bootstrap, type OrganizerResponse } from "../lib/api";
import { href, navigate } from "../lib/router";

function Metric({ n, of, label }: { n: number; of?: number; label: string }) {
  return (
    <div className="px-5 py-4">
      <p className="num text-[22px] leading-none font-semibold text-ink">
        {n}
        {of !== undefined && <span className="text-[15px] font-medium text-ink-3"> de {of}</span>}
      </p>
      <p className="mt-1.5 text-[13.5px] leading-snug text-ink-2">{label}</p>
    </div>
  );
}

export function Organizador({ ev, empresa, boot }: { ev: string; empresa?: string; boot: Bootstrap | null }) {
  const [data, setData] = useState<OrganizerResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    api.organizer(ev, empresa).then(setData, (e: Error) => setError(e.message));
  }, [ev, empresa]);

  const events = boot?.events ?? [];
  const max = Math.max(1, ...(data?.companies.map((c) => c.interesados) ?? [1]));
  const sel = data?.selected;
  const demo = events.find((e) => e.id === ev)?.demo[0]?.id;

  return (
    <div className="min-h-dvh">
      <header className="floes text-white">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-6 pt-5 pb-5 lg:px-10">
          <div className="flex items-center gap-5">
            <Link to="/" className="text-white [&_rect]:fill-white/15">
              <Logo />
            </Link>
            <span className="hidden text-[14px] text-white/70 sm:inline">Panel para organizadores y empresas expositoras</span>
          </div>
          {events.length > 0 && (
            <GlassTabs
              aria-label="Evento"
              size="md"
              value={ev}
              onValueChange={(v) => navigate(href.organizador(v))}
              options={events.map((e) => ({ value: e.id, label: e.nombre }))}
            />
          )}
        </div>
        <div className="mx-auto max-w-[1240px] px-6 pt-4 pb-9 lg:px-10">
          <h1 className="text-[clamp(1.9rem,3.4vw,2.8rem)] leading-[1.05] font-semibold tracking-[-0.025em]">Quién viene a buscar a cada empresa</h1>
          <p className="mt-2 max-w-[60ch] text-[16px] leading-snug text-white/75">
            {data ? `${data.event.nombre} · ${data.event.lugar} · ${data.event.fecha}. ` : ""}
            Cada asistente dice en qué empresas quiere conocer a alguien. Para un expositor, eso es una lista de conversaciones con intención antes de abrir el stand.
          </p>
        </div>
      </header>

      {error && <ErrorBox error={error} />}
      {!data && !error && <Loading label="Calculando la demanda del evento…" />}

      {data && (
        <main className="mx-auto max-w-[1240px] px-6 pt-6 pb-14 lg:px-10">
          <div className="grid grid-cols-2 divide-line overflow-hidden rounded-[20px] border border-line bg-paper sm:grid-cols-3 lg:grid-cols-6 lg:divide-x [&>*]:border-line max-lg:[&>*]:border-b">
            <Metric n={data.metrics.nombranEmpresa} of={data.N} label="nombran empresas donde quieren conocer a alguien" />
            <Metric n={data.metrics.quierenEmpresaEnSala} of={data.N} label="tienen en la sala a alguien de una de esas empresas" />
            <Metric n={data.metrics.conSinergiaFuerte} of={data.N} label="tienen al menos una sinergia fuerte (40 puntos o más)" />
            <Metric n={data.metrics.contratando} of={data.N} label="contratan ahora o en los próximos 6 meses" />
            <Metric n={data.metrics.buscanCambio} of={data.N} label="quieren cambiar de trabajo" />
            <Metric n={data.metrics.incomodos} of={data.N} label="se sienten incómodos haciendo networking (1-2 de 5)" />
          </div>

          <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <section aria-labelledby="ranking">
              <h2 id="ranking" className="text-[17px] font-semibold">
                Empresas más buscadas en este evento
              </h2>
              <p className="mt-1 text-[13.5px] text-ink-2">Asistentes que la nombran (P26). Elige una para ver quién.</p>
              <div className="mt-3 overflow-x-auto rounded-[20px] border border-line bg-paper">
                <table className="w-full min-w-[420px] text-left text-[14px]">
                  <thead>
                    <tr className="border-b border-line text-[12.5px] text-ink-3">
                      <th className="px-4 py-2.5 font-medium">Empresa</th>
                      <th className="px-2 py-2.5 font-medium">En este evento</th>
                      <th className="px-2 py-2.5 text-right font-medium" title="Personas de las 200 del kit que la nombran">Kit</th>
                      <th className="px-4 py-2.5 text-right font-medium" title="Personas de la empresa entre los asistentes">En sala</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.companies.map((c) => {
                      const on = sel?.id === c.id;
                      return (
                        <tr
                          key={c.id}
                          onClick={() => navigate(href.organizador(ev, c.id))}
                          className={`cursor-pointer border-b border-line last:border-0 ${on ? "bg-ice" : "hover:bg-ground"}`}
                          aria-selected={on}
                        >
                          <td className="px-4 py-2.5 font-medium">
                            <Link to={href.organizador(ev, c.id)} className="hover:underline">
                              {c.nombre}
                            </Link>
                          </td>
                          <td className="px-2 py-2.5">
                            <div className="flex items-center gap-2" title={`${c.interesados} de ${data.N} asistentes`}>
                              <span className="h-2 rounded-r-[4px] bg-hull" style={{ width: `${(c.interesados / max) * 88}px` }} />
                              <span className="num text-ink-2">{c.interesados}</span>
                            </div>
                          </td>
                          <td className="num px-2 py-2.5 text-right text-ink-2">{c.kit}</td>
                          <td className="num px-4 py-2.5 text-right text-ink-2">{c.enSala || "–"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {sel && (
              <section aria-labelledby="empresa" className="min-w-0">
                <div className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-night text-white">
                    <Building2 className="size-5" />
                  </span>
                  <div>
                    <h2 id="empresa" className="text-[22px] leading-tight font-semibold tracking-[-0.01em]">
                      {sel.nombre}
                    </h2>
                    <p className="text-[14px] text-ink-2">
                      {sel.descripcion} · {sel.tamano}
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-[15.5px] leading-snug text-ink">
                  <strong>
                    {sel.interesados.length} de {data.N}
                  </strong>{" "}
                  asistentes quieren conocer a alguien de {sel.nombre}
                  {sel.fueraDeSala > 0 ? `, y ${sel.fueraDeSala} personas más del kit que no vienen a este evento` : ""}.{" "}
                  {sel.enSala.length > 0
                    ? `En la sala hay ${sel.enSala.length === 1 ? "una persona" : `${sel.enSala.length} personas`} de la empresa: ${sel.enSala.map((p) => `${p.nombre} (${p.rol})`).join(", ")}.`
                    : "Nadie de la empresa viene como asistente: un stand aquí tendría demanda esperando."}
                </p>

                <ul className="mt-4 overflow-hidden rounded-[20px] border border-line bg-paper">
                  {sel.interesados.map((p, i) => (
                    <li key={p.id} className={`flex gap-3 px-4 py-3.5 ${i ? "border-t border-line" : ""}`}>
                      <Avatar id={p.id} name={p.nombre} size={38} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-[15px] font-semibold">{p.nombre}</span>
                          <span className="text-[13.5px] text-ink-2">
                            {p.rol}
                            {p.empresaActual ? ` · ${p.empresaActual}` : ""}
                          </span>
                        </div>
                        <p className="mt-1 text-[13.5px] leading-snug text-ink-2">
                          <span className="text-ink">Quiere:</span> {p.objetivos.join(", ").toLowerCase()}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[13.5px] leading-snug text-ink-2">
                          <span className="text-ink">Busca:</span> {p.busca}
                        </p>
                      </div>
                      {(p.situacion.includes("buscando") || p.situacion.includes("Buscando")) && (
                        <span className="h-fit shrink-0 rounded-full bg-ok-soft px-2 py-0.5 text-[12px] font-semibold text-ok">Abierto a cambio</span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <footer className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5 text-[13px] text-ink-3">
            <p className="max-w-[80ch]">
              <Users className="mr-1 inline size-3.5 align-[-2px]" />
              Asistentes simulados: {data.N} perfiles del kit del reto. En esta demo se han registrado{" "}
              {data.metrics.hablados} conversaciones, {data.metrics.mensajes} mensajes de seguimiento y {data.metrics.recordatorios} recordatorios
              .
            </p>
            <div className="flex items-center gap-4">
              <ResetButton />
              {demo && (
                <Link to={href.sugerencias(ev, demo)} className="inline-flex items-center gap-1 font-medium text-ink-2 hover:text-ink">
                  <ArrowLeft className="size-3.5" /> Volver a la app del asistente
                </Link>
              )}
            </div>
          </footer>
        </main>
      )}
    </div>
  );
}
