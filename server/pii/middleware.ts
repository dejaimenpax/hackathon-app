// Filtro de datos personales para toda la API. Va justo después de express.json(), antes de cualquier router:
// lo que llega ya está limpio cuando lo ven las rutas, el store, Claude o Nova. Y nada sale sin pasar por las reglas.
import type { RequestHandler } from "express";
import { collectStrings, dropPiiClauses, mapStrings, PII_ALLOW_BY_KEY, redact, scrubDeep, type PiiKind } from "../../shared/pii.ts";
import type { PiiGuard } from "./types.ts";

export function piiFilter(guard: PiiGuard): RequestHandler {
  return async (req, res, next) => {
    // Salida: reglas (síncronas y baratas) sobre cualquier JSON que devolvamos. Red de seguridad, no la defensa principal.
    const json = res.json.bind(res);
    res.json = (body: unknown) => json(scrubDeep(body).value);

    if (!req.body || typeof req.body !== "object") return next();
    try {
      // Entrada: cada texto pasa por el detector (Presidio + reglas, o solo reglas).
      const texts = [...new Set(collectStrings(req.body).map((s) => s.text))];
      const spans = new Map(await Promise.all(texts.map(async (t) => [t, await guard.scan(t)] as const)));
      const found = new Set<PiiKind>();
      req.body = mapStrings(req.body, (text, key) => {
        const allow = PII_ALLOW_BY_KEY[key] ?? [];
        const hits = (spans.get(text) ?? []).filter((s) => !allow.includes(s.kind));
        hits.forEach((s) => found.add(s.kind));
        const out = hits.length ? redact(text, hits) : text;
        // Un fact no debe llevar el dato ni tapado: de "Pádel, escríbeme a ana@x.com" se queda "Pádel".
        // También si ya llega tapado desde el cliente ("Pádel, escríbeme a [correo]").
        return key === "label" ? dropPiiClauses(out) : out;
      });
      // Solo los tipos, nunca el dato: el cliente lo usa para avisar de que algo se ha tapado.
      if (found.size) res.setHeader("x-coincide-pii", [...found].join(","));
      next();
    } catch (e) {
      next(e);
    }
  };
}
