import { Router } from "express";
import { matchFacts } from "../src/lib/match.ts";
import type { Attendee, Finding, Search } from "../src/lib/types.ts";
import { findReply, rules, SPOT } from "./findReply.ts";
import { isGuest, metIds, type PeopleDb } from "./people.ts";

const WAIT = 10 * 60_000; // lo que dura un aviso sin contestar
const MAX_WAITING = 3;
const age = (iso: string) => Date.now() - Date.parse(iso);
const now = () => new Date().toISOString();

/**
 * Encontrar a alguien en el evento (idea de la rama ernesto2604): una persona busca, la otra recibe un aviso
 * y, solo si acepta, se dicen dónde están. Un "ahora no" nunca se le cuenta a quien buscaba.
 */
export function findRoutes(getDb: () => PeopleDb, save: () => void) {
  const r = Router();
  const all = () => (getDb().searches ??= []);
  const find = (code: string, id: unknown) => getDb().attendees.find((a) => a.eventCode === code && a.id === id);
  const between = (code: string, a: string, b: string) => all().find((s) => s.eventCode === code && [s.from, s.to].includes(a) && [s.from, s.to].includes(b));
  const drop = (s: Search) => { getDb().searches = all().filter((x) => x !== s); };
  const common = (me: Attendee, other: Attendee) =>
    matchFacts(me.facts.filter((f) => f.visible), { ...other, facts: other.facts.filter((f) => f.visible) });

  const botOf = (s: Search) => [s.from, s.to].map((id) => find(s.eventCode, id)).find((a) => a?.seed && !a.demoMe && !isGuest(getDb(), s.eventCode, a.id));
  const turnsOf = (s: Search, bot: Attendee) => s.messages.slice(-16).map((m) => ({ mine: m.from === bot.id, text: m.text }));
  const typing = new Set<Search>();

  /** El asistente de demo contesta a lo último que le has dicho. Si escribes más mientras piensa, lo tiene en cuenta. */
  async function answerAs(s: Search) {
    const bot = botOf(s), me = find(s.eventCode, s.from === bot?.id ? s.to : s.from);
    if (!bot || !me || typing.has(s) || s.messages.length > 40) return;
    typing.add(s);
    try {
      for (let i = 0; i < 4; i++) {
        const n = s.messages.length;
        const [text] = await Promise.all([findReply(bot.name.split(" ")[0], me.name.split(" ")[0], common(me, bot)[0]?.text ?? "", turnsOf(s, bot)), new Promise((ok) => setTimeout(ok, 1500))]);
        if (!all().includes(s)) return; // ha dejado de buscar
        if (s.messages.length !== n) continue;
        s.messages.push({ from: bot.id, at: now(), simulated: true, text });
        return save();
      }
    } finally { typing.delete(s); }
  }

  /** Los asistentes de demo no tienen móvil: aceptan solos y dicen dónde están. Lo demás lo contesta answerAs. */
  function simulate(s: Search) {
    const bot = botOf(s);
    if (!bot) return false;
    const say = (text: string) => { s.messages.push({ from: bot.id, at: now(), simulated: true, text }); return true; };
    const hello = () => say(`Hola, ${find(s.eventCode, s.from === bot.id ? s.to : s.from)?.name.split(" ")[0]}. Estoy ${SPOT}. ¿Dónde estás tú?`);
    if (s.status === "pending" && s.to === bot.id && age(s.at) > 4000) { s.status = "accepted"; return hello(); }
    if (s.status !== "accepted") return false;
    const his = s.messages.filter((m) => m.from === bot.id), last = s.messages.at(-1);
    if (!his.length) return hello();
    // Si el servidor se reinició a media respuesta, no se queda sin contestar.
    if (last && last.from !== bot.id && !typing.has(s) && age(last.at) > 20_000) return say(rules(turnsOf(s, bot)));
    return false;
  }

  function view(code: string, me: Attendee): Finding[] {
    const mine = all().filter((s) => s.eventCode === code && [s.from, s.to].includes(me.id));
    if (mine.filter(simulate).length) save();
    const met = metIds(getDb(), code, me.id);
    return mine.flatMap((s): Finding[] => {
      const sent = s.from === me.id;
      const other = find(code, sent ? s.to : s.from);
      if (!other || met.has(other.id)) return [];
      const old = s.status !== "accepted" && age(s.at) > WAIT;
      if (!sent && (s.status === "declined" || old)) return [];
      return [{
        person: { id: other.id, name: other.name, photo: other.photo }, common: common(me, other)[0]?.text ?? "", sent,
        status: s.status === "accepted" ? "accepted" : old ? "expired" : "waiting",
        messages: s.status === "accepted" ? s.messages.map(({ from, ...m }) => ({ ...m, mine: from === me.id })) : [],
        typing: typing.has(s), together: !!s.together,
      }];
    });
  }

  r.get("/:code/find/:meId", (req, res) => {
    const me = find(req.params.code, req.params.meId);
    if (!me) return res.status(404).json({ error: "No te encuentro en este evento" });
    res.json(view(req.params.code, me));
  });

  // "Buscar": avisa a la otra persona. Si ella ya me buscaba a mí, quedáis conectados.
  r.post("/:code/find/:meId/:otherId", (req, res) => {
    const { code, meId, otherId } = req.params;
    const me = find(code, meId), other = find(code, otherId);
    if (!me || !other || me === other) return res.status(404).json({ error: "No encuentro a esa persona en este evento" });
    const first = other.name.split(" ")[0];
    if (other.noFind) return res.status(403).json({ error: `${first} prefiere que no le busquen.` });
    if (!common(me, other).length) return res.status(403).json({ error: `Solo puedes buscar a quien coincide contigo.` });
    const s = between(code, meId, otherId);
    if (s && s.to === meId && s.status !== "accepted") s.status = "accepted";
    else if (s) { if (s.status !== "accepted" && age(s.at) > WAIT) s.at = now(); } // quien dijo "ahora no" no vuelve a recibir el aviso
    else {
      if (all().filter((x) => x.eventCode === code && x.from === meId && x.status !== "accepted" && age(x.at) < WAIT).length >= MAX_WAITING) return res.status(429).json({ error: "Ya estás buscando a 3 personas. Espera a que contesten." });
      all().push({ eventCode: code, from: meId, to: otherId, at: now(), status: "pending", messages: [] });
    }
    save();
    res.json(view(code, me));
  });

  r.post("/:code/find/:meId/:otherId/answer", (req, res) => {
    const { code, meId, otherId } = req.params;
    const me = find(code, meId), s = between(code, meId, otherId);
    if (!me || !s || s.to !== meId || s.status !== "pending" || age(s.at) > WAIT) return res.status(404).json({ error: "Este aviso ya no está pendiente" });
    s.status = req.body?.accept === true ? "accepted" : "declined";
    save();
    res.json(view(code, me));
  });

  r.post("/:code/find/:meId/:otherId/messages", (req, res) => {
    const { code, meId, otherId } = req.params;
    const me = find(code, meId), s = between(code, meId, otherId);
    if (!me || s?.status !== "accepted") return res.status(403).json({ error: "Podréis escribiros cuando acepte" });
    const text = String(req.body?.text ?? "").trim().slice(0, 300);
    if (!text) return res.status(400).json({ error: "Escribe algo" });
    s.messages.push({ from: meId, at: now(), text });
    save();
    void answerAs(s);
    res.json(view(code, me));
  });

  // "Ya estamos juntos": vale para los dos móviles. El código se pide después, al acabar de hablar.
  r.post("/:code/find/:meId/:otherId/together", (req, res) => {
    const { code, meId, otherId } = req.params;
    const me = find(code, meId), s = between(code, meId, otherId);
    if (!me || s?.status !== "accepted") return res.status(404).json({ error: "Ya no os estáis buscando" });
    s.together = req.body?.on === true;
    save();
    res.json(view(code, me));
  });

  // Dejar de buscar. Se borra también lo que os habéis dicho.
  r.delete("/:code/find/:meId/:otherId", (req, res) => {
    const { code, meId, otherId } = req.params;
    const me = find(code, meId), s = between(code, meId, otherId);
    if (!me) return res.status(404).json({ error: "No te encuentro en este evento" });
    // Si había dicho "ahora no", se conserva para que no le lleguen más avisos.
    if (s && s.status !== "declined") { drop(s); save(); }
    else if (s) { s.at = new Date(Date.now() - WAIT).toISOString(); save(); }
    res.json(view(code, me));
  });

  // --- Solo para la maqueta: alguien de la sala busca al perfil de demo.
  r.post("/:code/demo-find/:meId", (req, res) => {
    const { code, meId } = req.params;
    const me = find(code, meId);
    if (!me?.demoMe) return res.status(404).json({ error: "Solo se puede con el perfil de demo" });
    if (me.noFind) return res.status(403).json({ error: "Tienes apagado que te busquen." });
    const met = metIds(getDb(), code, meId);
    const who = getDb().attendees.filter((a) => a.eventCode === code && a.seed && !a.demoMe && !isGuest(getDb(), code, a.id) && !met.has(a.id) && !between(code, meId, a.id))
      .map((a) => ({ a, n: common(me, a).length })).sort((x, y) => y.n - x.n)[0];
    if (!who?.n) return res.status(404).json({ error: "No queda nadie que coincida contigo" });
    all().push({ eventCode: code, from: who.a.id, to: meId, at: now(), status: "pending", messages: [] });
    save();
    res.json(view(code, me));
  });
  return r;
}
