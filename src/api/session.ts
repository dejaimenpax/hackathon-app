// Identidad local: mi perfil por evento se recuerda en este dispositivo (no hay login).
import type { Attendee } from "@shared/domain";

const KEY = (code: string) => `coincide:me:${code}`;

export const session = {
  getMe: (code: string): Attendee | null => {
    try { return JSON.parse(localStorage.getItem(KEY(code)) ?? "null"); } catch { return null; }
  },
  setMe: (code: string, me: Attendee) => {
    localStorage.setItem(KEY(code), JSON.stringify(me));
    localStorage.removeItem(KEY(code) + ":out");
  },
  clearMe: (code: string) => {
    localStorage.removeItem(KEY(code));
    localStorage.setItem(KEY(code) + ":out", "1");
  },
  loggedOut: (code: string) => localStorage.getItem(KEY(code) + ":out") === "1",
};
