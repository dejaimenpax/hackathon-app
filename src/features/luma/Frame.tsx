import type { ReactNode } from "react";
import "./luma.css";

/** Cabecera de Luma y conmutador Asistente / Organizador de la maqueta. */
export function Frame({ view, children }: { view: "guest" | "host"; children: ReactNode }) {
  return (
    <div className={`lu lu-${view}`}>
      <header className="lu-nav"><span className="lu-logo">luma</span>
      <nav className="lu-demo" aria-label="Vista de la maqueta">
        <span>Maqueta</span>
        <a href="#/luma" className={view === "guest" ? "on" : ""}>Asistente</a>
        <a href="#/luma/organizador" className={view === "host" ? "on" : ""}>Organizador</a>
      </nav>
      </header>
      {children}
    </div>
  );
}
