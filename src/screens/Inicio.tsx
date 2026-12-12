import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronRight, Search, UserRoundPlus } from "lucide-react";
import { Avatar, Link, Loading } from "../components/ui";
import { api, type Bootstrap, type PersonOption } from "../lib/api";
import { href } from "../lib/router";

export function Inicio({ boot, ev }: { boot: Bootstrap | null; ev?: string }) {
  const events = boot?.events ?? [];
  const current = events.find((e) => e.id === ev);

  return (
    <div className="min-h-full pb-10">
      <header className="floes px-5 pt-[calc(env(safe-area-inset-top,0px)+20px)] pb-7 text-white lg:pt-9">
        <span className="inline-flex items-center gap-2 text-[15px] font-semibold">
          <svg viewBox="0 0 32 32" className="size-6" aria-hidden>
            <path d="M6 21l7-10 5 6 3-3 5 7z" fill="oklch(0.94 0.028 228)" />
            <path d="M4.5 23.5h23" stroke="var(--color-hull)" strokeWidth="3" strokeLinecap="round" />
          </svg>
          Rompehielos
        </span>
        <h1 className="mt-7 text-[30px] leading-[1.08] font-semibold tracking-[-0.02em]">¿Con quién te conviene hablar hoy?</h1>
        <p className="mt-2.5 text-[15.5px] leading-snug text-white/78">
          Te decimos quién de la sala puede ayudarte con lo que buscas, por qué, y cómo empezar la conversación.
        </p>
      </header>

      {!boot ? (
        <Loading label="Cargando eventos…" />
      ) : (
        <div className="px-4">
          <h2 className="mt-6 mb-2 px-1 text-[15px] font-semibold">1. Tu evento</h2>
          <ul className="overflow-hidden rounded-2xl border border-line bg-paper">
            {events.map((e, i) => {
              const on = e.id === ev;
              return (
                <li key={e.id} className={i ? "border-t border-line" : ""}>
                  <Link
                    to={href.evento(e.id)}
                    aria-current={on ? "true" : undefined}
                    className={`flex items-center gap-3 px-4 py-3.5 transition-colors ${on ? "bg-ice" : "hover:bg-ground"}`}
                  >
                    <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${on ? "bg-night text-white" : "bg-ice text-ink-2"}`}>
                      <CalendarDays className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15.5px] leading-tight font-semibold">{e.nombre}</span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-ink-2">
                        {e.lugar} · {e.fecha}
                      </span>
                      <span className="num mt-0.5 block text-[12.5px] text-ink-3">{e.total} asistentes</span>
                    </span>
                    <ChevronRight className={`size-4 shrink-0 ${on ? "text-hull" : "text-ink-3"}`} />
                  </Link>
                </li>
              );
            })}
          </ul>

          {current ? (
            <PersonPicker ev={current.id} demo={current.demo} custom={boot.custom} total={current.total} />
          ) : (
            <p className="mt-4 px-1 text-[14px] text-ink-2">Elige un evento para ver con quién entrar.</p>
          )}

          <p className="mt-8 px-1 text-[12.5px] leading-snug text-ink-3">
            Los eventos y sus listas de asistentes son simulados: son subconjuntos de las 200 personas del kit del reto (trayectorias reales anonimizadas, nombres y
            empresas inventados, respuestas simuladas).
          </p>
        </div>
      )}
    </div>
  );
}

function PersonRow({ p, ev }: { p: PersonOption; ev: string }) {
  return (
    <Link to={href.sugerencias(ev, p.id)} className="flex items-center gap-3 px-4 py-3 hover:bg-ground">
      <Avatar id={p.id} name={p.nombre} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-tight font-semibold">{p.nombre}</span>
        <span className="mt-0.5 block truncate text-[13px] text-ink-2">
          {p.rol}
          {p.empresaActual ? ` · ${p.empresaActual}` : ""}
        </span>
        <span className="mt-0.5 block truncate text-[12.5px] text-ink-3">Quiere: {p.objetivos.slice(0, 2).join(", ").toLowerCase()}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-ink-3" />
    </Link>
  );
}

function PersonPicker({ ev, demo, custom, total }: { ev: string; demo: PersonOption[]; custom: PersonOption[]; total: number }) {
  const [all, setAll] = useState<PersonOption[] | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open && !all) api.people(ev).then(setAll);
  }, [open, all, ev]);
  useEffect(() => {
    setAll(null);
    setOpen(false);
    setQ("");
  }, [ev]);
  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (all ?? []).filter((p) => !n || `${p.nombre} ${p.rol} ${p.empresaActual ?? ""} ${p.area}`.toLowerCase().includes(n));
  }, [all, q]);

  return (
    <>
      <h2 className="mt-7 mb-2 px-1 text-[15px] font-semibold">2. Entra como asistente</h2>
      <ul className="overflow-hidden rounded-2xl border border-line bg-paper">
        {[...custom, ...demo].map((p, i) => (
          <li key={p.id} className={i ? "border-t border-line" : ""}>
            <PersonRow p={p} ev={ev} />
          </li>
        ))}
        <li className="border-t border-line">
          <Link to={href.perfil(ev)} className="flex items-center gap-3 px-4 py-3 text-hull-ink hover:bg-ground">
            <span className="grid size-10 place-items-center rounded-full bg-hull-soft">
              <UserRoundPlus className="size-5" />
            </span>
            <span className="flex-1 text-[15px] font-semibold">Crear mi perfil</span>
            <ChevronRight className="size-4" />
          </Link>
        </li>
      </ul>

      {!open ? (
        <button onClick={() => setOpen(true)} className="mt-3 px-1 text-[14px] font-medium text-ink-2 underline decoration-line underline-offset-4 hover:text-ink">
          Ver los {total} asistentes
        </button>
      ) : (
        <div className="mt-4">
          <label className="flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2.5 focus-within:border-ink-3">
            <Search className="size-4 text-ink-3" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Busca por nombre, puesto o empresa"
              className="w-full bg-transparent text-[15px] outline-none placeholder:text-ink-3"
            />
          </label>
          {!all ? (
            <Loading label="Cargando asistentes…" />
          ) : (
            <ul className="mt-2 overflow-hidden rounded-2xl border border-line bg-paper">
              {filtered.slice(0, 60).map((p, i) => (
                <li key={p.id} className={i ? "border-t border-line" : ""}>
                  <PersonRow p={p} ev={ev} />
                </li>
              ))}
              {filtered.length === 0 && <li className="px-4 py-4 text-[14px] text-ink-2">Nadie coincide con «{q}».</li>}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
