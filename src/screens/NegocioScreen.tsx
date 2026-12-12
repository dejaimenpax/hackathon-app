import { useEffect, useState } from "react";
import { api, type Negocio } from "../api.ts";
import { Cargando } from "../components/ui.tsx";
import { enlace } from "../lib/router.ts";

type NegocioConDemo = Negocio & { demo: { costeUsd: number; llamadas: number; mensajes: number; participantes: number } | null };

export function NegocioScreen() {
  const [d, setD] = useState<NegocioConDemo | null>(null);
  useEffect(() => {
    api.negocio().then((x) => setD(x as NegocioConDemo));
  }, []);
  if (!d)
    return (
      <div className="p-10">
        <Cargando texto="Calculando con el dataset…" />
      </div>
    );
  const s = d.stats;
  const N = s.personas;
  const contratan = s.contratanAhora + s.contratan6m;
  const pagan = Object.entries(s.pagaria)
    .filter(([k]) => k.startsWith("Sí"))
    .reduce((a, [, v]) => a + v, 0);
  const soloEmpresa = s.pagaria["Solo si lo paga mi empresa"] ?? 0;
  const [r151, r069] = d.citas;
  const max = Math.max(...d.empresas.map((e) => e.aspirantes));
  const lumio = d.empresas[0];

  return (
    <div className="mx-auto grid max-w-[80rem] gap-12 px-4 py-8 sm:px-8 lg:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] lg:gap-16">
      <article className="min-w-0">
        <h1 className="text-[2rem] leading-tight font-semibold tracking-[-0.015em]">Una entrevista no enseña cómo trabaja alguien. Un primer día, sí.</h1>
        <p className="mt-3 text-[1.05rem] leading-relaxed text-ink-2">
          Todas las cifras de esta página salen del dataset del reto ({N} personas, {s.relaciones} relaciones, {s.empresasFicticias} empresas ficticias). Las respuestas son simuladas sobre trayectorias reales
          anonimizadas: son hipótesis, no validación.
        </p>

        <h2 className="mt-10 text-lg font-semibold">Quien paga: la empresa que contrata</h2>
        <p className="mt-2 leading-relaxed">
          <Num>{contratan}</Num> de {N} personas contratan ahora o en los próximos seis meses, y <Num>{s.influyen}</Num> más influyen en la contratación. En <Num>{s.contratanConQueja}</Num> de esas{" "}
          {contratan}, el reto, la frustración o la herramienta ideal que describen habla de encontrar o evaluar a gente (búsqueda por palabras clave).
        </p>
        {r151 && (
          <figure className="mt-5">
            <blockquote className="font-serif text-[1.3rem] leading-snug italic">«{r151.herramientaIdeal.split(". ").slice(-1)[0].replace(/^Y q/, "Q")}»</blockquote>
            <figcaption className="mt-1.5 text-[13px] text-ink-2">
              {r151.nombre} ({r151.id}), {r151.rol.toLowerCase()}
            </figcaption>
          </figure>
        )}
        {r069 && (
          <figure className="mt-5">
            <blockquote className="font-serif text-[1.3rem] leading-snug italic">«{r069.frustracion.split(". ")[0]}.»</blockquote>
            <figcaption className="mt-1.5 text-[13px] text-ink-2">
              {r069.nombre} ({r069.id}), {r069.rol.toLowerCase()}
            </figcaption>
          </figure>
        )}
        <p className="mt-5 leading-relaxed">
          Día Uno se vende por proceso de selección: la empresa recibe un informe con notas por dimensión y citas literales del canal, comprobadas una a una. Encaja como una prueba más dentro de un
          sistema de selección agéntico, junto a la entrevista en vídeo y el test.
        </p>

        <h2 className="mt-10 text-lg font-semibold">Por qué vienen los candidatos: salen con red</h2>
        <p className="mt-2 leading-relaxed">
          <Num>{s.quierenCambiar}</Num> de {N} quieren cambiar de trabajo o de sector y <Num>{s.conEmpresasObjetivo}</Num> nombran empresas concretas en las que les gustaría entrar.{" "}
          <Num>{s.prepararEntrevistas}</Num> de {N} quieren preparar entrevistas con alguien de dentro, y <Num>{s.comodidadBaja}</Num> de {N} puntúan con un 1 o un 2 su comodidad haciendo networking.
        </p>
        <p className="mt-3 leading-relaxed">
          Quienes aspiran a la misma empresa casi nunca se conocen: en {lumio.nombre} son <Num>{lumio.aspirantes}</Num> y solo hay <Num>{lumio.relaciones}</Num> relaciones de {lumio.paresPosibles} posibles. Después
          de una sesión, cada candidato se lleva su cohorte: gente que le ha visto trabajar, con un motivo concreto para escribirle. Es una red con prueba de trabajo, no una lista de contactos.
        </p>
        <p className="mt-3 leading-relaxed">
          Y el lado candidato tiene recorrido propio: <Num>{pagan}</Num> de {N} dicen que pagarían por una herramienta de networking y <Num>{soloEmpresa}</Num> más, si la paga su empresa.
        </p>

        <h2 className="mt-10 text-lg font-semibold">Por qué ahora</h2>
        <p className="mt-2 leading-relaxed">
          Los CV y los mensajes se escriben con IA y se parecen cada vez más; {r151 ? `${r151.nombre.split(" ")[0]} lo resume: «${r151.frustracion.split(". ")[1] ?? ""}».` : ""} Con agentes que interpretan perfiles reales, montar un
          equipo de práctica cuesta céntimos y no hace falta reunir a cuatro desconocidos a la misma hora.
          {d.demo && (
            <>
              {" "}
              La <a className="underline" {...enlace("/informe/demo")}>sesión de ejemplo</a> ({d.demo.mensajes} mensajes, {d.demo.participantes} participantes, escenario e informes incluidos) costó{" "}
              <Num>{d.demo.costeUsd.toLocaleString("es-ES", { maximumFractionDigits: 2 })} $</Num> en {d.demo.llamadas} llamadas a Claude.
            </>
          )}
        </p>
      </article>

      <section aria-labelledby="cohortes-t" className="min-w-0 lg:pt-2">
        <h2 id="cohortes-t" className="text-lg font-semibold">
          Cohortes por empresa objetivo
        </h2>
        <p className="mt-1 text-[13px] leading-snug text-ink-2">
          {s.empresasConCohorte3} empresas con 3 o más aspirantes. {d.definicionCohorte}
        </p>
        <table className="mt-4 w-full text-left text-sm">
          <thead className="text-xs text-ink-3">
            <tr className="border-b border-line">
              <th className="py-2 font-medium">Empresa</th>
              <th className="py-2 font-medium">Aspirantes</th>
              <th className="py-2 text-right font-medium">Ya se conocen</th>
            </tr>
          </thead>
          <tbody>
            {d.empresas.map((e) => (
              <tr key={e.id} className="group border-b border-line/70 last:border-0" title={`${e.nombre}: ${e.aspirantes} aspirantes, ${e.relaciones} relaciones de ${e.paresPosibles} pares posibles`}>
                <td className="py-1.5 pr-3">
                  <a {...enlace(`/empresa/${e.id}`)} className="block truncate group-hover:underline">
                    {e.nombre}
                  </a>
                  <span className="hidden truncate text-xs text-ink-3 xl:block">{e.descripcion}</span>
                </td>
                <td className="w-[45%] py-1.5 pr-3">
                  <div className="flex items-center gap-2">
                    <div className="h-3 rounded-r-[4px] bg-accent/85 transition-colors group-hover:bg-accent" style={{ width: `${(e.aspirantes / max) * 100}%` }} />
                    <span className="num font-mono text-xs text-ink-2">{e.aspirantes}</span>
                  </div>
                </td>
                <td className="num py-1.5 text-right font-mono text-xs whitespace-nowrap text-ink-2">
                  {e.relaciones} de {e.paresPosibles}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs leading-snug text-ink-3">«Ya se conocen»: pares de aspirantes con alguna relación en relaciones.json, frente a los pares posibles.</p>
      </section>
    </div>
  );
}

const Num = ({ children }: { children: React.ReactNode }) => <span className="num font-semibold">{children}</span>;
