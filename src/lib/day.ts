// El día de hoy en la zona horaria de la persona. En la maqueta se puede adelantar para enseñar los recordatorios.
const KEY = "coincide:demo-day";
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const real = () => iso(new Date());

export const demoDay = () => { const d = localStorage.getItem(KEY); return d && d > real() ? d : null; };
export const setDemoDay = (d: string | null) => { if (d) localStorage.setItem(KEY, d); else localStorage.removeItem(KEY); };
export const today = () => demoDay() ?? real();

/** "hoy", "mañana", "ayer" o "14 dic". */
export function dayName(day: string) {
  const n = Math.round((Date.parse(day) - Date.parse(today())) / 864e5);
  if (n === 0) return "hoy";
  if (n === 1) return "mañana";
  if (n === -1) return "ayer";
  return new Date(`${day}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}
export const dayOf = (at: string) => iso(new Date(at));
