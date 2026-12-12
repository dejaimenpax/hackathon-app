// Punto de entrada del servidor: compone config + store + IA y arranca Express.
// Para pivotar una pieza (otra base de datos, otro LLM) se cambia solo la línea que la crea.
import { createAi } from "./ai/index.ts";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { createPresence } from "./presence/index.ts";
import { createJsonStore } from "./store/json-store.ts";

const config = loadConfig();
const store = createJsonStore({ seedPath: config.paths.seed, dbPath: config.paths.db });
const ai = createAi(config);
const presence = createPresence(config, store);

createApp({ config, store, ai, presence }).listen(config.port, () =>
  console.log(`Coincide API en http://localhost:${config.port} · Claude: ${ai.name === "claude" ? "sí" : "no (modo reglas)"}`),
);
