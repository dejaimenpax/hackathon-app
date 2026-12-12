// npm test · comprueba que las coincidencias raras pesan más que las comunes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hintFor, matchFacts, rankAttendees, roomOf } from "./match.ts";
import type { Attendee, Fact } from "./types.ts";

const f = (id: string, category: Fact["category"], label: string, year: number | null = null): Fact =>
  ({ id, category, label, year, visible: true });
const person = (id: string, facts: Fact[]): Attendee => ({ id, eventCode: "t", name: id, photo: "", facts });

test("una coincidencia rara gana a una común", () => {
  const me = [f("m1", "hobby", "Pádel"), f("m2", "vivido", "Bolonia")];
  const common = person("comun", [f("c1", "hobby", "Pádel")]);
  const rare = person("rara", [f("r1", "vivido", "Bolonia")]);
  const crowd = Array.from({ length: 10 }, (_, i) => person(`p${i}`, [f(`p${i}`, "hobby", "Padel")]));
  const room = roomOf([person("yo", me), common, rare, ...crowd]);
  const ranked = rankAttendees(me, [common, rare], room);
  assert.equal(ranked[0].attendee.id, "rara");
});

test("la pista no revela el fact del otro", () => {
  const [m] = matchFacts([f("m", "estudios", "Erasmus en Bolonia", 2016)], person("x", [f("x", "estudios", "Erasmus en Bolonia", 2016)]));
  assert.equal(hintFor(m), "Compartís algo de Bolonia");
  const [e] = matchFacts([f("m", "evento", "Mad Cool", 2023)], person("x", [f("x", "evento", "Mad Cool", 2023)]));
  assert.equal(hintFor(e), "Coincidisteis en un evento");
});
