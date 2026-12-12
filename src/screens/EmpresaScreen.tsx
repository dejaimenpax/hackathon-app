import { ArrowRight, Check, Clock3, Link2, Users, Wand2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api, horaSim, type DetalleEmpresa, type EmpresaResumen } from "../api.ts";
import { recordarSala } from "../App.tsx";
import { GlassButton } from "../components/liquid-glass";
import { Avatar, Boton, Cargando, Fuente, Pill } from "../components/ui.tsx";
import type { SalaPublica } from "../lib/types.ts";
import { enlace, navegar } from "../lib/router.ts";

const MAX_AGENTES = 4;

export function EmpresaScreen({ empresaId, salaId }: { empresaId: string; salaId: string | null }) {
  const [empresas, setEmpresas] = useState<EmpresaResumen[]>([]);
  const [det, setDet] = useState<DetalleEmpresa | null>(null);
  const [rol, setRol] = useState("");
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [nombre, setNombre] = useState(() => {
    try {
      return localStorage.getItem("dia-uno:nombre") ?? "";
    } catch {
      return "";
    }
  });
  const [respaldo, setRespaldo] = useState(false);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sala, setSala] = useState<SalaPublica | null>(null);

  useEffect(() => {
    api.empresas().then(setEmpresas).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    setDet(null);
    api
      .empresa(empresaId)
      .then((d) => {
        setDet(d);
        setRol(d.rol);
        setElegidos(d.sugeridos);
      })
      .catch((e) => setError(e.message));
  }, [empresaId]);

  useEffect(() => {
    if (!salaId) return setSala(null);
    api.sala(salaId).then(setSala).catch(() => setSala(null));
  }, [salaId]);

  const cambiarRol = (r: string) => {
    setRol(r);
    if (det) api.empresa(det.empresa.id, r).then((d) => setElegidos(d.sugeridos));
  };

  const relDe = useMemo(() => {
    const m: Record<string, string[]> = {};
    det?.empresa.relaciones.forEach((r) => {
      (m[r.a] ??= []).push(r.b);
      (m[r.b] ??= []).push(r.a);
    });
    return m;
  }, [det]);

  const crear = async () => {
    if (!det) return;
    setCreando(true);
    setError(null);
    try {
      try {
        localStorage.setItem("dia-uno:nombre", nombre);
      } catch {
        /* nada */
      }
      const s = await api.crearSala({ empresaId: det.empresa.id, rol, agentes: elegidos, nombreHumano: nombre, respaldo });
      recordarSala(s.id);
      setSala(s);
      navegar(`/empresa/${det.empresa.id}?sala=${s.id}`, true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCreando(false);
    }
  };

  const toggle = (id: string) =>
    setElegidos((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : xs.length >= MAX_AGENTES ? xs : [...xs, id]));

  return (
    <div className="grid gap-0 lg:grid-cols-[18.5rem_minmax(0,1fr)]">
      {/* Empresas */}
      <nav aria-label="Empresas" className="border-line px-4 py-6 sm:px-6 lg:sticky lg:top-0 lg:h-[calc(100dvh-57px)] lg:overflow-y-auto lg:border-r lg:px-4">
        <h2 className="px-2 text-[15px] font-semibold">Empresas con cohorte</h2>
        <p className="mt-1 px-2 text-[13px] leading-snug text-ink-2">
          {empresas.length} empresas a las que aspiran 3 o más personas del dataset que quieren cambiar de trabajo o de sector.
        </p>
        <ul className="mt-4 flex gap-1 overflow-x-auto pb-2 lg:block lg:space-y-0.5 lg:overflow-visible lg:pb-0">
          {empresas.map((e) => {
            const activa = e.id === empresaId;
            return (
              <li key={e.id} className="shrink-0">
                <a
                  {...enlace(`/empresa/${e.id}`)}
                  aria-current={activa ? "page" : undefined}
                  className={`flex items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 transition-colors duration-150 ${activa ? "bg-panel shadow-[0_1px_2px_oklch(0.4_0.02_60/0.12)] ring-1 ring-line" : "hover:bg-sunk"}`}
                >
                  <span className="min-w-0">
                    <span className={`block truncate text-sm ${activa ? "font-semibold" : "font-medium"}`}>{e.nombre}</span>
                    <span className="hidden truncate text-xs text-ink-3 lg:block">{e.descripcion}</span>
                  </span>
                  <span className="num shrink-0 font-mono text-xs text-ink-2" title={`${e.aspirantes} aspirantes`}>
                    {e.aspirantes}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      {!det ? (
        <div className="p-10">{error ? <p className="text-bad">{error}</p> : <Cargando texto="Cargando empresa…" />}</div>
      ) : (
        <div className="grid gap-8 px-4 py-6 sm:px-8 xl:grid-cols-[minmax(0,1fr)_25rem] xl:gap-10">
          <section className="min-w-0">
            <h1 className="text-[1.9rem] leading-tight font-semibold tracking-[-0.015em]">{det.empresa.nombre}</h1>
            <p className="mt-1 text-ink-2">
              {det.empresa.descripcion} · {det.empresa.tamano} · {det.empresa.area}
            </p>

            <div className="mt-7">
              <h2 className="text-[15px] font-semibold">Rol que quieres evaluar</h2>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {det.roles.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => cambiarRol(r)}
                    aria-pressed={rol === r}
                    className={`h-8 rounded-full border px-3.5 text-sm transition-colors duration-150 ${rol === r ? "border-accent bg-accent-soft font-medium text-accent-2" : "border-line bg-panel text-ink-2 hover:border-line-2 hover:text-ink"}`}
                  >
                    {r}
                  </button>
                ))}
                <input
                  aria-label="Otro rol"
                  placeholder="Otro rol…"
                  value={det.roles.includes(rol) ? "" : rol}
                  onChange={(e) => setRol(e.target.value)}
                  onBlur={(e) => e.target.value && cambiarRol(e.target.value)}
                  className="h-8 w-44 rounded-full border border-line bg-panel px-3.5 text-sm placeholder:text-ink-3 focus:border-accent focus:outline-none"
                />
              </div>
              <p className="mt-2 text-[13px] text-ink-3">Sugeridos a partir de los puestos actuales de la cohorte.</p>
            </div>

            <div className="mt-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[15px] font-semibold">Cohorte real</h2>
                <span className="text-[13px] text-ink-2">
                  Elige hasta {MAX_AGENTES} para la sala · <span className="num">{elegidos.length}</span> elegidos
                </span>
              </div>
              <p className="mt-1 max-w-[68ch] text-ink-2">
                <span className="num font-semibold text-ink">{det.empresa.cohorte.length}</span> personas del dataset quieren entrar en {det.empresa.nombre}. Entre ellas solo hay{" "}
                <span className="num font-semibold text-ink">{det.empresa.relaciones.length}</span> relaciones de{" "}
                <span className="num">{det.empresa.paresPosibles}</span> posibles: compiten por lo mismo y casi no se conocen.
              </p>

              <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-panel">
                <table className="w-full min-w-[44rem] text-left text-sm">
                  <thead className="text-xs text-ink-3">
                    <tr className="border-b border-line">
                      <th className="w-10 py-2 pl-3 font-medium">
                        <span className="sr-only">En la sala</span>
                      </th>
                      <th className="py-2 font-medium">Persona</th>
                      <th className="py-2 font-medium">Experiencia</th>
                      <th className="py-2 font-medium">Ciudad</th>
                      <th className="py-2 pr-3 font-medium">Ya conoce a</th>
                    </tr>
                  </thead>
                  <tbody>
                    {det.personas.map((p) => {
                      const sel = elegidos.includes(p.id);
                      const lleno = !sel && elegidos.length >= MAX_AGENTES;
                      return (
                        <tr
                          key={p.id}
                          onClick={() => !lleno && toggle(p.id)}
                          className={`border-b border-line last:border-0 ${lleno ? "opacity-55" : "cursor-pointer"} ${sel ? "bg-accent-soft/55" : "hover:bg-sunk/70"}`}
                        >
                          <td className="py-2.5 pl-3 align-top">
                            <input
                              type="checkbox"
                              checked={sel}
                              disabled={lleno}
                              onChange={() => toggle(p.id)}
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Invitar a ${p.nombre} a la sala`}
                              className="mt-1.5 size-4 accent-[var(--color-accent)]"
                            />
                          </td>
                          <td className="py-2.5 pr-3 align-top">
                            <div className="flex items-start gap-2.5">
                              <Avatar id={p.id} nombre={p.nombre} size={30} />
                              <div className="min-w-0">
                                <div className="font-medium">
                                  {p.nombre} <span className="font-mono text-[11px] font-normal text-ink-3">{p.id}</span>
                                </div>
                                <div className="text-[13px] leading-snug text-ink-2">{p.rol}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 align-top text-[13px] whitespace-nowrap text-ink-2">
                            {p.seniority} · <span className="num">{p.anos}</span> años
                          </td>
                          <td className="py-2.5 pr-3 align-top text-[13px] text-ink-2">{p.ciudad}</td>
                          <td className="py-2.5 pr-3 align-top text-[13px] text-ink-2">
                            {relDe[p.id]?.length ? (
                              <span className="inline-flex items-center gap-1">
                                <Link2 size={13} aria-hidden className="text-ink-3" />
                                {relDe[p.id].map((id) => det.personas.find((x) => x.id === id)?.nombre).join(", ")}
                              </span>
                            ) : (
                              <span className="text-ink-3">Nadie</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <aside className="xl:sticky xl:top-6 xl:self-start">
            {sala && sala.empresa.id === det.empresa.id ? (
              <EscenarioPreview sala={sala} onNueva={() => navegar(`/empresa/${det.empresa.id}`, true)} />
            ) : (
              <div className="rounded-2xl border border-line bg-panel p-5">
                <h2 className="text-[17px] font-semibold">Preparar el primer día</h2>
                <p className="mt-1 text-[13px] leading-snug text-ink-2">
                  Claude genera la cultura, el proyecto, el cliente y el guion de interrupciones de {det.empresa.nombre} para el rol elegido. Las personas elegidas entran como agentes que interpretan su perfil real.
                </p>
                <label className="mt-5 block text-[13px] font-medium" htmlFor="nombre">
                  Tu nombre en la sala
                </label>
                <input
                  id="nombre"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Por ejemplo, Jaime"
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-paper px-3 placeholder:text-ink-3 focus:border-accent focus:outline-none"
                />
                <div className="mt-4 flex items-center gap-1.5">
                  {elegidos.map((id) => {
                    const p = det.personas.find((x) => x.id === id)!;
                    return <Avatar key={id} id={id} nombre={p.nombre} size={30} />;
                  })}
                  <span className="ml-1.5 text-[13px] text-ink-2">
                    {elegidos.length === 0 ? "Elige al menos una persona" : `${elegidos.length} + tú en la sala`}
                  </span>
                </div>
                <label className="mt-4 flex cursor-pointer items-center gap-2 text-[13px] text-ink-2">
                  <input type="checkbox" checked={respaldo} onChange={(e) => setRespaldo(e.target.checked)} className="size-4 accent-[var(--color-accent)]" />
                  Modo respaldo: guion fijo, sin llamadas a Claude
                </label>
                <div className="mt-5">
                  <GlassButton size="lg" material="tinted" className="w-full" icon={creando ? undefined : <Wand2 />} iconPosition="start" onClick={crear} disabled={creando || elegidos.length === 0 || !rol.trim()}>
                    {creando ? "Generando escenario…" : "Generar el primer día"}
                  </GlassButton>
                </div>
                {error && <p className="mt-3 text-[13px] text-bad">{error}</p>}
                <p className="mt-4 border-t border-line pt-3 text-xs leading-snug text-ink-3">
                  ¿Sin tiempo? <a className="underline hover:text-ink" {...enlace("/demo?minuto=120")}>Abre una sala de ejemplo a las 11:00</a> o{" "}
                  <a className="underline hover:text-ink" {...enlace("/informe/demo")}>sus informes</a>.
                </p>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function EscenarioPreview({ sala, onNueva }: { sala: SalaPublica; onNueva: () => void }) {
  const e = sala.escenario;
  return (
    <div className="llega rounded-2xl border border-line bg-panel">
      <div className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[17px] font-semibold">{e.proyecto.nombre}</h2>
          <Fuente fuente={e.generadoPor} />
        </div>
        <p className="mt-1.5 text-[13px] leading-snug text-ink-2">{e.proyecto.contexto}</p>

        <h3 className="mt-5 text-[13px] font-semibold">Cultura</h3>
        <p className="mt-1 text-[13px] leading-snug text-ink-2">{e.cultura.resumen}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {e.cultura.valores.map((v) => (
            <Pill key={v}>{v}</Pill>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-3">Inventada a partir de la descripción de la empresa: el kit no trae cultura ni proyectos.</p>

        <h3 className="mt-5 text-[13px] font-semibold">Entregable · 3 horas</h3>
        <p className="mt-1 text-[13px] font-medium">{e.entregable.titulo}</p>
        <ul className="mt-1.5 space-y-1">
          {e.entregable.requisitos.map((r) => (
            <li key={r} className="flex gap-2 text-[13px] leading-snug text-ink-2">
              <Check size={14} className="mt-0.5 shrink-0 text-ink-3" aria-hidden />
              {r}
            </li>
          ))}
        </ul>

        <h3 className="mt-5 text-[13px] font-semibold">Guion del día</h3>
        <ol className="mt-2 space-y-1.5">
          {e.eventos.map((ev) => (
            <li key={ev.id} className="flex gap-3 text-[13px]">
              <span className="num w-11 shrink-0 font-mono text-xs leading-5 text-ink-3">{horaSim(ev.minuto)}</span>
              <span className="leading-5">
                {ev.titulo} <span className="text-ink-3">· {e.npcs.find((n) => n.id === ev.de)?.nombre.split(" ")[0]}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4">
        <span className="flex items-center gap-1.5 text-[13px] text-ink-2">
          <Users size={14} aria-hidden /> {sala.participantes.length} en la sala
          <Clock3 size={14} aria-hidden className="ml-2" /> {Math.round((sala.msPorMinuto * 180) / 60000)} min reales
        </span>
        <div className="flex gap-2">
          <Boton variante="fantasma" onClick={onNueva}>
            Otra configuración
          </Boton>
          <GlassButton size="md" material="tinted" icon={<ArrowRight />} onClick={() => navegar(`/sala/${sala.id}`)}>
            Abrir la sala
          </GlassButton>
        </div>
      </div>
    </div>
  );
}
