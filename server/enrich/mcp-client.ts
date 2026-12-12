// Cliente MCP mínimo (Streamable HTTP, JSON-RPC) para llamar a herramientas concretas de un servidor MCP.
// Lo usamos para que Coincide solo pueda ejecutar las herramientas de lectura que elegimos (ver nova.ts).

export class McpError extends Error {}

export function createMcpClient({ url, token, clientName = "coincide" }: { url: string; token: () => Promise<string>; clientName?: string }) {
  let session: string | null = null;
  let seq = 0;

  async function rpc(method: string, params?: unknown, notify = false): Promise<any> {
    const headers: Record<string, string> = {
      authorization: `Bearer ${await token()}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(session && { "mcp-session-id": session }),
    };
    const body = notify ? { jsonrpc: "2.0", method, params } : { jsonrpc: "2.0", id: ++seq, method, params };
    const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
    session = res.headers.get("mcp-session-id") ?? session;
    if (notify) return null;
    const text = await res.text();
    if (!res.ok) throw new McpError(`MCP ${method} -> ${res.status}: ${text.slice(0, 200)}`);
    // Respuesta JSON directa o como evento SSE (`data: {...}`).
    const data = text.trimStart().startsWith("{") ? text : text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).pop() ?? "";
    const msg = JSON.parse(data);
    if (msg.error) throw new McpError(`MCP ${method}: ${msg.error.message}`);
    return msg.result;
  }

  let ready: Promise<void> | null = null;
  const init = () => (ready ??= (async () => {
    await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: clientName, version: "1.0" } });
    await rpc("notifications/initialized", undefined, true);
  })().catch((e) => { ready = null; throw e; }));

  return {
    /** Llama a una herramienta y devuelve su contenido de texto parseado como JSON si se puede. */
    async call(name: string, args: Record<string, unknown>): Promise<any> {
      await init();
      let out;
      try { out = await rpc("tools/call", { name, arguments: args }); }
      catch (e) { if (e instanceof McpError && /40[04]/.test(e.message)) { session = null; ready = null; await init(); out = await rpc("tools/call", { name, arguments: args }); } else throw e; }
      const text = (out?.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n");
      if (out?.isError) throw new McpError(`${name}: ${text.slice(0, 200)}`);
      try { return JSON.parse(text); } catch { return text; }
    },
  };
}
