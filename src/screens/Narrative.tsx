import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link, ResetButton, ViaNote } from "../components/ui";
import type { Bootstrap } from "../lib/api";
import { href, isFallback, type Route } from "../lib/router";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-[-0.01em] ${className}`}>
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <rect width="32" height="32" rx="9" fill="var(--color-night)" />
        <path d="M6 21l7-10 5 6 3-3 5 7z" fill="oklch(0.94 0.028 228)" />
        <path d="M4.5 23.5h23" stroke="var(--color-hull)" strokeWidth="3" strokeLinecap="round" />
      </svg>
      Rompehielos
    </span>
  );
}

function Fact({ n, of, children }: { n: number; of: number; children: ReactNode }) {
  return (
    <li className="border-t border-line py-3 text-[15px] leading-snug text-ink-2">
      <span className="num font-semibold text-ink">
        {n} de {of}
      </span>{" "}
      {children}
    </li>
  );
}

export function Narrative({ route, boot }: { route: Route; boot: Bootstrap | null }) {
  const s = boot?.stats;
  const ev = "ev" in route ? route.ev : "congreso-tech";
  const me = "me" in route ? route.me : ev === "feria-empleo" ? "R097" : "R190";
  const evInfo = boot?.events.find((e) => e.id === ev);

  let title = "Gravity, dentro del evento";
  let body: ReactNode = (
    <>
      <p>
        En una feria o un congreso hay cientos de personas y la mayoría acaba hablando con quien ya conoce. Rompehielos mira la sala con datos y te dice con
        quién hablar hoy, por qué, y cómo empezar la conversación.
      </p>
      <p>Sinergias profesionales, no afinidades personales: quién trabaja donde quieres entrar, quién contrata, quién puede mentorizarte, quién os conecta.</p>
    </>
  );
  let facts: ReactNode = s && (
    <>
      <Fact n={s.vanAEventos} of={s.personas}>personas del kit van a eventos, ferias o meetups, y la queja más repetida es que no conectan con nadie nuevo.</Fact>
      <Fact n={s.nombranEmpresas} of={s.personas}>nombran empresas concretas donde querrían conocer a alguien.</Fact>
      <Fact n={s.incomodos} of={s.personas}>puntúan con 1 o 2 sobre 5 su comodidad haciendo networking.</Fact>
    </>
  );

  switch (route.name) {
    case "sugerencias":
      title = "Antes: cinco personas, cada una con su porqué";
      body = (
        <>
          <p>
            El código puntúa a cada asistente frente a tu perfil con reglas fijas y explicables: trabaja en una de tus empresas objetivo (+40), contrata en tu área
            (+24), conoce a alguien de esa empresa, os une un conocido, coincidisteis en una empresa, puede mentorizarte en lo que buscas. Cada punto sale de una
            respuesta o una relación del kit.
          </p>
          <p>
            Claude solo redacta: el porqué en lenguaje humano y la primera frase, adaptada a lo que hace contestar a esa persona (pregunta 25 del cuestionario).
          </p>
        </>
      );
      facts = s && (
        <>
          <Fact n={s.nombranEmpresas} of={s.personas}>personas nombran empresas donde querrían conocer a alguien (P26): es la señal que más pesa.</Fact>
          <Fact n={s.recibenMensajesIA} of={s.personas}>reciben a menudo mensajes que parecen escritos por IA: por eso la frase se adapta a cada persona.</Fact>
        </>
      );
      break;
    case "ensayo":
      title = "Ensayo: practica antes de cruzar la sala";
      body = (
        <p>
          Claude interpreta a la otra persona a partir de su fila del kit: habla en primera persona, no contradice sus datos y no te da la razón por educación. Si
          tu frase suena a plantilla, responde con frialdad, como en la vida real.
        </p>
      );
      facts = s && <Fact n={s.incomodos} of={s.personas}>personas puntúan con 1 o 2 su comodidad haciendo networking: para ellas, ensayar es la diferencia entre acercarse o no.</Fact>;
      break;
    case "sala":
      title = "Durante: la sala, ordenada para ti";
      body = (
        <p>
          Las mismas personas, con su estado. Cuando hablas con alguien lo marcas deslizando, y la app pasa al seguimiento. Si no sabes cómo abrir, enseña la
          presentación mutua: las dos partes ven por qué os conviene hablar.
        </p>
      );
      break;
    case "intro":
      title = "Presentación mutua";
      body = (
        <p>
          La pantalla que enseñas a la otra persona. Arriba, lo que ganas tú; abajo, lo que gana ella, calculado con el mismo motor pero desde su perfil. Una
          conversación en la que ganan los dos dura más que un saludo.
        </p>
      );
      break;
    case "despues":
      title = "Después: que el contacto no muera";
      body = (
        <p>
          Apuntas en una línea de qué hablasteis y Claude redacta el mensaje de seguimiento, con un siguiente paso concreto y en el tono que esa persona dice
          valorar. La app te recuerda enviarlo.
        </p>
      );
      facts = s && (
        <>
          <Fact n={s.relacionesEnEventos} of={s.relaciones}>relaciones del kit nacieron en eventos o comunidades del sector.</Fact>
          <Fact n={s.eventosSinContacto6m} of={s.relacionesEnEventos}>de esas llevan más de seis meses sin contacto, y solo {s.eventosPedirFavor} permitirían pedir un favor.</Fact>
        </>
      );
      break;
    case "perfil":
      title = "Tu propio perfil";
      body = <p>Para la demo en directo: crea un perfil con tus objetivos y tus empresas objetivo y la app te cruza con los asistentes simulados del evento.</p>;
      break;
  }

  return (
    <div className="flex h-dvh max-w-[34rem] flex-col justify-between py-10">
      <div>
        <Link to="/" className="text-[17px] text-ink">
          <Logo />
        </Link>
        <h1 className="mt-14 text-[clamp(2rem,3.2vw,2.75rem)] leading-[1.06] font-semibold tracking-[-0.025em] text-ink">{title}</h1>
        <div className="mt-5 space-y-3 text-[16.5px] leading-relaxed text-ink-2">{body}</div>
        {facts && <ul className="mt-8 max-w-[30rem]">{facts}</ul>}
      </div>

      <nav aria-label="Recorrido de la demo" className="text-[14px]">
        <p className="mb-2 text-ink-3">
          Recorrido{evInfo ? ` · ${evInfo.nombre}` : ""}
          {isFallback() ? " · modo respaldo" : ""}
        </p>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-ink-2">
          <Link className="hover:text-ink" to={href.sugerencias(ev, me)}>Antes</Link>
          <Link className="hover:text-ink" to={href.sala(ev, me)}>En la sala</Link>
          <Link className="hover:text-ink" to={href.despues(ev, me)}>Después</Link>
          <Link className="inline-flex items-center gap-0.5 hover:text-ink" to={href.organizador(ev)}>
            Vista organizador <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
        <div className="mt-4 flex items-center gap-4">
          <ResetButton />
          {boot && <ViaNote via={boot.claude && !isFallback() ? "claude" : "respaldo"} />}
        </div>
      </nav>
    </div>
  );
}
