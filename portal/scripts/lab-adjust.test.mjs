import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { excludedIngredient } from "../static/lab-adjust.ts";
import { designMix, initialGoals, goalRange, withinBlendLimits } from "../static/lab-design.ts";
import { recoverExclusion } from "../static/lab-exclusion.ts";
import { foods } from "../static/lab-bases.ts";
import { labGramTotal, readLabIntent, sensoryAxes, validAmounts, validStoredAmounts } from "../static/lab-formula.ts";
import { fitsScale, labSteps } from "../static/lab-scale.ts";
import { compareLabMixes, sensoryProfile } from "../static/lab-sensory.ts";

const dir = new URL("../data/ingredientes/", import.meta.url);
const catalog = readdirSync(dir).filter(name => name.endsWith(".json"))
  .map(name => JSON.parse(readFileSync(new URL(name, dir))));
const byId = new Map(catalog.map(row => [row.id, row]));
const ids = new Set(byId.keys());
const selection = amounts => ({ ids: Object.keys(amounts), amounts });
const chicken = selection({ sal_kosher: 40, ajo_granulado: 30, paprika_ahumada: 30 });
const beef = selection({ sal_kosher: 40, pimienta_negra: 15, paprika_ahumada: 30, cascara_limon: 15 });
const score = (mix, axis) => sensoryProfile(mix.ids.map(id => byId.get(id)), mix.amounts)
  .find(row => row.axis === axis).score;

test("a heat veto can rescue a salt-only remainder without claiming smoke or introducing forbidden ingredients", () => {
  const base = selection({ sal_kosher: 51, pimienta_negra: 6, paprika_ahumada: 19, ajo_granulado: 24 });
  const original = structuredClone(base);
  const goals = Object.freeze({ picante: 0, ahumado: 3 });
  for (const step of labSteps) for (const banned of [[], ["paprika_dulce"]]) {
    const options = { noHeat: true, recipeId: 106, food: "res", step, banned, priorities: ["ahumado"] };
    const batch = recoverExclusion(catalog, base, goals, options);
    assert.ok(batch && batch.ids.length >= 3 && batch.ids.includes("sal_kosher"));
    assert.ok(withinBlendLimits(catalog, batch, goals, options));
    assert.ok(fitsScale(batch, step));
    assert.equal(score(batch, "picante"), 0);
    assert.ok(batch.ids.every(id => !excludedIngredient(byId.get(id), options)));
    const response = designMix(catalog, batch, goals, { ...options, keepWeights: true });
    assert.equal(response.reached, false);
    assert.match(response.note, /ahumar durante la cocción/);
    assert.equal(recoverExclusion(catalog, base, goals, { ...options, onlySelected: true }), null);
    assert.equal(recoverExclusion(catalog, base, goals, { ...options, banned: [...ids] }), null);
  }
  assert.deepEqual(base, original);
});

test("redistribute after a veto before introducing supports, and skip healthy batches", () => {
  const goals = { dulce: 5, picante: 0 };
  const options = { noHeat: true, recipeId: 108, food: "cerdo", step: 1, priorities: ["dulce"], onlySelected: true };
  const base = selection({ sal_kosher: 38, azucar_morena: 40, paprika_ahumada: 11, ajo_granulado: 3, paprika_dulce: 8 });
  const batch = recoverExclusion(catalog, base, goals, options);
  assert.deepEqual(batch.ids, ["sal_kosher", "azucar_morena", "paprika_dulce"]);
  assert.ok(withinBlendLimits(catalog, batch, goals, options));
  assert.equal(score(batch, "picante"), 0);
  assert.equal(score(batch, "dulce"), 5);
  assert.equal(recoverExclusion(catalog, batch, goals, options), undefined);
  const unsalted = { noSalt: true, recipeId: 107, food: "res", step: 1, priorities: ["picante"] };
  const pepper = selection({ sal_kosher: 10, pimienta_negra: 40, ajo_granulado: 30, paprika_dulce: 20 });
  const newBatch = recoverExclusion(catalog, pepper, { picante: 4, salado: 0 }, unsalted);
  assert.ok(withinBlendLimits(catalog, newBatch, { picante: 4, salado: 0 }, unsalted));
  assert.equal(score(newBatch, "salado"), 0);
  assert.ok(pepper.ids.slice(1).every(id => newBatch.ids.includes(id)));
});

function checkDesign(base, goals, options, food) {
  const result = designMix(catalog, base, goals, options, food);
  assert.deepEqual(result.mix.ids, base.ids);
  if (options.onlySelected) assert.deepEqual(result.suggestions, []);
  for (const batch of [result.mix, ...result.suggestions.map(s => s.next)]) {
    assert.ok(validAmounts(batch.ids, batch.amounts, "g"));
    assert.equal(labGramTotal(Object.values(batch.amounts)), 100);
    assert.ok(fitsScale(batch, options.step));
    assert.ok(batch.ids.every(id => !excludedIngredient(byId.get(id), options)));
    assert.equal(compareLabMixes(catalog, base.amounts, batch.amounts).total.delta, 0);
  }
  for (const suggestion of result.suggestions) {
    assert.deepEqual(suggestion.next.ids, [...base.ids, suggestion.id]);
    assert.ok(!base.ids.includes(suggestion.id));
  }
  return result;
}

test("ten independent targets can request 5; only an attainable response may read 5", () => {
  const outcomes = new Set();
  for (const food of foods) for (const step of labSteps) for (const banned of [[], ["levadura_nutricional"]]) {
    const base = selection(food.amounts);
    const start = initialGoals(catalog, base);
    for (const axis of sensoryAxes) {
      const goals = Object.freeze({ ...start, [axis]: 5 });
      const options = { step, banned, food: food.value, priorities: [axis] };
      const { mix } = checkDesign(base, goals, options, food.value);
      assert.equal(goals[axis], 5);
      const range = goalRange(catalog, mix, axis, goals, options);
      const measured = score(mix, axis);
      assert.ok(range && measured <= range.max && measured >= range.min, food.value + ":" + axis);
      outcomes.add(measured === 5);
    }
  }
  assert.equal(outcomes.size, 2);
});

test("replaying a slider gesture from the same batch is reversible and independent of catalog order", () => {
  const before = structuredClone(chicken);
  const start = initialGoals(catalog, chicken);
  const changed = { ...start, ahumado: 1.4 };
  const options = { onlySelected: true, step: 1 };
  const down = checkDesign(chicken, changed, options);
  assert.equal(score(chicken, "ahumado"), 5);
  assert.ok(score(down.mix, "ahumado") < score(chicken, "ahumado"));
  checkDesign(chicken, { ...start, ahumado: 5 }, options);
  assert.deepEqual(checkDesign(chicken, changed, options), down);
  assert.deepEqual(designMix([...catalog].reverse(), chicken, changed, options), down);
  assert.deepEqual(checkDesign(chicken, start, options).mix, before);
  assert.deepEqual(chicken, before);
});

test("moving each slider forward never moves its measured axis backward, even when unattainable", () => {
  for (const base of [chicken, beef]) for (const step of labSteps) {
    const initial = initialGoals(catalog, base);
    for (const axis of sensoryAxes) {
      let previous = -1;
      for (let tick = 0; tick <= 50; tick++) {
        const { mix } = designMix(catalog, base, { ...initial, [axis]: tick / 10 }, { step, onlySelected: true });
        const value = score(mix, axis);
        assert.ok(value >= previous, axis + " at " + tick + " with step " + step);
        previous = value;
      }
    }
  }
});

test("salt and heat restrictions include non-obvious sources and combine with vetoes and scales", () => {
  assert.equal(excludedIngredient(byId.get("semilla_apio"), { noSalt: true }), true);
  assert.equal(excludedIngredient(byId.get("sal_kosher"), { noSalt: true }), true);
  assert.equal(excludedIngredient(byId.get("ajo_granulado"), { noHeat: true }), true);
  assert.equal(excludedIngredient(byId.get("paprika_dulce"), { noHeat: true }), false);
  const base = selection({ azucar_morena: 35, perejil_seco: 30, cascara_limon: 20, shiitake_seco: 15 });
  const banned = ["levadura_nutricional", "paprika_dulce", "tomillo", "cacao_puro"];
  for (const onlySelected of [true, false]) for (const step of labSteps) {
    for (const axis of sensoryAxes) for (const target of [0, 1.2, 5]) {
      const goals = { ...initialGoals(catalog, base), [axis]: target };
      const { mix, note } = checkDesign(base, goals, { step, banned, noHeat: true, noSalt: true, onlySelected });
      for (const key of ["salado", "picante"]) {
        assert.equal(score(mix, key), 0);
        if (goals[key] > 0) assert.match(note, /restricción/);
      }
    }
  }
});

test("individual exclusions remove a previously accepted accent, allowing only optional alternatives", () => {
  const yeast = "levadura_nutricional";
  const mushroom = "shiitake_seco";
  const banned = Object.freeze([yeast]);
  const goals = { ...initialGoals(catalog, chicken), umami: 5 };
  for (const step of labSteps) {
    const alt = checkDesign(chicken, goals, { step, banned }, "pollo");
    const accepted = alt.suggestions.find(s => s.id === mushroom).next;
    const options = { step, banned: [yeast, mushroom] };
    const result = designMix(catalog, accepted, goals, options);
    assert.deepEqual(result.mix.ids, chicken.ids);
    assert.ok(result.suggestions.every(s => !options.banned.includes(s.id)));
    assert.ok(accepted.ids.includes(mushroom));
  }
  assert.deepEqual(designMix(catalog, chicken, goals, { banned: [] }), designMix(catalog, chicken, goals));
});

test("fractional adjustments and a full twelve-component batch never accumulate mass or add a thirteenth", () => {
  let base = selection({ sal_kosher: 40.11, pimienta_negra: 15.31, paprika_ahumada: 29.78, cascara_limon: 14.8 });
  for (let i = 0; i < 18; i++) {
    const goals = { ...initialGoals(catalog, base), [sensoryAxes[i % sensoryAxes.length]]: (17 * i % 49) / 10 };
    base = checkDesign(base, goals, { step: .01 }).mix;
  }
  const items = catalog.filter(item => item.perfil_sensorial.citrico === 0).slice(0, 12);
  const full = selection(Object.fromEntries(items.map((item, i) => [item.id, i === 0 ? 12 : 8])));
  const result = checkDesign(full, { citrico: 5 }, { step: 1 });
  assert.deepEqual(result.suggestions, []);
  assert.equal(score(result.mix, "citrico"), 0);
});

test("historical levels, before weights and standalone vetoes survive without becoming new targets", () => {
  const banned = ["levadura_nutricional"];
  assert.deepEqual(readLabIntent({ banned: [...banned, ...banned, "unknown"] }, ids), { banned });
  assert.deepEqual(readLabIntent({ step: .01, banned }, ids), { step: .01, banned });
  assert.equal(readLabIntent({ step: .001 }, ids), undefined);
  const point = { score: 1.99, level: 5 };
  const before = { sal_kosher: 60, paprika_dulce: 90 };
  const legacy = readLabIntent({ axis: "umami", banned, before, changedAxis: "ahumado", levels: {
    umami: point, unsafe: point, dulce: { score: 0, level: 5 }, salado: { score: 1, level: 90 },
  } }, ids);
  assert.deepEqual(legacy, { axis: "umami", banned, before, changedAxis: "ahumado", levels: { umami: point } });
  assert.ok(validStoredAmounts(Object.keys(before), before, "g"));
  assert.equal(validAmounts(Object.keys(before), before, "g"), false);
});

test("storage only admits complete, finite independent targets and recognized preferences", () => {
  const targets = { ...initialGoals(catalog, beef), ahumado: 5, terroso: 0 };
  const intent = { targets, step: .1, food: "res", noHeat: true, noSalt: true, onlySelected: true };
  assert.deepEqual(readLabIntent({ ...intent, targets: { ...targets, other: 1 } }, ids), intent);
  for (const invalid of [-.01, 5.01, NaN, Infinity, "1", undefined]) {
    assert.equal(readLabIntent({ targets: { ...targets, dulce: invalid } }, ids), undefined);
  }
  for (const banned of ["sal_kosher", [123], null]) {
    assert.equal(readLabIntent({ banned, axis: "otro", food: "otro", noHeat: "false" }, ids), undefined);
  }
  for (const value of [NaN, Infinity, .001, 0, -1, 98.99, 99.01, 149]) {
    const { ids: keys, amounts } = selection({ sal_kosher: 1, ajo_granulado: value });
    assert.equal(validAmounts(keys, amounts, "g"), false);
  }
  assert.equal(validAmounts(["sal_kosher", "sal_kosher"], { sal_kosher: 1, ajo_granulado: 99 }, "g"), false);
  assert.equal(fitsScale(selection({ sal_kosher: 50.1, ajo_granulado: 49.9 }), 1), false);
});

test("missing sensory readings never lead to proposed additions or inferred weights", () => {
  for (const key of ["ahumado", "salado", "picante"]) {
    const missing = catalog.map(item => item.id === "ajo_granulado"
      ? { ...item, perfil_sensorial: { ...item.perfil_sensorial, [key]: null } } : item);
    const { mix, suggestions, note } = designMix(missing, chicken, { ahumado: 3 });
    assert.deepEqual(mix, chicken);
    assert.deepEqual(suggestions, []);
    assert.match(note, /Faltan datos/);
  }
});
