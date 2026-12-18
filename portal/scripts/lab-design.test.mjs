import test from "node:test";
import "./lab-presets.test.mjs";
import "./lab-culinary.test.mjs";
import "./lab-alternatives.test.mjs";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { addToMix, designMix, designStarter, goalRange, sliderRange, initialGoals, removeFromMix, simplifyMix } from "../static/lab-design.ts";
import { foods } from "../static/lab-bases.ts";
import { labGramTotal, readLabIntent, sensoryAxes, validAmounts } from "../static/lab-formula.ts";
import { labPreset, labPresets } from "../static/lab-presets.ts";
import { fitsScale, labSteps } from "../static/lab-scale.ts";
import { sensoryProfile } from "../static/lab-sensory.ts";

const dir = new URL("../data/ingredientes/", import.meta.url);
const catalog = readdirSync(dir).filter(f => f.endsWith(".json"))
  .map(f => JSON.parse(readFileSync(new URL(f, dir), "utf8")));
const selection = amounts => ({ ids: Object.keys(amounts), amounts });
const empty = selection({});
test("pinning a second ceiling keeps both actual readings at five when the recipe permits it", () => {
  const base = selection(labPreset(108).amounts);
  const goals = { ...initialGoals(catalog, base), salado: 5 };
  const options = { recipeId: 108, food: "cerdo", step: 1, onlySelected: true, priorities: ["salado"] };
  const first = designMix(catalog, base, goals, options, "cerdo").mix;
  const pair = designMix(catalog, first, { ...goals, dulce: 5 },
    { ...options, priorities: ["salado", "dulce"] }, "cerdo").mix;
  checkProposal(pair);
  assert.deepEqual(pair.ids, base.ids);
  const readings = sensoryProfile(catalog, pair.amounts);
  for (const key of ["salado", "dulce"]) assert.equal(readings.find(r => r.axis === key).value, 5);
});

function checkBatch(mix, step = 1) {
  assert.ok(fitsScale(mix, step));
  assert.equal(labGramTotal(Object.values(mix.amounts)), 100);
  assert.ok(mix.ids.every(id => mix.amounts[id] > 0));
  if (mix.ids.length >= 2) assert.ok(validAmounts(mix.ids, mix.amounts, "g"));
}

function checkProposal(mix, step, heatLimit = 25) {
  checkBatch(mix, step);
  if (mix.ids.length < 2) return;
  const items = catalog.filter(item => mix.ids.includes(item.id));
  const sum = test => labGramTotal(items.filter(test).map(item => mix.amounts[item.id]));
  assert.ok(sum(item => item.familia === "Sal") <= 80);
  assert.ok(sum(item => item.perfil_sensorial.picante >= 3) <= heatLimit);
  assert.ok(sum(item => item.perfil_sensorial.picante >= 3 && item.id !== "pimienta_negra") <= 25);
  assert.ok((mix.amounts.chile_arbol ?? 0) <= 8);
  assert.ok((mix.amounts.paprika_ahumada ?? 0) <= 35);
  const herbs = ["romero", "tomillo", "salvia_seca", "oregano_mexicano", "laurel"];
  assert.ok(herbs.every(id => (mix.amounts[id] ?? 0) <= 15));
  assert.ok(sum(item => herbs.includes(item.id)) <= 25);
  assert.ok(sum(item => item.familia === "Citrico") <= 45);
}

const score = (mix, axis) => sensoryProfile(catalog.filter(item => mix.ids.includes(item.id)), mix.amounts)
  .find(row => row.axis === axis).score;

test("ten explicit goals on direct heat: the suggested addition advances the brief without hiding residuals", () => {
  const high = ["salado", "dulce", "picante", "ahumado"];
  const goals = Object.freeze(Object.fromEntries(sensoryAxes.map(k => [k, high.includes(k) ? 5 : 0])));
  const options = { food: "res", heat: "directo", step: 1, priorities: sensoryAxes, keepWeights: true };
  const screenshot = selection({ sal_kosher: 38, pimienta_negra: 3, paprika_ahumada: 35, chile_guajillo: 24 });
  assert.deepEqual(high.map(k => score(screenshot, k)), [4.13, 2.34, 3.48, 5]);
  assert.deepEqual(designMix(catalog, screenshot, goals, options).mix, screenshot);
  const start = designStarter(catalog, goals, options, "res");
  const { suggestions: [first] } = designMix(catalog, start, goals, options);
  assert.equal(first.id, "chile_arbol");
  const after = first.next;
  checkProposal(after, 1, 50);
  assert.ok(!after.ids.includes("azucar_morena"));
  assert.ok(score(after, "picante") >= 4.9);
  assert.equal(score(after, "ahumado"), 5);
  assert.ok(score(after, "terroso") > 0);
  assert.ok(sliderRange(catalog, after, "dulce", goals, options).max < 5);
  for (const k of sensoryAxes) {
    assert.ok(Math.abs(goals[k] - score(after, k)) <= Math.abs(goals[k] - score(start, k)), k);
  }
  const result = designMix(catalog, after, goals, options);
  assert.equal(result.reached, false);
  assert.match(result.note, /ahumar durante la cocción/);
});

test("P087: saturated umami never keeps unnecessary salt; avoiding is not a veto", () => {
  const base = selection(labPreset(105).amounts);
  const goals = Object.freeze({ salado: 0, umami: 4 });
  for (const step of labSteps) {
    const options = { recipeId: 105, priorities: Object.keys(goals), step };
    const { mix, note, reached } = designMix(catalog, base, goals, options);
    checkProposal(mix, step);
    assert.equal(mix.amounts.sal_kosher, 20);
    assert.equal(score(mix, "salado"), goalRange(catalog, mix, "salado", goals, options).min);
    assert.equal(score(mix, "umami"), 5);
    assert.equal(reached, false);
    assert.match(note, /Sin sal/);
    const veto = designMix(catalog, base, goals, { ...options, noSalt: true });
    assert.equal(score(veto.mix, "salado"), 0);
    assert.ok(!veto.mix.ids.includes("sal_kosher"));
  }
});

test("masked bitterness limits agree with all feasible whole-gram allocations", () => {
  const mix = selection({ sal_kosher: 45, azucar_morena: 30, cafe_molido: 25 });
  const goals = { amargo: 3 };
  const actual = goalRange(catalog, mix, "amargo", goals, { priorities: ["amargo"], step: 1 });
  const values = [];
  for (let sugar = 3; sugar <= 35; sugar++) for (let coffee = 3; coffee <= 35; coffee++) {
    const salt = 100 - sugar - coffee;
    if (salt <= 80) values.push(score(selection({
      sal_kosher: salt, azucar_morena: sugar, cafe_molido: coffee,
    }), "amargo"));
  }
  assert.deepEqual(actual, { min: Math.min(...values), max: Math.max(...values) });
});

test("starters fit the food, scale and family budget across all 7 foods and 10 goals", () => {
  for (const { value: food } of foods) for (const axis of sensoryAxes) for (const step of labSteps) {
    for (const constraints of [{}, { noHeat: true }, { noSalt: true }, { noSalt: true, noHeat: true }]) {
      if ((constraints.noHeat && axis === "picante") || (constraints.noSalt && axis === "salado")) continue;
      const options = Object.freeze({ ...constraints, heat: "directo", priorities: [axis], step });
      const goals = Object.freeze({ [axis]: 3 });
      const mix = designStarter(catalog, goals, options, food);
      assert.ok(mix, food + ": " + axis);
      checkProposal(mix, step, axis === "picante" ? 30 : 25);
      const items = catalog.filter(i => mix.ids.includes(i.id));
      assert.ok(new Set(items.map(i => i.familia)).size >= 3);
      assert.ok(items.every(i => i.compatibilidad[food] >= 3));
      assert.ok(items.every(i => i.familia === "Sal" || mix.amounts[i.id] <= 40));
      assert.ok(!mix.ids.includes("azucar_morena"));
      if (options.noSalt) assert.equal(score(mix, "salado"), 0);
      if (options.noHeat) assert.equal(score(mix, "picante"), 0);
      const weight = family => labGramTotal(items.filter(i => i.familia === family).map(i => mix.amounts[i.id]));
      assert.ok(weight("Allium") <= 45 && weight("Hierba") <= 40 && weight("Umami") <= 40);
      assert.ok((mix.amounts.comino ?? 0) <= 10);
      assert.ok(!mix.amounts.cebolla_tostada || !mix.amounts.cebolla_granulada);
    }
  }
});

test("from scratch: mild sweetness on pork does not turn into two onions or a needless extra spice", () => {
  for (const heat of ["directo", "indirecto"]) {
    const goals = Object.freeze({ dulce: 2 });
    const options = { heat, priorities: ["dulce"] };
    const mix = designStarter(catalog, goals, options, "cerdo");
    assert.ok(Math.abs(score(mix, "dulce") - 2) <= .05);
    assert.ok((mix.amounts.cebolla_tostada ?? 0) + (mix.amounts.cebolla_granulada ?? 0) <= 35);
    assert.equal(designMix(catalog, mix, goals, { ...options, keepWeights: true }, "cerdo").suggestions.length, 0);
    assert.equal(designStarter(catalog, goals, { ...options, onlySelected: true }, "cerdo"), undefined);
    assert.equal(designStarter(catalog, goals, { ...options, banned: catalog.map(i => i.id) }, "cerdo"), undefined);
  }
});

test("starters respect vetoes, including alternative salts, and never change 0 to a free axis", () => {
  const goals = Object.freeze({ ahumado: 5, terroso: 0, salado: 0 });
  const opts = { priorities: Object.keys(goals), banned: ["cebolla_tostada", "ajo_granulado"] };
  const mix = designStarter(catalog, goals, opts, "res");
  assert.ok(mix && score(mix, "salado") === 0 && score(mix, "ahumado") > 0);
  assert.ok(!mix.ids.some(i => opts.banned.includes(i)));
  assert.ok(score(mix, "terroso") > 0);
  assert.match(designMix(catalog, mix, goals, { ...opts, keepWeights: true }, "res").note, /ahumar durante/);
  assert.equal(designStarter(catalog, {}, { priorities: [] }, "res"), undefined);
});

test("equal progress on an axis compares the resulting blends, not isolated spices", () => {
  const { amounts, food, heat } = labPreset(104);
  const options = { recipeId: 104, priorities: ["herbal"], heat };
  const goals = { herbal: 5 };
  const { mix } = designMix(catalog, selection(amounts), goals, { ...options, onlySelected: true }, food);
  const { suggestions: [a, b] } = designMix(catalog, mix, goals, { ...options, keepWeights: true }, food);
  assert.equal(score(a.next, "herbal"), score(b.next, "herbal"));
  for (const { reason } of [a, b]) assert.match(reason, /Mismo resultado en Herbal.*frente a/);
});

test("a preset cannot stack two sources to sidestep a family budget, with or without base protection", () => {
  for (const freeBase of [false, true])
  for (const [recipeId, axis] of [[105, "umami"], [109, "herbal"], [113, "herbal"], [114, "terroso"], [115, "herbal"],
    [104, "herbal"], [113, "umami"]]) {
    const { amounts, heat, food } = labPreset(recipeId);
    const options = { recipeId, heat, priorities: [axis], freeBase };
    const goals = { [axis]: 5 };
    const { mix } = designMix(catalog, selection(amounts), goals, { ...options, onlySelected: true }, food);
    const { suggestions } = designMix(catalog, mix, goals, { ...options, keepWeights: true }, food);
    if (recipeId === 105 || (axis === "herbal" && recipeId !== 104)) {
      // The existing mushroom or herb now suffices. Do not add another.
      assert.equal(score(mix, axis), 5);
      assert.deepEqual(suggestions, []);
      continue;
    }
    assert.ok(suggestions.length);
    for (const { next } of suggestions) {
      for (const family of ["Umami", "Hierba", "Allium"]) {
        const used = catalog.filter(i => i.familia === family).map(i => next.amounts[i.id] ?? 0);
        assert.ok(labGramTotal(used) <= (family === "Allium" ? 45 : 40));
      }
      assert.ok((next.amounts.comino ?? 0) <= 10);
    }
  }
});

test("a new spice must change the recipe by more than a trace, regardless of scale precision", () => {
  for (const freeBase of [false, true])
  for (const step of labSteps) {
    for (const [recipeId, axis, target] of [[105, "ahumado", .8], [104, "herbal", .5], [113, "umami", 5]]) {
      const { amounts, heat, food } = labPreset(recipeId);
      const options = { recipeId, heat, step, priorities: [axis], freeBase };
      const goals = { [axis]: target };
      const { mix } = designMix(catalog, selection(amounts), goals, { ...options, onlySelected: true }, food);
      const result = designMix(catalog, mix, goals, { ...options, keepWeights: true }, food);
      assert.deepEqual(result.mix, mix);
      if (target < 5) {
        assert.deepEqual(result.suggestions, []);
        assert.ok(result.minorOnly);
      } else {
        assert.ok(result.suggestions.length);
        for (const { id, next } of result.suggestions) {
          checkBatch(next, step);
          assert.ok(next.amounts[id] >= 3);
          assert.ok(score(next, axis) - score(mix, axis) >= .1 - 1e-8);
        }
      }
    }
  }
  // A manual accent stays at its own limit. No forced rounding to 3 g.
  const base = selection({ sal_kosher: 50, ajo_granulado: 25, cebolla_granulada: 25 });
  const accent = addToMix(catalog, base, "clavo_olor");
  assert.equal(accent.amounts.clavo_olor, 1);
  checkBatch(accent);
});

test("a free bar previews its own maximum, including salt and pepper allowances, without changing the lot", () => {
  for (const [key, recipeId] of [["salado", 108], ["picante", 107]]) {
    const mix = selection(labPreset(recipeId).amounts);
    const goals = Object.freeze(initialGoals(catalog, mix));
    const options = { recipeId, priorities: Object.freeze(["ahumado"]) };
    const current = goalRange(catalog, mix, key, goals, options);
    const attainable = sliderRange(catalog, mix, key, goals, options);
    const high = goalRange(catalog, mix, key, { ...goals, [key]: 5 },
      { ...options, priorities: [...options.priorities, key] });
    assert.equal(attainable.max, high.max);
    assert.ok(attainable.max > current.max);
    assert.equal(attainable.max, 5);
    checkBatch(mix);
  }
  const mix = selection(labPreset(107).amounts);
  const goals = Object.freeze(initialGoals(catalog, mix));
  assert.equal(sliderRange(catalog, mix, "picante", goals, { noHeat: true }), undefined);
  assert.equal(sliderRange(catalog, mix, "salado", goals, { noSalt: true }), undefined);
  assert.equal(sliderRange(catalog, empty, "salado", goals, {}), undefined);
  checkBatch(mix);
});

test("all 14 recipes: each slider respects the same guardrails, range and scale as its proposals", () => {
  assert.equal(labPresets.length, 14);
  for (const { recipeId, heat, food, amounts } of labPresets) {
    const base = selection(amounts);
    const original = initialGoals(catalog, base);
    for (const step of labSteps) for (const axis of sensoryAxes) for (const level of [0, 1, 2.5, 5]) {
      const goals = Object.freeze({ ...original, [axis]: level });
      const options = { recipeId, heat, step, priorities: Object.freeze([axis]) };
      const { mix } = designMix(catalog, base, goals, { ...options, onlySelected: true }, food);
      const heatLimit = axis === "picante" && level === 5 ? 50 : 25;
      assert.deepEqual(mix.ids, base.ids);
      checkProposal(mix, step, heatLimit);
      const actual = score(mix, axis);
      const range = goalRange(catalog, mix, axis, goals, options);
      assert.ok(range && actual >= range.min && actual <= range.max, recipeId + ": " + axis);
      const slider = sliderRange(catalog, mix, axis, goals, options);
      assert.ok(slider && actual >= slider.min && actual <= slider.max, recipeId + ": slider " + axis);
      // The UI previews additions in a separate pass, with the tray frozen.
      const preview = designMix(catalog, mix, goals, { ...options, keepWeights: true }, food);
      assert.deepEqual(preview.mix, mix);
      for (const { id, next } of preview.suggestions) {
        assert.deepEqual(next.ids, [...base.ids, id]);
        checkProposal(next, step, heatLimit);
        assert.ok(Math.abs(score(next, axis) - level) < Math.abs(actual - level), recipeId + ": " + axis + " / " + id);
      }
    }
  }
});

test("a zero alongside citrus or smoke does not turn herbs or smoked paprika into bulk ingredients", () => {
  for (const step of labSteps) for (const [recipeId, axis, low] of [[111, "citrico", "salado"], [108, "ahumado", "dulce"]]) {
    const { amounts, food, heat } = labPreset(recipeId);
    const base = selection(amounts);
    const goals = Object.freeze({ ...initialGoals(catalog, base), [axis]: 5, [low]: 0 });
    const options = { recipeId, step, heat, priorities: [axis, low] };
    const { mix, suggestions } = designMix(catalog, base, goals, options, food);
    assert.ok(score(mix, axis) > score(base, axis));
    assert.ok(score(mix, low) < score(base, low));
    assert.equal(score(mix, axis), 5);
    assert.ok(!suggestions.some(s => s.kind === "target"));
    for (const next of [mix, ...suggestions.map(s => s.next)]) {
      checkProposal(next, step);
      assert.ok(score(next, low) <= score(mix, low));
    }
    const banned = suggestions.map(s => s.id);
    const vetoed = designMix(catalog, mix, goals, { ...options, banned, keepWeights: true }, food);
    assert.deepEqual(vetoed.mix, mix);
    assert.ok(vetoed.suggestions.every(s => !banned.includes(s.id)));
  }
});

test("a second extreme goal cannot make onion or black garlic the bulk of a recipe", () => {
  for (const [recipeId, low] of [[114, "salado"], [115, "amargo"]]) {
    const { amounts, food, heat } = labPreset(recipeId);
    const goals = { umami: 5, [low]: 0 };
    const options = { recipeId, heat, priorities: ["umami", low] };
    const { mix, suggestions } = designMix(catalog, selection(amounts), goals, options, food);
    for (const next of [mix, ...suggestions.map(s => s.next)]) {
      checkProposal(next, 1);
      assert.ok(next.ids.every(id => id === "sal_kosher" || next.amounts[id] <= 40));
    }
  }
});

test("all recipes: base protection survives suggestions without overriding explicit salt, vetoes or saved intent", () => {
  for (const { recipeId, amounts, heat, food } of labPresets) {
    for (const axis of sensoryAxes.filter(k => k !== "salado")) {
      const opts = { recipeId, heat, priorities: [axis] };
      const goals = { [axis]: 4 };
      const { mix } = designMix(catalog, selection(amounts), goals, { ...opts, onlySelected: true }, food);
      const preview = designMix(catalog, mix, goals, { ...opts, keepWeights: true }, food);
      for (const lot of [mix, ...preview.suggestions.map(s => s.next)]) {
        checkBatch(lot);
        assert.ok(lot.amounts.sal_kosher >= Math.ceil(amounts.sal_kosher * .7), recipeId + ": " + axis);
        assert.ok(lot.amounts.sal_kosher <= Math.floor(amounts.sal_kosher * 1.2));
      }
    }
    const saltFree = designMix(catalog, selection(amounts), { umami: 2 },
      { recipeId, heat, priorities: ["umami"], noSalt: true }, food);
    assert.ok(!saltFree.mix.ids.includes("sal_kosher"));
  }
  const ids = new Set(catalog.map(i => i.id));
  assert.equal(readLabIntent({ recipeId: 107, freeBase: true }, ids).freeBase, true);
  assert.equal(readLabIntent({ recipeId: 107, freeBase: "true" }, ids).freeBase, undefined);
  assert.equal(readLabIntent({ food: "res", freeBase: true }, ids).freeBase, undefined);
});

test("Salt-free shellfish: acid and umami can coexist without a heavy citrus peel base", () => {
  const goals = { umami: 3, acido: 2 };
  const mix = designStarter(catalog, goals, { priorities: Object.keys(goals), noSalt: true, heat: "directo" }, "mariscos");
  checkBatch(mix);
  assert.equal(score(mix, "salado"), 0);
  for (const k in goals) assert.ok(Math.abs(score(mix, k) - goals[k]) <= .100001);
  assert.ok(mix.ids.every(id => !id.startsWith("cascara_") || mix.amounts[id] < 25));
});

test("smoke without heat keeps a mild dry base, not 35 g of onion or peel", () => {
  for (const { value: food } of foods) for (const step of labSteps) for (const noSalt of [true, false]) {
    const opts = { noHeat: true, noSalt, food, step, priorities: ["ahumado"] };
    const goals = { ahumado: 3 };
    const mix = designStarter(catalog, goals, opts, food);
    checkBatch(mix, step);
    assert.equal(score(mix, "picante"), 0);
    assert.ok((mix.amounts.cebolla_tostada || 0) <= 20);
    assert.ok((mix.amounts.cascara_limon || 0) <= 15);
    assert.deepEqual(designStarter(catalog, { ahumado: 5 }, opts, food), mix);
    assert.match(designMix(catalog, mix, goals, opts, food).note, /ahumar durante la cocción/);
  }
});

test("two-step shrimp tuning improves smoke without spending the herbal goal; zero residual is not a hit", () => {
  const { amounts, heat, food, recipeId } = labPreset(116);
  const goals = { herbal: 2, ahumado: 2 };
  const opts = { recipeId, heat, priorities: Object.keys(goals) };
  const { mix } = designMix(catalog, selection(amounts), goals, { ...opts, onlySelected: true }, food);
  const first = designMix(catalog, mix, goals, { ...opts, keepWeights: true }, food).suggestions[0].next;
  const second = designMix(catalog, first, goals, { ...opts, keepWeights: true }, food);
  assert.equal(second.reached, false);
  assert.ok(second.suggestions.length);
  for (const { next } of second.suggestions) {
    checkBatch(next);
    for (const key of opts.priorities) assert.ok(Math.abs(score(next, key) - 2) <= .100001);
    const priorError = key => Math.abs(score(first, key) - goals[key]);
    assert.ok(opts.priorities.some(k => priorError(k) > .1 && Math.abs(score(next, k) - goals[k]) < priorError(k)));
  }
  const close = selection({ sal_kosher: 49, cebolla_tostada: 3, ajo_granulado: 25, paprika_dulce: 23 });
  assert.equal(designMix(catalog, close, { ahumado: 0 }, { keepWeights: true, priorities: ["ahumado"] }).reached, false);
  assert.equal(designMix(catalog, close, { ahumado: .1 }, { keepWeights: true, priorities: ["ahumado"] }).reached, true);
});

test("mild heat plus smoke does not force a strong chile; competing goals get a smaller option", () => {
  for (const [recipeId, goals] of [[113, { ahumado: 2, picante: 1 }], [111, { herbal: 2, umami: 4, citrico: 2 }]]) {
    const { amounts, heat, food } = labPreset(recipeId);
    const opts = { recipeId, heat, priorities: Object.keys(goals) };
    const { mix } = designMix(catalog, selection(amounts), goals, { ...opts, onlySelected: true }, food);
    const { suggestions } = designMix(catalog, mix, goals, { ...opts, keepWeights: true }, food);
    assert.ok(suggestions.length);
    if (recipeId === 113) assert.equal(suggestions[0].id, "paprika_ahumada");
    for (const { next } of suggestions) {
      checkBatch(next);
      assert.ok((next.amounts.chipotle_seco ?? 0) + (next.amounts.chile_morita ?? 0) <= 10);
      for (const key of opts.priorities) {
        assert.ok(Math.abs(score(next, key) - goals[key]) < Math.abs(score(mix, key) - goals[key]) + .1);
      }
    }
  }
});

test("all recipe sliders and scales: every tick is monotone, bounded and preserves 100 g", () => {
  for (const { recipeId, heat, amounts, food } of labPresets) for (const axis of sensoryAxes) for (const step of labSteps) {
    const options = { recipeId, heat, priorities: [axis], onlySelected: true, step };
    let previous = -1;
    for (let tick = 0; tick <= 50; tick++) {
      const goals = { [axis]: tick / 10 };
      const { mix } = designMix(catalog, selection(amounts), goals, options, food);
      const value = score(mix, axis);
      const range = goalRange(catalog, mix, axis, goals, options);
      const at = recipeId + ": " + axis + " at " + tick / 10 + ", scale " + step;
      checkBatch(mix, step);
      assert.ok(value >= previous, at);
      assert.ok(range && value >= range.min && value <= range.max, at);
      // Min and max describe a span, not a continuous set of weights. A
      // whole gram of oregano can skip a tenth on the display.
      if (goals[axis] >= range.min && goals[axis] <= range.max) {
        assert.ok(Math.abs(value - goals[axis]) <= (step === 1 ? .16 : .1) + 1e-8, at);
      }
      previous = value;
    }
  }
});

test("seafood from scratch and recipe variations share pepper and chile limits", () => {
  for (const food of ["pescado", "mariscos"]) for (const step of labSteps) {
    const goals = { picante: 5 };
    const options = { priorities: ["picante"], heat: "directo", step, food };
    const starter = designStarter(catalog, goals, options, food);
    const recipeId = food === "pescado" ? 115 : 116;
    for (const [base, opts] of [[starter, options], [selection(labPreset(recipeId).amounts), { ...options, recipeId }]]) {
      const { mix, suggestions } = designMix(catalog, base, goals, opts, food);
      for (const lot of [base, mix, ...suggestions.map(s => s.next)]) {
        checkProposal(lot, step);
        assert.ok((lot.amounts.pimienta_negra ?? 0) <= 15);
        for (const item of catalog.filter(i => i.familia === "Chile")) {
          assert.ok((lot.amounts[item.id] ?? 0) <= (item.perfil_sensorial.picante >= 3 ? 10 : 20));
        }
      }
    }
  }
});

test("releasing the base gives the original citrus range; explicit salt always takes precedence", () => {
  for (const [recipeId, axis, level] of [[104, "salado", .8], [116, "citrico", 3]]) {
    const { amounts, food, heat } = labPreset(recipeId);
    const base = selection(amounts);
    const goals = { ...initialGoals(catalog, base), [axis]: level };
    const { mix } = designMix(catalog, base, goals, { recipeId, heat, priorities: [axis], freeBase: axis === "citrico" }, food);
    checkProposal(mix, 1);
    assert.ok(Math.abs(score(mix, axis) - level) <= .1, recipeId + ": " + axis);
  }
});

test("unlocked recipe suggestions keep the previous reach and salt guardrails, including low targets", () => {
  const scenarios = [
    [103, "ahumado", 1.7], [106, "ahumado", 2.5], [107, "picante", 0], [109, "herbal", 2.4],
    [110, "ahumado", 2.1], [111, "citrico", 2.8], [112, "picante", 0], [115, "citrico", 3.2],
  ];
  for (const [recipeId, axis, target] of scenarios) {
    const { amounts, heat, food } = labPreset(recipeId);
    const base = selection(amounts);
    const goals = Object.freeze({ ...initialGoals(catalog, base), [axis]: target });
    const opts = { recipeId, heat, priorities: [axis], freeBase: true };
    let { mix } = designMix(catalog, base, goals, { ...opts, onlySelected: true }, food);
    assert.deepEqual(mix.ids, base.ids);
    const gap = m => Math.abs(score(m, axis) - target);
    if (target === 0) {
      // Chasing absolute zero used to dilute these recipes with 38 g of
      // sugar or 40 g of paprika and leave 1 g traces. Zero is not a veto.
      const preview = designMix(catalog, mix, goals, { ...opts, keepWeights: true }, food);
      assert.equal(axis, "picante");
      assert.deepEqual(preview.suggestions, []);
      assert.match(preview.note, /Sin picante.*Restricciones/);
      assert.ok(score(mix, axis) > 0 && gap(mix) < gap(base));
      assert.ok(mix.ids.every(id => mix.amounts[id] >= 3));
      assert.equal(score(mix, axis), sliderRange(catalog, mix, axis, goals, opts).min);
      checkProposal(mix, 1);
      continue;
    }
    const maxAdditions = recipeId === 106 || recipeId === 110 ? 2 : 1;
    for (let i = 0; i < maxAdditions && gap(mix) > .10001; i++) {
      const preview = designMix(catalog, mix, goals, { ...opts, keepWeights: true }, food);
      assert.deepEqual(preview.mix, mix);
      assert.ok(preview.suggestions.length, "no proposal for " + recipeId);
      for (const { next, id } of preview.suggestions) {
        assert.deepEqual(next.ids, [...mix.ids, id]);
        checkProposal(next, 1);
        assert.ok(gap(next) < gap(mix));
        assert.ok(next.amounts.sal_kosher >= Math.floor(amounts.sal_kosher / 2));
        assert.ok(next.amounts.sal_kosher <= Math.min(60, amounts.sal_kosher * 1.5));
        assert.ok((next.amounts.chile_morita ?? 0) + (next.amounts.chipotle_seco ?? 0) <= 10);
      }
      const choice = preview.suggestions[0];
      const banned = designMix(catalog, mix, goals, { ...opts, keepWeights: true, banned: [choice.id] }, food);
      assert.ok(banned.suggestions.every(s => !s.next.ids.includes(choice.id)));
      mix = choice.next;
    }
    assert.ok(gap(mix) <= .10001, recipeId + ": " + score(mix, axis));
  }
});

test("BBQ ribs: preserve smoke, avoid parsley filler, and preview removing sugar without a silent change", () => {
  const { food, heat, amounts, recipeId } = labPreset(108);
  for (const step of labSteps) {
    const options = { recipeId, step, heat, priorities: ["dulce"] };
    const goals = { dulce: 0 };
    const { mix, suggestions } = designMix(catalog, selection(amounts), goals, options, food);
    assert.deepEqual(suggestions, []);
    assert.ok(mix.amounts.paprika_ahumada >= amounts.paprika_ahumada);
    assert.ok(mix.amounts.chile_ancho >= amounts.chile_ancho);
    assert.ok(score(mix, "dulce") < score(selection(amounts), "dulce"));
    const trimmed = simplifyMix(catalog, mix, goals, options);
    assert.equal(trimmed.item.id, "azucar_morena");
    assert.equal(mix.amounts.azucar_morena, 3);
    assert.equal(trimmed.next.amounts.azucar_morena, undefined);
    assert.ok(score(trimmed.next, "dulce") < score(mix, "dulce"));
    assert.ok(score(trimmed.next, "ahumado") >= score(mix, "ahumado"));
    checkProposal(trimmed.next, step);
  }
  const manual = selection({ sal_kosher: 50, ajo_granulado: 24, cebolla_granulada: 25, clavo_olor: 1 });
  assert.equal(simplifyMix(catalog, manual, {}, {}), undefined);
});

test("supplement the lead herb rather than replacing it and preserve existing manual pinches", () => {
  const { food, heat, amounts, recipeId } = labPreset(113);
  const goals = { herbal: 5, salado: 5, citrico: 4 };
  const options = { recipeId, heat, priorities: Object.keys(goals) };
  const { mix, suggestions } = designMix(catalog, selection(amounts), goals, options, food);
  assert.ok(suggestions.length > 0);
  for (const { id, next } of suggestions) {
    assert.ok(next.amounts.perejil_seco >= .6 * mix.amounts.perejil_seco);
    assert.ok(next.amounts.perejil_seco > next.amounts[id]);
    assert.ok(score(next, "herbal") > score(mix, "herbal"));
  }
  const pinch = selection({ sal_kosher: 44, cebolla_granulada: 25, ajo_granulado: 30, clavo_olor: 1 });
  const result = designMix(catalog, pinch, { herbal: 4 }, { priorities: ["herbal"] }, "pollo");
  assert.equal(result.mix.amounts.clavo_olor, 1);
});

test("multi-goal previews: no strictly better card hidden behind a worse one, no new traces", () => {
  for (const freeBase of [false, true])
  for (const preset of labPresets) for (const goals of [
    { picante: 3, ahumado: 2 }, { umami: 2, salado: 2, picante: 3 },
    { herbal: 2, citrico: 3 }, { acido: 2, dulce: 3 }, { ahumado: 5, terroso: 0 },
  ]) {
    const axes = Object.keys(goals);
    const options = { recipeId: preset.recipeId, heat: preset.heat, priorities: axes, freeBase };
    const { mix, suggestions } = designMix(catalog, selection(preset.amounts), goals, options, preset.food);
    const errors = batch => axes.map(k => Math.round(Math.abs(score(batch, k) - goals[k]) * 100));
    const total = batch => errors(batch).reduce((a,b) => a + b, 0);
    if (preset.recipeId === 112 && goals.ahumado === 2) {
      // Here 2 means less smoke, not more. Adding chipotle would be backwards.
      assert.equal(score(mix, "picante"), 3);
      assert.ok(score(mix, "ahumado") < score(selection(preset.amounts), "ahumado"));
      assert.ok(mix.amounts.chile_guajillo >= 7);
      assert.equal(Math.abs(score(mix, "ahumado") - 2) <= .1, freeBase);
      assert.deepEqual(suggestions, []);
    }
    for (const batch of [mix, ...suggestions.map(s => s.next)]) {
      checkBatch(batch);
      assert.ok(batch.ids.every(id => batch.amounts[id] >= 3));
    }
    for (const { kind, next } of suggestions) {
      if (kind === "target") assert.ok(total(next) < total(mix));
      const first = suggestions[0].next;
      assert.ok(total(next) >= total(first) || errors(next).some((v, i) => v > errors(first)[i]));
    }
  }
});

test("accepting a suggestion must not raise a deliberately low salt level to its preset floor", () => {
  const lowSalt = selection({ sal_kosher: 5, ajo_granulado: 28, pimienta_negra: 24, oregano_mexicano: 13, cebolla_granulada: 30 });
  const options = { recipeId: 103, priorities: ["ahumado"], keepWeights: true };
  const preview = designMix(catalog, lowSalt, { ahumado: 1.7 }, options, "res");
  assert.ok(preview.suggestions.length);
  assert.ok(preview.suggestions.every(s => s.next.amounts.sal_kosher === 5));
  const adjusted = designMix(catalog, lowSalt, { ahumado: 1.7 }, { ...options, keepWeights: false }, "res");
  assert.equal(adjusted.mix.amounts.sal_kosher, 5);
  assert.deepEqual(preview.mix, lowSalt);
});

test("lowering sweetness on ribs never recommends a sweeter base or overrides a saved manual batch", () => {
  const { recipeId, amounts, food, heat } = labPreset(108);
  const base = selection(amounts);
  const options = { recipeId, heat, priorities: ["dulce"] };
  for (const dulce of [0, 1, 2.5]) {
    const goals = Object.freeze({ ...initialGoals(catalog, base), dulce });
    const { mix, suggestions } = designMix(catalog, base, goals, options, food);
    // The smallest adjustment can round back to the same whole grams.
    assert.ok(score(mix, "dulce") <= score(base, "dulce"));
    for (const candidate of [mix, ...suggestions.map(s => s.next)]) {
      assert.ok(candidate.amounts.sal_kosher <= 1.5 * amounts.sal_kosher, "salt must not fill the gap left by sugar");
    }
    for (const { id, next } of suggestions) {
      assert.ok(!id.startsWith("cebolla"));
      assert.ok(score(next, "dulce") < score(mix, "dulce"));
    }
  }
  const manual = selection({ sal_kosher: 30, paprika_ahumada: 70 });
  const preview = designMix(catalog, manual, { dulce: 0 }, { ...options, keepWeights: true }, food);
  assert.deepEqual(preview.mix, manual);
  assert.match(preview.note, /concentrada/);
  for (const { next } of preview.suggestions) checkProposal(next, 1);
});

test("every axis can start a design without committing ingredients, even from zero", () => {
  for (const axis of sensoryAxes) {
    const goals = Object.freeze({ ...initialGoals(catalog, empty), [axis]: 5 });
    const { mix, suggestions } = designMix(catalog, empty, goals);
    assert.deepEqual(mix, empty);
    assert.equal(suggestions[0].kind, "target", axis);
    assert.equal(suggestions[0].next.ids.length, 1);
    const first = suggestions[0].next;
    assert.ok(initialGoals(catalog, first)[axis] > 0);
    assert.ok(designMix(catalog, first, goals).suggestions.some(s => s.next.ids.length === 2), axis);
  }
});

test("all 7 bases × 10 axes × 2 extremes × 3 scales: only amounts adjust", () => {
  for (const { amounts, value } of foods) {
    const base = Object.freeze({ ids: Object.freeze(Object.keys(amounts)), amounts: Object.freeze({ ...amounts }) });
    const original = initialGoals(catalog, base);
    assert.ok(Object.values(original).every(n => Number.isInteger(n * 10)));
    for (const step of labSteps) {
      assert.deepEqual(designMix(catalog, base, original, { step }, value).mix, base);
      for (const axis of sensoryAxes) for (const level of [0, 5]) {
        const goals = Object.freeze({ ...original, [axis]: level });
        const { mix, suggestions } = designMix(catalog, base, goals, { step }, value);
        assert.deepEqual(mix.ids, base.ids);
        checkBatch(mix, step);
        assert.ok(suggestions.length <= 3);
        assert.equal(new Set(suggestions.map(s => s.id)).size, suggestions.length);
        for (const { next, id } of suggestions) {
          assert.deepEqual(next.ids, [...base.ids, id]);
          checkProposal(next, step);
        }
      }
    }
  }
});

test("smoke and earth stay independent: preserve zero and offer a cooking alternative", () => {
  const base = selection({ sal_kosher: 55, pimienta_negra: 25, paprika_ahumada: 20 });
  const goals = Object.freeze({ ...initialGoals(catalog, base), ahumado: 5, terroso: 0 });
  const options = { priorities: ["ahumado", "terroso"] };
  const { mix, note } = designMix(catalog, base, goals, options);
  const result = initialGoals(catalog, mix);
  assert.ok(result.ahumado > initialGoals(catalog, base).ahumado);
  assert.ok(result.terroso > 0);
  assert.match(note, /aportan algo terroso/);
  assert.match(note, /ahumar durante la cocción/);
  assert.equal(goals.terroso, 0);
  assert.equal(goals.ahumado, 5);
  assert.equal(designMix(catalog, empty, goals, options).suggestions[0].id, "paprika_ahumada");
});

test("salt and heat offer a voluntary counterpoint, never implicit sweetness", () => {
  const base = selection({ sal_kosher: 75, pimienta_negra: 25 });
  const goals = { ...initialGoals(catalog, base), salado: 5, picante: 5 };
  const { mix, suggestions } = designMix(catalog, base, goals);
  assert.deepEqual(mix, base);
  const hotter = suggestions.find(s => s.kind === "target");
  assert.equal(hotter.id, "chile_arbol");
  assert.equal(score(hotter.next, "picante"), 5);
  assert.ok(score(hotter.next, "picante") - score(base, "picante") > 1);
  const balance = suggestions.find(s => s.kind === "balance");
  assert.ok(balance.next.amounts[balance.id] >= 5);
  const sweetness = batch => sensoryProfile(catalog.filter(c => batch.ids.includes(c.id)), batch.amounts)
    .find(row => row.axis === "dulce").score;
  assert.ok(sweetness(balance.next) > sweetness(base));
  const pair = selection({ sal_kosher: 51, pimienta_negra: 49 });
  const options = { priorities: ["salado", "picante"], keepWeights: true };
  const preview = designMix(catalog, pair, goals, options, "res");
  const extra = preview.suggestions.find(s => s.kind === "balance");
  assert.deepEqual(preview.mix, pair);
  assert.ok(extra.next.amounts[extra.id] >= 5);
  assert.ok(sweetness(extra.next) > sweetness(pair));
  checkProposal(extra.next, 1, 50);
  assert.equal(designMix(catalog, base, goals, { onlySelected: true }).suggestions.length, 0);
});

test("smoke from scratch prioritizes a feasible pair over stacking hot chiles", () => {
  const goals = { ...initialGoals(catalog, empty), ahumado: 5, terroso: 0 };
  const first = designMix(catalog, empty, goals, {}, "res").suggestions[0].next;
  assert.deepEqual(first.ids, ["paprika_ahumada"]);
  for (const step of labSteps) {
    const { suggestions, mix } = designMix(catalog, first, goals, { step }, "res");
    assert.deepEqual(mix, first);
    assert.equal(suggestions[0].kind, "balance");
    for (const { next } of suggestions) checkProposal(next, step);
  }
});

test("a concentrated manual pair gets real dilution, even with its first base vetoed", () => {
  const goals = { ...initialGoals(catalog, empty), ahumado: 5, terroso: 0 };
  const pair = selection({ paprika_ahumada: 75, chile_morita: 25 });
  for (const step of labSteps) for (const banned of [[], ["cebolla_granulada"]]) {
    const { suggestions, mix, note } = designMix(catalog, pair, goals, { step, banned }, "res");
    assert.deepEqual(mix, pair);
    assert.match(note, /base suave/);
    const first = suggestions[0];
    assert.equal(first.kind, "balance");
    assert.ok(!banned.includes(first.id));
    assert.ok(first.next.amounts.paprika_ahumada < pair.amounts.paprika_ahumada);
    assert.ok(first.next.amounts.chile_morita <= pair.amounts.chile_morita);
    for (const { id, next } of suggestions) {
      assert.deepEqual(next.ids, [...pair.ids, id]);
      checkProposal(next, step);
    }
  }
});

test("salt and picante caps apply to the group, not to each ingredient separately", () => {
  for (const amounts of [
    { sal_kosher: 40, sal_colima: 50, pimienta_negra: 10 },
    { sal_kosher: 50, chile_morita: 25, chipotle_seco: 25 },
    { chile_morita: 50, pimienta_negra: 50 },
  ]) {
    const base = selection(amounts);
    for (const step of labSteps) {
      const { mix, suggestions } = designMix(catalog, base, initialGoals(catalog, base), { step });
      assert.deepEqual(mix, base);
      if (amounts.sal_kosher) assert.equal(suggestions[0].kind, "balance");
      else assert.equal(suggestions.length, 0, "no single soft base can take 75 g");
      for (const { next } of suggestions) checkProposal(next, step);
    }
  }
});

test("a very strong first ingredient cannot force an unsafe suggestion just to continue", () => {
  const base = selection({ chile_arbol: 100 });
  const { mix, suggestions, note } = designMix(catalog, base, { picante: 5 });
  assert.deepEqual(mix, base);
  assert.deepEqual(suggestions, []);
  assert.match(note, /dos bases/);
});

test("vetoes govern both the current formula and all proposed additions", () => {
  const base = selection(foods[1].amounts);
  const banned = ["levadura_nutricional"];
  const { suggestions } = designMix(catalog, base, { umami: 5 }, { banned }, "pollo");
  assert.ok(suggestions.some(s => s.id === "shiitake_seco"));
  assert.ok(suggestions.every(s => !s.next.ids.includes(banned[0])));
  assert.equal(addToMix(catalog, base, banned[0], { banned }), null);
  const options = { noHeat: true, noSalt: true, banned };
  const result = designMix(catalog, selection(foods[0].amounts), { salado: 5, picante: 5 }, options);
  assert.match(result.note, /restricción/);
  for (const mix of [result.mix, ...result.suggestions.map(s => s.next)]) {
    const p = initialGoals(catalog, mix);
    assert.equal(p.salado, 0);
    assert.equal(p.picante, 0);
  }
});

test("explicit additions, removals and precision changes preserve batch mass and limits", () => {
  let mix = empty;
  for (const { id } of catalog.slice(0, 12)) {
    mix = addToMix(catalog, mix, id, { step: .01 });
    checkBatch(mix, .01);
    assert.equal(addToMix(catalog, mix, id), null);
  }
  assert.equal(addToMix(catalog, mix, catalog[12].id), null);
  assert.equal(removeFromMix(mix, "absent"), null);
  while (mix.ids.length > 1) {
    mix = removeFromMix(mix, mix.ids[0], .1);
    checkBatch(mix, .1);
  }
  assert.deepEqual(removeFromMix(mix, mix.ids[0]), empty);
});

test("an unknown descriptor is not silently estimated as if it were measured", () => {
  const base = selection(foods[0].amounts);
  const partial = catalog.map(item => item.id === base.ids[0]
    ? { ...item, perfil_sensorial: { ...item.perfil_sensorial, citrico: null } } : item);
  const result = designMix(partial, base, { ahumado: 5 });
  assert.deepEqual(result.mix, base);
  assert.deepEqual(result.suggestions, []);
  assert.match(result.note, /Faltan datos/);
});

test("raising heat changes grams, not targets, scale or the cap for concentrated chiles", () => {
  const base = selection({ sal_kosher: 75, pimienta_negra: 25 });
  const goals = Object.freeze({ picante: 5 });
  for (const step of labSteps) {
    const options = { step, priorities: ["picante"] };
    const { mix } = designMix(catalog, base, goals, options);
    assert.deepEqual(mix.amounts, { sal_kosher: 65, pimienta_negra: 35 });
    assert.equal(score(mix, "salado"), 5);
    assert.equal(score(mix, "picante"), 5);
    assert.deepEqual(goalRange(catalog, mix, "picante", goals, options), { min: 3.33, max: 5 });
    const spiced = designMix(catalog, selection({ sal_kosher: 50, pimienta_negra: 25, chile_arbol: 25 }), goals, options).mix;
    checkBatch(spiced, step);
    assert.ok(spiced.amounts.chile_arbol <= 8);
    assert.ok(spiced.amounts.chile_arbol + spiced.amounts.pimienta_negra <= 50);
    const brisket = designMix(catalog, selection({ ajo_granulado: 53, sal_kosher: 30, pimienta_negra: 17 }),
      { picante: 3.9 }, options).mix;
    assert.ok(Math.abs(score(brisket, "picante") - 3.9) <= .1);
    assert.ok(brisket.amounts.pimienta_negra > 17 && brisket.amounts.pimienta_negra < brisket.amounts.sal_kosher);
    assert.ok(brisket.amounts.ajo_granulado <= 30);
  }
});

test("salt-free fish example stays in its reachable range; opening a stored formula keeps its grams", () => {
  const filtered = selection({ cascara_limon: 45, eneldo_seco: 33, perejil_seco: 22 });
  const goals = initialGoals(catalog, filtered);
  const options = { noSalt: true, priorities: sensoryAxes, onlySelected: true };
  const { mix } = designMix(catalog, filtered, goals, options);
  checkBatch(mix);
  const citrus = sensoryProfile(catalog.filter(i => mix.ids.includes(i.id)), mix.amounts).find(r => r.axis === "citrico");
  const range = goalRange(catalog, mix, "citrico", goals, options);
  assert.ok(range.min <= citrus.score && citrus.score <= range.max);
  assert.deepEqual(designMix(catalog, filtered, goals, { ...options, keepWeights: true }).mix, filtered);
  const { note } = designMix(catalog, mix, initialGoals(catalog, mix), { ...options, heat: "directo", keepWeights: true });
  assert.doesNotMatch(note ?? "", /azúcar morena/);
});

test("direct fire changes sweetness offers but never overrides an explicit veto", () => {
  const propose = (heat, banned) => designMix(catalog, empty, { dulce: 5 },
    { heat, banned, priorities: ["dulce"] }, "cerdo").suggestions.map(s => s.id);
  assert.ok(propose("indirecto").includes("azucar_morena"));
  assert.ok(!propose("directo").includes("azucar_morena"));
  assert.ok(!propose("indirecto", ["azucar_morena"]).includes("azucar_morena"));
});
