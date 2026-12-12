// Contrato con las etiquetas físicas del evento (pegatinas NFC y QR impresos).
// Una etiqueta solo guarda una URL: así funciona en cualquier móvil sin instalar nada.
// Para otro sensor (balizas BLE, torniquetes…) no hace falta tocar esto: ese sensor llama a POST /presence.
export type TagKind = "nfc" | "qr";

/** URL que se graba en la pegatina NFC o se imprime en el QR de una zona. */
export const zoneTagUrl = (code: string, zoneId: string, kind: TagKind, origin = location.origin) =>
  `${origin}/?src=${kind}#/e/${code}/zona/${zoneId}`;

/** URL para unirse al evento desde un QR (pantalla de la sala, carteles). */
export const eventJoinUrl = (code: string, origin = location.origin) => `${origin}/?src=qr#/e/${code}`;

/**
 * ¿Hemos llegado aquí acercando el móvil a una etiqueta? Lee ?src= y lo borra de la URL
 * para que, al navegar dentro de la app, no se vuelva a fichar sin querer.
 */
export function consumeTagArrival(): TagKind | null {
  const params = new URLSearchParams(location.search);
  const src = params.get("src");
  if (src !== "nfc" && src !== "qr") return null;
  params.delete("src");
  const search = params.toString();
  history.replaceState(history.state, "", `${location.pathname}${search ? `?${search}` : ""}${location.hash}`);
  return src;
}
