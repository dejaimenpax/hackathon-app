import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** Código QR en SVG (se ve nítido al imprimir o proyectar). */
export function QrCode({ text, size = 160, dark = "#111111", light = "#ffffff" }: { text: string; size?: number; dark?: string; light?: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let alive = true;
    QRCode.toString(text, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark, light } })
      .then((s) => { if (alive) setSvg(s); })
      .catch(() => { if (alive) setSvg(""); });
    return () => { alive = false; };
  }, [text, dark, light]);
  return <div className="qr" role="img" aria-label={`Código QR: ${text}`} style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
