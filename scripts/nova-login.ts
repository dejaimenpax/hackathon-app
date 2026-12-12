// Inicia sesión en el MCP de Nova Recruiter (OAuth 2.1 con PKCE y registro dinámico de cliente)
// y guarda los tokens en server/data/nova-oauth.json. Uso: npm run nova:login
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { exec } from "node:child_process";
import { loadConfig } from "../server/config.ts";
import { saveSession, toSession } from "../server/enrich/nova-oauth.ts";

const PORT = 8790;
const REDIRECT = `http://localhost:${PORT}/callback`;
const config = loadConfig();
const mcpUrl = config.nova.mcpUrl;
if (!mcpUrl) throw new Error("Falta NOVA_MCP_URL en .env");

const b64url = (b: Buffer) => b.toString("base64url");
const getJson = async (url: string, init?: RequestInit) => {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${url} -> ${r.status} ${await r.text()}`);
  return r.json();
};

// 1. Descubrimiento: el MCP dice qué servidor de autorización usa.
const origin = new URL(mcpUrl).origin;
const resource = await getJson(`${origin}/.well-known/oauth-protected-resource`);
const issuer: string = resource.authorization_servers[0];
const meta = await getJson(`${issuer}/.well-known/oauth-authorization-server`);

// 2. Registro dinámico de cliente (cliente público, sin secreto).
const client = await getJson(meta.registration_endpoint, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ client_name: "Coincide (hackathon)", redirect_uris: [REDIRECT], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }),
});

console.log(`Cliente registrado (autenticación en el token: ${client.token_endpoint_auth_method ?? "sin indicar"}${client.client_secret ? ", con secreto" : ""}).`);

// 3. Autorización con PKCE: abre el navegador y espera la vuelta en localhost.
const verifier = b64url(randomBytes(32));
const challenge = b64url(createHash("sha256").update(verifier).digest());
const state = b64url(randomBytes(16));
const auth = new URL(meta.authorization_endpoint);
Object.entries({ response_type: "code", client_id: client.client_id, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", state, resource: resource.resource ?? mcpUrl })
  .forEach(([k, v]) => auth.searchParams.set(k, v));

const code = await new Promise<string>((resolve, reject) => {
  const srv = createServer((req, res) => {
    const u = new URL(req.url ?? "/", REDIRECT);
    if (u.pathname !== "/callback") { res.writeHead(404).end(); return; }
    const ok = u.searchParams.get("state") === state && u.searchParams.get("code");
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(ok ? "<h1>Listo. Ya puedes cerrar esta pestaña y volver a Coincide.</h1>" : "<h1>No se ha podido iniciar sesión.</h1>");
    srv.close();
    ok ? resolve(u.searchParams.get("code")!) : reject(new Error(u.searchParams.get("error_description") ?? u.searchParams.get("error") ?? "Respuesta no válida"));
  }).listen(PORT);
  console.log(`\nAbre este enlace, inicia sesión en Nova y pulsa "Allow":\n\n${auth}\n`);
  exec(process.platform === "win32" ? `start "" "${auth}"` : `${process.platform === "darwin" ? "open" : "xdg-open"} "${auth}"`);
});

// 4. Código -> tokens.
const params: Record<string, string> = { grant_type: "authorization_code", code, redirect_uri: REDIRECT, client_id: client.client_id, code_verifier: verifier, resource: resource.resource ?? mcpUrl };
if (client.client_secret) params.client_secret = client.client_secret;
// RFC 6749 pide formulario; algunos servidores solo aceptan JSON. Probamos los dos.
let res = await fetch(meta.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params) });
if (res.status === 400) res = await fetch(meta.token_endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(params) });
if (!res.ok) throw new Error(`No he podido obtener el token (${res.status}): ${await res.text()}`);
const tokens = await res.json();
saveSession(config.nova.sessionFile, toSession({ issuer, tokenEndpoint: meta.token_endpoint, clientId: client.client_id, ...(client.client_secret && { clientSecret: client.client_secret }) }, tokens));
console.log("Sesión de Nova guardada. Reinicia el servidor (npm run dev).");
