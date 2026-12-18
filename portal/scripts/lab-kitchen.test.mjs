import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clearTrialMeasurements, emptyTrial, firstUse, hasFirstUseDose, kitchenDose, kitchenEstimate,
  doseImpact, recipeSeasoning, suggestionDose } from "../static/lab-kitchen.ts";
import { QUICK_COOKS } from "../data/quick-cooks.ts";
import { labPreset } from "../static/lab-presets.ts";

const catalog = [
  "sal_kosher", "flor_sal", "sal_mar_gruesa", "sal_colima", "ajo_granulado", "paprika_ahumada",
  "pimienta_negra", "pimienta_blanca", "chile_arbol", "nuez_moscada", "semilla_apio",
  "romero", "cascara_limon", "tomillo", "cebolla_tostada", "cebolla_granulada",
  "paprika_dulce", "perejil_seco", "semilla_cilantro",
].map(id => JSON.parse(readFileSync(new URL(`../data/ingredientes/${id}.json`, import.meta.url), "utf8")));
const mix = amounts => ({ ids: Object.keys(amounts), amounts });
const selection = mix({ sal_kosher: 50, ajo_granulado: 25, paprika_ahumada: 25 });
const trial = { blend: "1,25", food: "125", target: "750" };

test("a suggestion previews the dose that the kitchen and recipe actually use after the change", () => {
  const herbal = mix({ sal_kosher: 30, ajo_granulado: 15, paprika_ahumada: 20, romero: 35 });
  const target = { ...emptyTrial, target: "800" };
  const preview = suggestionDose(selection, herbal, catalog, target, "cerdo", 1, 109);
  assert.deepEqual(preview, { caution: true, text: "Dosis para 800 g netos: 8 g → 5 g. Sal: 4 → 1.5 g." });
  assert.match(recipeSeasoning(herbal, catalog, target, "cerdo", 1, 109).dose, /5 g de mezcla para 800 g/);
  const boneIn = { ...target, target: "2500.5" };
  const before = kitchenDose(selection, catalog, boneIn, "res", .01, 106);
  const after = kitchenDose(herbal, catalog, boneIn, "res", .01, 106);
  assert.equal(suggestionDose(selection, herbal, catalog, boneIn, "res", .01, 106, ["salado"]).text,
    "Dosis para 2,500.5 g con hueso: " + before.grams + " g → " + after.grams + " g.");
  assert.match(suggestionDose(herbal, selection, catalog, target, "cerdo", 1, 109).text, /5 g → 8 g/);
  assert.match(suggestionDose(selection, herbal, catalog, { ...target, cut: "neto" }, "res", 1, 106).text,
    /Solo en la calculadora/);
  assert.equal(suggestionDose(selection, herbal, catalog, { ...target, salted: true }, "cerdo", 1, 109), undefined);
  assert.equal(suggestionDose(selection, herbal, catalog, { ...target, target: "abc" }, "cerdo", 1), undefined);
  assert.equal(suggestionDose(selection, selection, catalog, target, "cerdo", 1), undefined);
});

test("less pepper per jar can give more pepper on brisket; show both directions at the actual scale", () => {
  const original = mix({ sal_kosher: 60, pimienta_negra: 13, ajo_granulado: 10, cebolla_tostada: 17 });
  const other = mix({ sal_kosher: 42, paprika_dulce: 20, cebolla_tostada: 16, perejil_seco: 11, pimienta_negra: 11 });
  const options = { recipeId: 107, food: "res", priorities: ["picante"] };
  const reference = doseImpact(catalog, original, other, options);
  assert.equal(reference.penalty, 1);
  assert.match(reference.warning, /1 kg neto · pimienta negra: 1.04 → 1.1 g. Baja en el lote/);
  const target = { ...emptyTrial, target: "1000" };
  const preview = suggestionDose(original, other, catalog, target, "res", 1, 107, options.priorities);
  assert.equal(preview.caution, true);
  assert.match(preview.text, /8 g → 10 g. pimienta negra: 1.04 → 1.1 g/);
  assert.match(doseImpact(catalog, other, original, options, target).warning, /Sube en el lote, pero baja/);
  assert.equal(doseImpact(catalog, original, other, { ...options, priorities: ["herbal"] }).penalty, 0);
  for (const value of [{ repeat: true }, { salted: true }, { target: "mal" }, { cut: "otro" }]) {
    assert.equal(doseImpact(catalog, original, other, options, { ...target, ...value }).penalty, 0);
  }
});

test("salt is checked on the food even at an unchanged dose, unless the user requested salinity", () => {
  const fish = mix({ sal_kosher: 55, cascara_limon: 14, perejil_seco: 9, cebolla_granulada: 22 });
  const other = mix({ sal_kosher: 23, paprika_dulce: 19, cebolla_tostada: 34, perejil_seco: 8,
    cascara_limon: 9, semilla_cilantro: 7 });
  const options = { recipeId: 115, food: "pescado", priorities: ["acido", "citrico", "herbal"] };
  assert.match(doseImpact(catalog, fish, other, options).warning, /Sal: 4.95 → 2.3 g/);
  assert.match(doseImpact(catalog, other, fish, options).warning, /Sal: 2.3 → 4.95 g/);
  assert.equal(doseImpact(catalog, fish, other, { ...options, priorities: ["salado"] }).penalty, 0);
  const mild = mix({ sal_kosher: 25, ajo_granulado: 25, cebolla_tostada: 25, paprika_ahumada: 25 });
  const oneKg = { ...emptyTrial, target: "1000" };
  assert.match(suggestionDose(selection, mild, catalog, oneKg, "res", 1).text, /Sal: 5 → 2.5 g/);
  assert.equal(suggestionDose(selection, mild, catalog, oneKg, "res", 1, 107, ["salado"]), undefined);
});

test("the preview distinguishes scale limits, unsupported ingredients and invalidated personal measurements", () => {
  const strong = mix({ sal_kosher: 45, ajo_granulado: 25, paprika_ahumada: 25, chile_arbol: 5 });
  const herbal = mix({ sal_kosher: 30, ajo_granulado: 15, paprika_ahumada: 20, romero: 35 });
  for (const value of [trial, emptyTrial, undefined]) {
    const change = suggestionDose(selection, strong, catalog, value, "res", 1, 103);
    assert.equal(change.caution, true);
    assert.match(change.text, /no hay dosis automática/);
  }
  assert.match(suggestionDose(selection, herbal, catalog, { ...trial, target: "100" }, "res", 1, 103).text,
    /precisión de tu báscula/);
  assert.match(suggestionDose(strong, selection, catalog, trial, "res", 1, 103).text, /sin estimación → 7 g/);
  const personal = { ...trial, repeat: true };
  const change = suggestionDose(selection, herbal, catalog, personal, "res", 1, 103);
  assert.equal(change.caution, true);
  assert.match(change.text, /prueba anterior/);
  assert.doesNotMatch(change.text, /\d/);
  assert.equal(kitchenDose(herbal, catalog, clearTrialMeasurements(personal), "res", 1, 103).grams, null);
  assert.equal(suggestionDose(selection, herbal, catalog, { ...personal, salted: true }, "mariscos", 1, 116), undefined);
});

test("changing a formula clears even hidden measurements without changing the food or target", () => {
  const measured = { blend: "5", food: "500", target: "1800", dish: "res", cut: "neto", repeat: true };
  const noSalt = mix({ ajo_granulado: 50, paprika_ahumada: 50 });
  assert.equal(kitchenDose(selection, catalog, measured).grams, 18);
  for (const repeat of [true, false]) {
    const revised = clearTrialMeasurements({ ...measured, repeat });
    assert.deepEqual(revised, { ...measured, repeat, food: "", blend: "" });
    const reopened = { ...revised, repeat: true };
    const result = kitchenDose(noSalt, catalog, reopened);
    assert.equal(result.targetGrams, 1800);
    assert.equal(result.coverage, null);
    assert.equal(result.grams, null);
    assert.equal(recipeSeasoning(noSalt, catalog, reopened, "res", 1, 103).dose, undefined);
    assert.equal(kitchenDose(noSalt, catalog, { ...reopened, food: "500", blend: "2" }).grams, 7.2);
  }
  const treated = { ...measured, dish: "mariscos", shellfish: "camaron", salted: true };
  assert.deepEqual(clearTrialMeasurements(treated), { ...treated, blend: "", food: "" });
});

test("the seafood caution survives switching modes, incomplete or measured repeats and plan changes", () => {
  for (const [id, dish] of [[115, "pescado"], [116, "mariscos"]]) {
    for (const repeat of [false, true]) {
      for (const data of [emptyTrial, { ...emptyTrial, blend: "5" }, trial, { ...trial, food: "0" }]) {
        const treated = { ...data, salted: true, target: "750", repeat };
        const result = kitchenDose(selection, catalog, treated, dish, 1, id);
        assert.equal(result.seafoodCaution, true);
        assert.equal(result.guide.reason, "salted");
        assert.equal(result.grams, null);
        assert.equal(result.required, null);
        assert.equal(result.coverage, null);
        const applied = recipeSeasoning(selection, catalog, treated, dish, 1, id);
        assert.equal(applied.rawGrams, 750);
        for (const plan of [applied, applied.forWeight(1250), applied.forWeight(25000), applied.forWeight(null)]) {
          assert.equal(plan.salted, true);
          assert.equal(plan.dose, undefined);
          assert.deepEqual(plan.warnings, [], "no contradictory precision or extra-batch advice");
        }
      }
    }
    const fresh = recipeSeasoning(selection, catalog, { ...trial, repeat: true, salted: false }, dish, 1, id);
    assert.equal(fresh.salted, false);
    assert.match(fresh.dose, /Según tu prueba: 7\.5 g/);
  }
});

test("on seasoned meat a measured ratio is a comparison, not a recipe dose", () => {
  const treated = { ...trial, repeat: true, salted: true };
  const display = kitchenDose(selection, catalog, treated, "res", 1, 103);
  assert.equal(display.required, 7.5);
  assert.equal(display.coverage, 10000);
  assert.equal(display.grams, null);
  const applied = recipeSeasoning(selection, catalog, treated, "res", 1, 103);
  assert.equal(applied.salted, true);
  assert.equal(applied.dose, undefined);
  assert.deepEqual(applied.warnings, []);
  assert.equal(applied.forWeight(15000).dose, undefined);
});

test("recipe and shopping doses use the measured ratio, not rounded previous amounts", () => {
  const measured = { repeat: true, target: "1350", food: "300", blend: "2.5" };
  const current = recipeSeasoning(selection, catalog, measured, "res", 1, 103);
  assert.match(current.dose, /11\.25 g de mezcla para 1,350 g/);
  assert.match(current.warnings.join(" "), /báscula mide de 1 g en 1 g/);
  assert.deepEqual(current.forWeight(2400).warnings, []);
  assert.match(current.forWeight(2400).dose, /20 g de mezcla/);
  assert.match(current.forWeight(15000).warnings.join(" "), /No alcanza un solo lote/);
  assert.equal(current.forWeight(120000).dose, undefined);
  assert.equal(current.forWeight(null).dose, undefined);
  assert.equal(current.rawGrams, 1350);
  assert.equal(recipeSeasoning(selection, catalog, measured, "res", .01, 103).warnings.length, 0);
});

test("weights without a dose retain salt status and reject mismatched cuts", () => {
  const input = { ...emptyTrial, salted: true, target: "1300" };
  const current = recipeSeasoning(selection, catalog, input, "cerdo", 1, 108);
  assert.equal(current.rawGrams, 1300);
  assert.equal(current.dose, undefined);
  assert.equal(current.forWeight(2600).salted, true);
  assert.equal(current.forWeight(2600).dose, undefined);
  assert.equal(recipeSeasoning(selection, catalog, { ...input, cut: "neto" }, "cerdo", 1, 108), undefined);
  const bone = recipeSeasoning(selection, catalog, { ...input, salted: false }, "cerdo", 1, 108);
  assert.match(bone.forWeight(2600).dose, /16 g de mezcla para 2,600 g con hueso/);
  assert.match(bone.forWeight(10).warnings.join(" "), /No redondees/);
});

test("recipe defaults accept the raw purchase weight, never the cooked serving yield", () => {
  const ediblePerKg = new Map([[106, 410], [108, 630], [111, 480], [112, 580], [114, 590]]);
  for (const cook of QUICK_COOKS) {
    const id = cook.recipeId;
    const food = labPreset(id).food;
    const result = kitchenDose(selection, catalog, { ...emptyTrial, target: "1000" }, food, .01, id);
    assert.equal(result.matchesRecipe, true, cook.label);
    assert.equal(result.dish, food);
    assert.equal(result.targetGrams, 1000);
    assert.equal(result.boneIn, !!cook.boneIn);
    assert.equal(result.edibleGrams, ediblePerKg.get(id) ?? 1000);
    assert.equal(result.grams, id === 116 ? 5 : result.edibleGrams / 100);
    if (cook.boneIn) {
      assert.equal(result.cut, cook.id);
      assert.match(result.cutLabel, /con hueso/);
      assert.notEqual(result.reference.percent, cook.yield.percent);
    }
  }
});

test("gross weights respect the ingredient ceiling, scale and raw basis up to the last centigram", () => {
  const herbs = mix({ sal_kosher: 51, romero: 35, cascara_limon: 14 });
  for (const target of ["0,01", "99", "153,99", "1000", "1567.89", "100000"]) {
    for (const step of [1, .1, .01]) {
      const result = kitchenDose(herbs, catalog, { ...emptyTrial, target }, "cerdo", step, 108);
      const ceiling = result.targetGrams * .63 * .0025 / .35;
      if (ceiling < step) {
        assert.equal(result.grams, null);
        assert.equal(result.guide.reason, "scale");
      }
      else {
        assert.ok(result.grams <= ceiling + 1e-10 && result.grams > ceiling - step - 1e-10);
        assert.equal(result.guide.limit.name, "romero");
      }
    }
  }
  for (const target of ["", "0", "-1", "12g", "100000.01"]) {
    const result = kitchenDose(selection, catalog, { ...emptyTrial, target }, "res", 1, 106);
    assert.equal(result.grams, null);
    assert.equal(result.edibleGrams, null);
  }
});

test("explicit cuts override defaults; no generic factor or handoff for a different cut", () => {
  const dose = cut => kitchenDose(selection, catalog, { ...trial, cut }, "pollo", .01, 111);
  assert.equal(dose("neto").grams, 7.5);
  assert.equal(dose("neto").matchesRecipe, false);
  assert.equal(dose("pavo-entero").grams, 4.42);
  assert.equal(dose("pavo-entero").matchesRecipe, false);
  for (const cut of ["otro", "costilla-res", "desconocido"]) {
    const result = dose(cut);
    assert.equal(result.guide.reason, "cut");
    assert.equal(result.grams, null);
    assert.equal(result.edibleGrams, null);
    assert.equal(result.matchesRecipe, false);
  }
  assert.equal(kitchenDose(selection, catalog, { ...trial, cut: "otro" }, "cordero").grams, null);
  assert.equal(kitchenDose(selection, catalog, { ...trial, salted: true }, "pollo", 1, 111).grams, null);
  assert.equal(kitchenDose(selection, catalog, { ...trial, cut: "pollo-entero" }, "pollo", .1).grams, 3.6);
});

test("only the shrimp recipe preselects peeled shrimp, and a change never follows it back", () => {
  const dose = changes => kitchenDose(selection, catalog, { ...trial, ...changes }, "mariscos", .1, 116);
  assert.equal(kitchenDose(selection, catalog, trial, "mariscos").grams, null);
  assert.equal(dose({}).shellfish, "camaron");
  assert.equal(dose({}).grams, 3.7);
  assert.equal(dose({ salted: true }).grams, null);
  for (const shellfish of ["", "otro"]) {
    assert.equal(dose({ shellfish }).grams, null);
    assert.equal(dose({ shellfish }).matchesRecipe, false);
    assert.equal(dose({ shellfish, repeat: true }).matchesRecipe, false);
  }
  assert.equal(dose({ dish: "pescado" }).grams, 7.5);
  assert.equal(dose({ dish: "pescado" }).matchesRecipe, false);
  assert.equal(dose({ dish: "pescado" }).shellfish, undefined);
});

test("repeating a personal trial uses comparable raw weights with bone exactly once", () => {
  const repeat = { ...trial, repeat: true };
  const rack = kitchenDose(selection, catalog, repeat, "cerdo", 1, 108);
  assert.equal(rack.grams, 7.5);
  assert.equal(rack.edibleGrams, null);
  assert.equal(rack.boneIn, true);
  assert.equal(rack.matchesRecipe, true);
  assert.equal(kitchenDose(selection, catalog, { ...repeat, cut: "otro" }, "cerdo").grams, 7.5);
  assert.equal(kitchenDose(selection, catalog, { ...repeat, blend: "" }, "cerdo", 1, 108).grams, null);
  assert.equal(kitchenDose(selection, catalog, { ...repeat, target: ".01" }, "cerdo", 1, 108).grams, null);
});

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
