import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyTrial, firstUse, hasFirstUseDose, kitchenEstimate } from "../static/lab-kitchen.ts";

const catalog = [
  "sal_kosher", "flor_sal", "sal_mar_gruesa", "sal_colima", "ajo_granulado", "paprika_ahumada",
  "pimienta_negra", "pimienta_blanca", "chile_arbol", "nuez_moscada", "semilla_apio",
  "romero", "cascara_limon", "tomillo",
].map(id => JSON.parse(readFileSync(new URL(`../data/ingredientes/${id}.json`, import.meta.url), "utf8")));
const mix = amounts => ({ ids: Object.keys(amounts), amounts });
const selection = mix({ sal_kosher: 50, ajo_granulado: 25, paprika_ahumada: 25 });
const trial = { blend: "1,25", food: "125", target: "750" };

test("first use needs no prior tasting and only counts actual salt ingredients by mass", () => {
  const before = structuredClone(selection);
  for (const food of ["res", "pollo", "cerdo", "cordero"]) {
    assert.deepEqual(firstUse(selection, catalog, food, 1000, false),
      { reason: "estimate", grams: 10, saltGrams: 5, limit: { name: "mezcla total", gramsPerKg: 10 } });
  }
  const salts = mix({ sal_kosher: 32, sal_mar_gruesa: 16, sal_colima: 16, ajo_granulado: 36 });
  assert.equal(firstUse(salts, catalog, "res", 1000, false, 1).grams, 7);
  assert.equal(firstUse(salts, catalog, "res", 1000, false, 0.1).grams, 7.8);
  assert.equal(firstUse(salts, catalog, "res", 1000, false, 0.01).grams, 7.81);
  assert.equal(firstUse(selection, catalog, "res", 99, false, 1).reason, "scale");
  assert.equal(firstUse(selection, catalog, "res", 99, false, 0.01).grams, 0.99);
  assert.deepEqual(selection, before);
});

test("fish and peeled shrimp use net weight; the shrimp dose never applies to other shellfish", () => {
  assert.deepEqual(firstUse(selection, catalog, "pescado", 1000, false),
    { reason: "estimate", grams: 10, saltGrams: 5, limit: { name: "mezcla total", gramsPerKg: 10 } });
  assert.deepEqual(firstUse(selection, catalog, "mariscos", 1000, false, 1, "camaron"),
    { reason: "estimate", grams: 5, saltGrams: 2.5, limit: { name: "mezcla total", gramsPerKg: 5 } });
  for (const kind of [undefined, "otro", "almeja"]) {
    assert.equal(firstUse(selection, catalog, "mariscos", 1000, false, 1, kind).reason, "shellfish");
  }
  for (const dish of ["pescado", "mariscos"]) {
    assert.equal(firstUse(selection, catalog, dish, 1000, true, 1, "camaron").reason, "salted");
    assert.equal(firstUse(selection, catalog, dish, null, false, 1, "camaron").reason, "weight");
    assert.equal(firstUse(selection, catalog, dish, 80, false, 1, "camaron").reason, "scale");
    assert.equal(firstUse(selection, catalog, dish, 80, false, 0.1, "camaron").grams, dish === "pescado" ? 0.8 : 0.4);
  }
});

test("first use never magnifies low salt or rounds the calculated blend up to the next tick", () => {
  for (const salt of [0.01, 1, 25, 49.99, 50, 55.1, 80, 99.99]) {
    const formula = mix({ sal_kosher: salt, ajo_granulado: Number((100 - salt).toFixed(2)) });
    for (const target of [1, 99, 101, 450, 1000, 18000, 100000]) {
      for (const step of [1, 0.1, 0.01]) {
        for (const dish of ["cerdo", "pescado", "mariscos"]) {
          const result = firstUse(formula, catalog, dish, target, false, step, "camaron");
          const maxSalt = dish === "mariscos" ? 0.0025 : 0.005;
          const maxBlend = dish === "mariscos" ? 0.005 : 0.01;
          const ceiling = Math.min(target * maxBlend, target * maxSalt * 100 / salt,
            target * 0.006 * 100 / formula.amounts.ajo_granulado);
          if (ceiling < step) assert.equal(result.reason, "scale");
          else {
            assert.equal(result.reason, "estimate");
            assert.ok(result.grams <= ceiling + 1e-10 && result.grams > ceiling - step - 1e-10);
            assert.ok(result.saltGrams <= target * maxSalt + 1e-10);
            assert.equal(Math.round(result.grams * 100) % Math.round(step * 100), 0);
          }
        }
      }
    }
  }
});

test("V07: the strictest food, salt or ingredient ceiling wins before rounding", () => {
  const lamb = mix({ sal_kosher: 51, romero: 35, cascara_limon: 14 });
  for (const [step, grams] of [[1, 10], [.1, 10.7], [.01, 10.71]]) {
    const result = firstUse(lamb, catalog, "cordero", 1500, false, step);
    assert.equal(result.grams, grams);
    assert.deepEqual(result.limit, { name: "romero", gramsPerKg: 2.5 });
    assert.ok(grams * .35 / 1.5 <= 2.5);
    assert.equal(firstUse(lamb, catalog, "cordero", 1400, false, step).grams, 10);
  }
  const herbs = mix({ sal_kosher: 30, romero: 35, tomillo: 35 });
  assert.equal(firstUse(herbs, catalog, "pollo", 1000, false, .01).grams, 5.71);
  assert.equal(firstUse(herbs, catalog, "pollo", 150, false, 1).reason, "scale");
  const salty = mix({ sal_kosher: 80, romero: 20 });
  assert.equal(firstUse(salty, catalog, "pollo", 1000, false, .01).limit.name, "sal total");
  assert.equal(firstUse(lamb, catalog, "mariscos", 1000, false, .01, "camaron").grams, 4.9);
});

test("first-use preview separates an initial test from a supported dose, including finish-only ranges", () => {
  assert.ok(hasFirstUseDose(selection, catalog, "res"));
  assert.ok(hasFirstUseDose(selection, catalog, "mariscos"));
  assert.ok(!hasFirstUseDose(selection, catalog, "vegetales"));
  assert.ok(!hasFirstUseDose(mix({ ajo_granulado: 50, romero: 50 }), catalog, "res"));
  assert.ok(!hasFirstUseDose(mix({ sal_kosher: 90, chile_arbol: 10 }), catalog, "res"));
  assert.equal(firstUse(mix({ flor_sal: 30, ajo_granulado: 70 }), catalog, "res", 1000, false).reason, "finish");
  for (const maximo of ["", undefined, null, 2, "1.2 g/porción", "0 g/kg", "2 g"]) {
    const altered = catalog.map(item => item.id === "ajo_granulado" ? { ...item, dosificacion: { maximo } } : item);
    assert.equal(firstUse(selection, altered, "res", 1000, false).reason, "unknown");
  }
});

test("unsupported ingredients, previously salted foods and strong spices only get a sample guide", () => {
  for (const dish of ["", "vegetales", "otro"]) {
    assert.equal(firstUse(selection, catalog, dish, 1000, false).reason, "other");
  }
  assert.equal(firstUse(selection, catalog, "pollo", 1000, true).reason, "salted");
  for (const [amounts, reason] of [
    [{ ajo_granulado: 90, paprika_ahumada: 10 }, "unsalted"],
    [{ sal_kosher: 90, chile_arbol: 10 }, "strong"],
    [{ sal_kosher: 90, nuez_moscada: 10 }, "strong"],
    [{ sal_kosher: 70, pimienta_negra: 15, pimienta_blanca: 15 }, "strong"],
    [{ sal_kosher: 80, semilla_apio: 20 }, "unknown"],
    [{ sal_kosher: 80, desco: 20 }, "unknown"],
  ]) {
    for (const dish of ["res", "pescado", "mariscos"]) {
      assert.deepEqual(firstUse(mix(amounts), catalog, dish, 1000, false, 1, "camaron"), { reason });
    }
  }
  for (const target of [null, NaN, 0, -1, Infinity, 100001]) {
    assert.equal(firstUse(selection, catalog, "res", target, false).reason, "weight");
  }
});

test("no estimate for a stale edit, incomplete selection or a non-100 g batch", () => {
  for (const value of [
    ...[NaN, 0, 0.005, 25, 49.99, 50.01, 100].map(a => mix({ sal_kosher: a, ajo_granulado: 50 })),
    { ...selection, typed: { sal_kosher: "50," } },
  ]) {
    assert.equal(firstUse(value, catalog, "res", 1000, false).reason, "incomplete");
    const result = kitchenEstimate(value, trial);
    assert.equal(result.batch, null);
    assert.equal(result.coverage, null);
    assert.equal(result.required, null);
  }
});

test("personal trial: coverage precedes a target, and repeating never resizes the batch", () => {
  for (const values of [emptyTrial, { ...trial, blend: "" }, { ...trial, food: " " }]) {
    const result = kitchenEstimate(selection, values);
    assert.equal(result.coverage, null);
    assert.equal(result.required, null);
    assert.deepEqual(result.errors, {});
  }
  const result = kitchenEstimate(selection, { ...trial, target: "" });
  assert.equal(result.coverage, 10000);
  assert.equal(result.required, null);
  assert.equal(kitchenEstimate(selection, trial).required, 7.5);
  const big = kitchenEstimate(selection, { blend: "2,5", food: "100", target: "18000" });
  assert.equal(big.required, 450);
  assert.equal(big.coverage, 4000);
  assert.equal(big.batch, 100);
});

test("personal trial rounds once, supports comma and dot and rejects malformed weights", () => {
  for (const blend of [".67", " 0,67 "]) {
    const result = kitchenEstimate(selection, { blend, food: "2", target: "3" });
    assert.equal(result.required, 1.01);
    assert.equal(result.coverage, 298.51);
  }
  for (const key of Object.keys(trial)) {
    for (const raw of ["0", "-1", "0,001", "1.2.3", "1e2", "3 g", "Infinity", "100000.01", "1,"]) {
      const result = kitchenEstimate(selection, { ...trial, [key]: raw });
      assert.ok(result.errors[key]);
      assert.equal(result.coverage, key === "target" ? 10000 : null);
      assert.equal(result.required, null);
    }
  }
});
