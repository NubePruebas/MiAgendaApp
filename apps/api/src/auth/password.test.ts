import assert from "node:assert/strict";
import { test } from "node:test";
import { hashPassword, verifyPassword } from "./password";

test("verifica una contraseña correcta y rechaza una incorrecta", async () => {
  const hash = await hashPassword("demo1234");
  assert.equal(await verifyPassword("demo1234", hash), true);
  assert.equal(await verifyPassword("demo12345", hash), false);
});

test("dos hashes de la misma contraseña son distintos (salt aleatorio)", async () => {
  const first = await hashPassword("demo1234");
  const second = await hashPassword("demo1234");
  assert.notEqual(first, second);
  assert.equal(await verifyPassword("demo1234", first), true);
  assert.equal(await verifyPassword("demo1234", second), true);
});
