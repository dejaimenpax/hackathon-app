import type { Config } from "../config.ts";
import type { Store } from "../store/types.ts";
import { withDemoCrowd } from "./demo-crowd.ts";
import { createMemoryPresence } from "./memory.ts";
import type { PresenceTracker } from "./types.ts";

export type { PresenceTracker } from "./types.ts";

/** Elige la implementación de presencia según la config. */
export function createPresence(config: Config, store: Store): PresenceTracker {
  const real = createMemoryPresence({ ttlMs: config.presence.ttlMs });
  return config.presence.demoCrowd ? withDemoCrowd(real, { store, slotMs: config.presence.demoSlotMs }) : real;
}
