// Única lectura de variables de entorno del servidor. El resto de módulos recibe la config ya resuelta.
import "dotenv/config";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export interface Config {
  port: number;
  production: boolean;
  claude: { enabled: boolean; model: string };
  presence: { ttlMs: number; demoCrowd: boolean; demoSlotMs: number };
  /**
   * MCP de Nova Recruiter. Solo se usa si hay URL y sesión OAuth (npm run nova:login). Con Claude, los facts
   * los redacta Claude; sin él, reglas. El MCP no acepta la API key de Nova; `apiKey` se guarda por si otra API de Nova la usa.
   */
  nova: { enabled: boolean; mcpUrl: string; apiKey: string; sessionFile: string };
  /**
   * Datos personales. Sin PRESIDIO_URL se usan las reglas compartidas (shared/pii.ts). `entities`: qué entidades de
   * Presidio se tapan. Nombres (PERSON) y lugares (LOCATION) no van por defecto: la app vive de nombres y ciudades.
   */
  pii: { presidio: { url: string; language: string; entities: string[]; minScore: number } };
  paths: { seed: string; db: string; dist: string };
}

const PII_ENTITIES = ["EMAIL_ADDRESS", "PHONE_NUMBER", "IBAN_CODE", "CREDIT_CARD", "IP_ADDRESS", "ES_NIF", "ES_NIE", "CRYPTO"];

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const novaSession = path.join(here, "data", "nova-oauth.json");
  return {
    port: Number(env.PORT ?? 8787),
    production: env.NODE_ENV === "production",
    claude: {
      // El SDK de Anthropic lee la clave del entorno por su cuenta; aquí solo decidimos si usarlo.
      enabled: Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN),
      model: env.CLAUDE_MODEL || "claude-opus-5-5",
    },
    presence: {
      // Cuánto dura un fichaje en una zona si la persona no vuelve a fichar.
      ttlMs: Number(env.PRESENCE_TTL_MIN ?? 20) * 60_000,
      // Gente simulada moviéndose por las zonas (solo asistentes del seed). DEMO_CROWD=0 la apaga.
      demoCrowd: env.DEMO_CROWD !== "0",
      demoSlotMs: 10 * 60_000,
    },
    nova: {
      enabled: Boolean(env.NOVA_MCP_URL && existsSync(novaSession)),
      mcpUrl: env.NOVA_MCP_URL ?? "",
      apiKey: env.NOVA_API_KEY ?? "",
      sessionFile: novaSession,
    },
    pii: {
      presidio: {
        url: env.PRESIDIO_URL ?? "",
        language: env.PII_LANGUAGE || "es",
        entities: env.PII_ENTITIES ? env.PII_ENTITIES.split(",").map((s) => s.trim()).filter(Boolean) : PII_ENTITIES,
        minScore: Number(env.PII_MIN_SCORE ?? 0.5),
      },
    },
    paths: {
      seed: path.join(here, "data", "seed.json"),
      db: path.join(here, "data", "db.json"),
      dist: path.join(here, "..", "dist"),
    },
  };
}
