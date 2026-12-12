import { useEffect, useState } from "react";
import type { Zone } from "@shared/domain";
import { api } from "@/api/client";
import { eventJoinUrl, zoneTagUrl } from "@/integrations/tags";
import { Logo } from "@/ui/components";
import { QrCode } from "@/ui/QrCode";
import "./zones.css";

/** Hoja para imprimir las etiquetas de cada zona: QR y la URL para grabar en pegatinas NFC. */
export function PrintTags({ code }: { code: string }) {
  const [zones, setZones] = useState<Zone[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.zones(code).then((r) => { setZones(r.zones); setName(r.event.name); }).catch((e) => setError((e as Error).message));
  }, [code]);

  if (error) return <p className="subtitle center" style={{ marginTop: 80 }}>{error}</p>;
  if (!zones) return <div style={{ display: "grid", placeItems: "center", height: "60vh" }}><span className="spinner" /></div>;

  return (
    <div className="tags-page">
      <div className="tags-help no-print">
        <h1>Etiquetas de {name}</h1>
        <p>Imprime esta hoja y pega cada QR en su zona. Si tienes pegatinas NFC, graba en cada una su <b>URL NFC</b> como registro de tipo URL (por ejemplo con la app NFC Tools). Al acercar el móvil, se abre la zona y la persona ficha sola.</p>
        <button className="btn" onClick={() => window.print()}>Imprimir</button>
        <p className="tags-note">Las URLs usan la dirección desde la que abres esta página ({location.origin}). Para el evento, ábrela desde la dirección pública o la IP de tu red.</p>
      </div>
      <div className="tags-grid">
        {zones.map((z) => (
          <article key={z.id} className="tag-card">
            <span className="tag-brand"><Logo size={22} /> Coincide</span>
            <h2>{z.name}</h2>
            {z.hint && <p className="tag-hint">{z.hint}</p>}
            <QrCode text={zoneTagUrl(code, z.id, "qr")} size={190} />
            <p className="tag-cta">Acerca el móvil o escanea para ver con quién coincides aquí</p>
            <code className="tag-url">NFC: {zoneTagUrl(code, z.id, "nfc")}</code>
          </article>
        ))}
        <article className="tag-card">
          <span className="tag-brand"><Logo size={22} /> Coincide</span>
          <h2>Únete a Coincide</h2>
          <p className="tag-hint">Para la entrada y los carteles</p>
          <QrCode text={eventJoinUrl(code)} size={190} />
          <p className="tag-cta">Cuenta tres cosas tuyas y descubre con quién coincides en la sala</p>
          <code className="tag-url">{eventJoinUrl(code)}</code>
        </article>
      </div>
    </div>
  );
}
