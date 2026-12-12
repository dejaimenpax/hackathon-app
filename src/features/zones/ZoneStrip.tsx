import { useEffect, useState } from "react";
import { api, type ZonesResponse } from "@/api/client";

/** Zonas del evento con cuánta gente hay, para fichar sin etiqueta (o si la pegatina falla). */
export function ZoneStrip({ code, meId }: { code: string; meId?: string }) {
  const [data, setData] = useState<ZonesResponse | null>(null);
  useEffect(() => {
    const load = () => api.zones(code, meId).then(setData).catch(() => setData(null));
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [code, meId]);
  if (!data?.zones.length) return null;
  return (
    <>
      <div className="section-header">En la sala ahora</div>
      <div className="chips zone-strip">
        {data.zones.map((z) => (
          <a key={z.id} className={`chip ${data.myZone === z.id ? "on" : ""}`} href={`#/e/${code}/zona/${z.id}`}>
            {data.myZone === z.id && <span className="zone-dot" />}{z.name} <span className="zone-count">{z.count}</span>
          </a>
        ))}
      </div>
    </>
  );
}
