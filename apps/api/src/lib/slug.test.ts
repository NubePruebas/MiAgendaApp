import assert from "node:assert/strict";
import { test } from "node:test";
import { slugify } from "./slug";

test("convierte nombres con acentos y espacios en slugs limpios", () => {
  assert.equal(slugify("Estética Mariana"), "estetica-mariana");
  assert.equal(slugify("  Salón  de  Uñas  "), "salon-de-unas");
  assert.equal(slugify("Barbería #1"), "barberia-1");
});

test("nunca devuelve un slug vacío", () => {
  assert.equal(slugify("!!!"), "negocio");
  assert.equal(slugify(""), "negocio");
});
