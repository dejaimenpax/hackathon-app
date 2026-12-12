// Sesión OAuth con el MCP de Nova Recruiter. El MCP no acepta API keys: hay que iniciar sesión una vez
// (npm run nova:login) y aquí se guardan y renuevan los tokens. El archivo está en .gitignore: nunca lo subas.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

export interface NovaSession {
  issuer: string;
  tokenEndpoint: string;
  clientId: string;
  clientSecret?: string;
  accessToken: string;
  refreshToken?: string;
  /** Milisegundos epoch. */
  expiresAt: number;
}

export const readSession = (file: string): NovaSession | null => {
  if (!existsSync(file)) return null;
  try { return JSON.parse(readFileSync(file, "utf-8")); } catch { return null; }
};

export const saveSession = (file: string, s: NovaSession) => writeFileSync(file, JSON.stringify(s, null, 2), "utf-8");

/** Respuesta del endpoint de token -> sesión. */
export function toSession(base: Omit<NovaSession, "accessToken" | "refreshToken" | "expiresAt">, t: { access_token: string; refresh_token?: string; expires_in?: number }, prevRefresh?: string): NovaSession {
  return { ...base, accessToken: t.access_token, refreshToken: t.refresh_token ?? prevRefresh, expiresAt: Date.now() + (t.expires_in ?? 3600) * 1000 };
}

/** Devuelve un access token válido, renovándolo con el refresh token si caduca en menos de un minuto. */
export function sessionTokens(file: string) {
  let refreshing: Promise<string> | null = null;
  return async function accessToken(): Promise<string> {
    const s = readSession(file);
    if (!s) throw new Error("No hay sesión de Nova: ejecuta npm run nova:login");
    if (s.expiresAt - Date.now() > 60_000) return s.accessToken;
    if (!s.refreshToken) throw new Error("La sesión de Nova ha caducado: ejecuta npm run nova:login");
    refreshing ??= (async () => {
      const params: Record<string, string> = { grant_type: "refresh_token", refresh_token: s.refreshToken!, client_id: s.clientId };
      if (s.clientSecret) params.client_secret = s.clientSecret;
      let res = await fetch(s.tokenEndpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params) });
      if (res.status === 400) res = await fetch(s.tokenEndpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(params) });
      if (!res.ok) throw new Error(`No he podido renovar la sesión de Nova (${res.status}): ejecuta npm run nova:login`);
      const next = toSession({ issuer: s.issuer, tokenEndpoint: s.tokenEndpoint, clientId: s.clientId, clientSecret: s.clientSecret }, await res.json(), s.refreshToken);
      saveSession(file, next);
      return next.accessToken;
    })().finally(() => { refreshing = null; });
    return refreshing;
  };
}
