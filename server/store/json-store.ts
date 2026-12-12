import fs from "node:fs";
import type { Attendee, EventInfo } from "../../shared/domain.ts";
import type { Store } from "./types.ts";

interface Db {
  seedVersion?: number;
  events: Record<string, EventInfo>;
  attendees: Attendee[];
}

/**
 * Store en un archivo JSON. Todo vive en memoria y se reescribe entero en cada cambio.
 * Vale para demo con un solo proceso: no tiene concurrencia ni escala.
 */
export function createJsonStore({ seedPath, dbPath }: { seedPath: string; dbPath: string }): Store {
  function load(): Db {
    // Si los datos de demo cambian (seedVersion), la base local se regenera desde seed.json.
    const seed = JSON.parse(fs.readFileSync(seedPath, "utf8"));
    if (fs.existsSync(dbPath)) {
      const cur = JSON.parse(fs.readFileSync(dbPath, "utf8"));
      if (cur.seedVersion === seed.seedVersion) return cur;
    }
    fs.writeFileSync(dbPath, JSON.stringify(seed, null, 2));
    return seed;
  }
  let db = load();
  const save = () => fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));

  return {
    async getEvent(code) {
      return db.events[code];
    },
    async saveEvent(event) {
      db.events[event.code] = event;
      save();
      return event;
    },
    async listAttendees(eventCode) {
      return db.attendees.filter((a) => a.eventCode === eventCode);
    },
    async upsertAttendee(a) {
      const i = db.attendees.findIndex((x) => x.id === a.id && x.eventCode === a.eventCode);
      if (i >= 0) db.attendees[i] = a; else db.attendees.push(a);
      save();
      return a;
    },
    async restoreDemoMe(eventCode) {
      const seed = JSON.parse(fs.readFileSync(seedPath, "utf8")) as Db;
      const orig = seed.attendees.find((a) => a.demoMe && a.eventCode === eventCode);
      const i = db.attendees.findIndex((a) => a.id === orig?.id);
      if (!orig || i < 0) return undefined;
      db.attendees[i] = orig;
      save();
      return orig;
    },
    async reset() {
      fs.copyFileSync(seedPath, dbPath);
      db = load();
    },
  };
}
