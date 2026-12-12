// Única lectura de variables de entorno del servidor. El resto de módulos recibe la config ya resuelta.
import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export interface Config {
  port: number;
  production: boolean;
  claude: { enabled: boolean; model: string };
  paths: { seed: string; db: string; dist: string };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env.PORT ?? 8787),
    production: env.NODE_ENV === "production",
    claude: {
      // El SDK de Anthropic lee la clave del entorno por su cuenta; aquí solo decidimos si usarlo.
      enabled: Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN),
      model: env.CLAUDE_MODEL || "claude-opus-5-5",
    },
    paths: {
      seed: path.join(here, "data", "seed.json"),
      db: path.join(here, "data", "db.json"),
      dist: path.join(here, "..", "dist"),
    },
  };
}
