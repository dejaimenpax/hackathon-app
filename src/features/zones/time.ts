/** "19:30" en la hora del dispositivo (en el evento, la del sitio). */
export const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
