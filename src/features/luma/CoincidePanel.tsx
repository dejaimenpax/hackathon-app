import { useEffect } from "react";
import { CLOSE_MSG } from "@/integrations/luma/plugin";
import { Logo } from "@/ui/components";
import { CODE } from "./constants";

/** Panel lateral con Coincide en un iframe. Se cierra con Escape, clic fuera o el mensaje CLOSE_MSG del iframe. */
export function CoincidePanel({ person, onClose }: { person: string; onClose: () => void }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const msg = (e: MessageEvent) => e.origin === location.origin && e.data === CLOSE_MSG && onClose();
    window.addEventListener("keydown", key);
    window.addEventListener("message", msg);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", key); window.removeEventListener("message", msg); };
  }, [onClose]);
  return (
    <div className="lu-backdrop" onClick={onClose}>
      <div className="lu-panel" role="dialog" aria-label="Coincide" onClick={(e) => e.stopPropagation()}>
        <div className="lu-panel-bar">
          <button onClick={onClose} autoFocus>Volver al evento</button>
          <span className="lu-by"><Logo size={20} /> Coincide</span>
        </div>
        <iframe title="Coincide" src={`/?embed=1#/e/${CODE}${person ? `/${person}` : ""}`} />
      </div>
    </div>
  );
}
