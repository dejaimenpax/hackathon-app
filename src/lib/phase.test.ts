// npm test · reglas por fase y del intercambio de contacto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bucket, can, cleanContact, contactView } from "./phase.ts";

test("cada fase permite solo lo suyo", () => {
  assert.equal(can("antes", "meet"), false); // validar un código antes del evento
  assert.equal(can("durante", "meet"), true);
  assert.equal(can("despues", "meet"), false);
  assert.equal(can("antes", "ask"), false);
  assert.equal(can("despues", "propose"), false);
  assert.equal(can("despues", "request"), false);
  assert.equal(can("antes", "confirm"), true);
  assert.equal(can("durante", "contact"), false);
  assert.equal(can("despues", "contact"), true);
});

test("el contacto del otro solo se ve cuando los dos han compartido", () => {
  const lucia = { kind: "instagram" as const, value: "@lucia.demo" };
  const sergio = { kind: "telefono" as const, value: "+34600000000" };
  const solo = contactView({ lucia }, "sergio", "lucia");
  assert.equal(solo.theirs, null);
  assert.equal(solo.theirsShared, true);
  assert.ok(!JSON.stringify(solo).includes("lucia.demo"));
  assert.deepEqual(contactView({ lucia, sergio }, "sergio", "lucia").theirs, lucia);
});

test("el formato del contacto se valida", () => {
  assert.deepEqual(cleanContact("linkedin", "linkedin.com/in/ana-demo"), { kind: "linkedin", value: "https://www.linkedin.com/in/ana-demo" });
  assert.equal(cleanContact("linkedin", "https://evil.com/in/x"), null);
  assert.deepEqual(cleanContact("instagram", "ana.demo"), { kind: "instagram", value: "@ana.demo" });
  assert.equal(cleanContact("telefono", "123"), null);
  assert.equal(cleanContact("email", "a@b.c"), null);
});

test("las cifras pequeñas no se distinguen", () => {
  assert.deepEqual([0, 1, 2].map(bucket), [0, 0, 0]);
  assert.deepEqual([3, 4, 7, 23].map(bucket), [3, 3, 5, 20]);
});
