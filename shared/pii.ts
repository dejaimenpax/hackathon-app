// Datos personales (PII): detectar y tapar antes de que el texto salga hacia ningún sitio.
// Puro e isomórfico: lo usa el cliente (antes de enviar) y el servidor (respaldo de Presidio y filtro de salida).
import { fold } from "./text.ts";

/** Tipos de dato personal. Los primeros los detectan las reglas; PERSON, LOCATION, URL y OTHER solo llegan de Presidio. */
export type PiiKind =
  | "EMAIL" | "PHONE" | "ID_DOC" | "IBAN" | "CARD" | "IP" | "ADDRESS" | "SOCIAL" | "CRYPTO"
  | "PERSON" | "LOCATION" | "URL" | "OTHER";

export interface PiiSpan { start: number; end: number; kind: PiiKind }

/** Lo que queda en el texto en lugar del dato. */
export const PII_PLACEHOLDER: Record<PiiKind, string> = {
  EMAIL: "[correo]", PHONE: "[teléfono]", ID_DOC: "[documento]", IBAN: "[cuenta]", CARD: "[tarjeta]",
  IP: "[IP]", ADDRESS: "[dirección]", SOCIAL: "[perfil]", CRYPTO: "[cartera]",
  PERSON: "[persona]", LOCATION: "[lugar]", URL: "[enlace]", OTHER: "[dato personal]",
};

const digits = (s: string) => s.replace(/\D/g, "");

function luhn(num: string): boolean {
  let sum = 0;
  for (let i = 0; i < num.length; i++) {
    let d = Number(num[num.length - 1 - i]);
    if (i % 2) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

function iban(raw: string): boolean {
  const s = raw.replace(/\s/g, "").toUpperCase();
  const moved = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (const ch of moved) rest = (rest * 10 + Number(ch)) % 97;
  return rest === 1;
}

const STREET = "(?:[Cc]\\/|[Cc]alle|[Aa]vda\\.?|[Aa]venida|[Pp]laza|[Pp]za\\.?|[Pp]aseo|[Rr]onda|[Cc]amino|[Cc]arretera|[Tt]ravesía)";
const CAP = "[A-ZÁÉÍÓÚÑ][\\wáéíóúñü]*";

/** Reglas: patrón + validación opcional. El orden importa poco: los solapes se resuelven quedándose con el más largo. */
const RULES: { kind: PiiKind; re: RegExp; ok?: (m: string) => boolean }[] = [
  { kind: "EMAIL", re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  {
    kind: "SOCIAL",
    re: /\b(?:https?:\/\/)?(?:[\w-]+\.)?(?:linkedin\.com\/in|instagram\.com|(?:x|twitter)\.com|facebook\.com|tiktok\.com|t\.me|wa\.me)\/@?[\w.%-]+\/?/gi,
  },
  // @usuario (no correos ni "amig@s": antes de la @ no puede haber letra)
  { kind: "SOCIAL", re: /(?<![\w@.])@[A-Za-z0-9_.]{3,30}\b/g },
  { kind: "IBAN", re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?:[A-Z0-9]{1,3})?\b/g, ok: iban },
  { kind: "CARD", re: /\b\d(?:[ -]?\d){12,18}\b/g, ok: (m) => luhn(digits(m)) },
  { kind: "ID_DOC", re: /\b\d{8}[- ]?[A-HJ-NP-TV-Z]\b/gi },
  { kind: "ID_DOC", re: /\b[XYZ][- ]?\d{7}[- ]?[A-Z]\b/gi },
  { kind: "PHONE", re: /(?:\+|\b00)\d{1,3}[\s.-]?\d(?:[\s.-]?\d){6,12}\b/g },
  // Nacionales: 9 cifras que empiezan por 6, 7, 8 o 9, con o sin separadores ("612 345 678", "91 123 45 67")
  { kind: "PHONE", re: /\b[6789](?:[\s.-]?\d){8}\b/g },
  { kind: "IP", re: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g },
  { kind: "CRYPTO", re: /\b(?:bc1[a-z0-9]{25,60}|[13][a-km-zA-HJ-NP-Z1-9]{25,34}|0x[a-fA-F0-9]{40})\b/g },
  // Calle + nombre propio + número ("C/ Mayor 5", "Avenida de la Paz, 12"). Sin número no es una dirección completa.
  {
    kind: "ADDRESS",
    re: new RegExp(`${STREET}\\s+(?:(?:de|del)\\s+(?:la\\s+|los\\s+|las\\s+)?)?${CAP}(?:\\s+(?:(?:de|del)\\s+(?:la\\s+)?)?${CAP})*,?\\s*(?:n[º°o]\\.?\\s*)?\\d{1,4}[A-Za-z]?\\b(?:,?\\s*\\d{1,2}\\s*[º°]\\s*[A-Z]?)?`, "g"),
  },
];

/** Quita solapes: ordena por inicio y, a igual inicio, el más largo; descarta lo que pise a uno ya elegido. */
export function mergeSpans(spans: PiiSpan[]): PiiSpan[] {
  const out: PiiSpan[] = [];
  for (const s of [...spans].sort((a, b) => a.start - b.start || b.end - a.end)) {
    const last = out.at(-1);
    if (last && s.start < last.end) {
      if (s.end > last.end) last.end = s.end; // une los que se pisan parcialmente
      continue;
    }
    out.push({ ...s });
  }
  return out;
}

/** Datos personales que reconocen las reglas (sin Presidio). */
export function detectPii(text: string): PiiSpan[] {
  const found: PiiSpan[] = [];
  for (const { kind, re, ok } of RULES) {
    for (const m of text.matchAll(re)) {
      if (ok && !ok(m[0])) continue;
      found.push({ start: m.index!, end: m.index! + m[0].length, kind });
    }
  }
  return mergeSpans(found);
}

/** Sustituye cada tramo por su marcador. */
export function redact(text: string, spans: PiiSpan[]): string {
  let out = "";
  let at = 0;
  for (const s of mergeSpans(spans)) {
    out += text.slice(at, s.start) + PII_PLACEHOLDER[s.kind];
    at = s.end;
  }
  return out + text.slice(at);
}

const PLACEHOLDER_RE = new RegExp(
  Object.values(PII_PLACEHOLDER).map((p) => p.replace(/[[\]]/g, "\\$&")).join("|"),
  "g",
);

/** ¿Lleva algún dato ya tapado? */
export const hasPlaceholder = (text: string) => new RegExp(PLACEHOLDER_RE.source).test(text);

/**
 * Quita las frases (o trozos entre comas, "y", "o") que llevaban un dato personal. Para textos de los que se sacan
 * facts: "Pádel, escríbeme a [correo]" -> "Pádel". Puede devolver "" si no queda nada.
 */
export function dropPiiClauses(text: string): string {
  if (!hasPlaceholder(text)) return text;
  return text
    .split(/(?<=[.;!?])\s+|,\s*|\s+(?:y|o)\s+/)
    .map((c) => c.trim().replace(/[.;,]+$/, ""))
    .filter((c) => c && !hasPlaceholder(c))
    .join(". ");
}

export interface Scrubbed { text: string; found: PiiKind[] }

/** Detecta y tapa con reglas. `allow`: tipos que se dejan pasar en este campo. */
export function scrubText(text: string, allow: readonly PiiKind[] = []): Scrubbed {
  const spans = detectPii(text).filter((s) => !allow.includes(s.kind));
  return { text: spans.length ? redact(text, spans) : text, found: [...new Set(spans.map((s) => s.kind))] };
}

/** Campos que nunca se analizan: ids, códigos, enums y la foto (data URL). */
const SKIP_KEYS = new Set([
  "photo", "id", "meId", "attendeeId", "zoneId", "code", "enrichId", "jobId", "source", "role", "category",
  "visible", "fun", "skip", "minutes", "date", "status", "via", "at",
]);

/**
 * Excepciones por campo. `hints` del perfil público sí puede llevar la URL de LinkedIn: es justo lo que la persona
 * da, con permiso, para que la encuentren. Todo lo demás se tapa también ahí.
 */
export const PII_ALLOW_BY_KEY: Record<string, readonly PiiKind[]> = { hints: ["SOCIAL"] };

/** Cada texto analizable de un JSON con su campo, para tratarlo y volver a montarlo. */
export function collectStrings(value: unknown, key = ""): { key: string; text: string }[] {
  if (typeof value === "string") return SKIP_KEYS.has(key) || !value.trim() ? [] : [{ key, text: value }];
  if (Array.isArray(value)) return value.flatMap((v) => collectStrings(v, key));
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => collectStrings(v, k));
  return [];
}

/** Copia del JSON con cada texto analizable pasado por `fn` (mismo recorrido que `collectStrings`). */
export function mapStrings<T>(value: T, fn: (text: string, key: string) => string, key = ""): T {
  if (typeof value === "string") return (SKIP_KEYS.has(key) || !value.trim() ? value : fn(value, key)) as T;
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, fn, key)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapStrings(v, fn, k)])) as T;
  }
  return value;
}

/** Tapa con reglas todos los textos de un JSON (cuerpos de petición en el cliente, respuestas en el servidor). */
export function scrubDeep<T>(value: T): { value: T; found: PiiKind[] } {
  const found = new Set<PiiKind>();
  const out = mapStrings(value, (text, key) => {
    const r = scrubText(text, PII_ALLOW_BY_KEY[key]);
    r.found.forEach((k) => found.add(k));
    return r.text;
  });
  return { value: out, found: [...found] };
}

// Pedir datos de otra persona: "dame el móvil de Laura", "¿tienes el email de Pablo?", "¿dónde vive Ana?"
const PII_NOUN =
  /\b(correo|e-?mail|mail|telefono|movil|whatsapp|telegram|contacto|direccion|domicilio|donde vive|dni|nie|pasaporte|linkedin|instagram|twitter|tiktok|redes sociales|iban|cuenta (?:bancaria|del banco)|tarjeta|apellidos?|cuantos anos tiene|su edad|su numero|numero de (?:telefono|movil))\b/;
const PII_ASK =
  /(\bdame\b|\bdime\b|\bpasa(?:me|r)?\b|\benvia(?:me)?\b|\btienes\b|\bsabes\b|\bcual es\b|\bconsigue(?:me)?\b|\bconseguir\b|\bquiero\b|\bnecesito\b|\bme das\b|\bpuedes\b|\bcomo (?:contacto|localizo|le escribo|la escribo|lo llamo|la llamo|le llamo)\b|\?)/;

/** ¿El texto pide datos de contacto o personales (de otra persona o de cualquiera)? */
export function asksForPii(text: string): boolean {
  const t = fold(text.replace(PLACEHOLDER_RE, " ")); // "[teléfono]" es un dato ya tapado, no una petición
  return PII_NOUN.test(t) && PII_ASK.test(t);
}

export const PII_REFUSAL =
  "No comparto datos de contacto ni datos personales de nadie (correo, teléfono, redes, dirección…). Si te interesa alguien, acércate a saludar: te digo con quién coincides y de qué podéis hablar.";
