import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { alternatives, comparePriorities, reformulate, sourceChecks } from "../static/lab-alternatives.ts";
import { designMix, designStarter, initialGoals, sourceShare, withinBlendLimits } from "../static/lab-design.ts";
import { doseImpact, hasFirstUseDose } from "../static/lab-kitchen.ts";
import { labPreset } from "../static/lab-presets.ts";
import { labSteps, fitsScale } from "../static/lab-scale.ts";
import { validAmounts } from "../static/lab-formula.ts";
import { sensoryProfile } from "../static/lab-sensory.ts";
import { excludedIngredient } from "../static/lab-adjust.ts";
import { compareExclusion, exclusionGaps, recoverExclusion } from "../static/lab-exclusion.ts";

const dir = new URL("../data/ingredientes/", import.meta.url);
const catalog = readdirSync(dir).filter(f => f.endsWith(".json"))
  .map(f => JSON.parse(readFileSync(new URL(f, dir), "utf8")));
const profile = mix => Object.fromEntries(sensoryProfile(catalog.filter(i => mix.ids.includes(i.id)),
  mix.amounts).map(r => [r.axis,r.score]));

function preview(recipeId, targets, overrides = {}) {
  const { food, heat, amounts } = labPreset(recipeId);
  const options = { recipeId, food, heat, step: 1, priorities: [], ...overrides };
  let mix = { ids: Object.keys(amounts), amounts };
  const goals = { ...initialGoals(catalog, mix), ...targets };
  for (const k in targets) {
    options.priorities.push(k);
    mix = designMix(catalog, mix, goals, { ...options, onlySelected: true }).mix;
  }
  const saved = structuredClone({ mix, goals, options });
  const { suggestions } = designMix(catalog, mix, goals, { ...options, keepWeights: true });
  const cards = alternatives(catalog, mix, goals, options, suggestions);
  const fresh = reformulate(catalog, mix, goals, options);
  assert.deepEqual({ mix, goals, options }, saved);
  for (const { next } of [...cards, ...(fresh ? [fresh] : [])]) {
    assert.ok(validAmounts(next.ids, next.amounts, "g"));
    assert.ok(fitsScale(next, options.step));
    assert.equal(next.ids.length, new Set(next.ids).size);
    for (const id of next.ids) {
      assert.ok(!excludedIngredient(catalog.find(i => i.id === id), options));
      if (!mix.ids.includes(id)) assert.ok(next.amounts[id] >= 3);
    }
  }
  return { mix, cards, fresh };
}

test("The same brief across foods has distinct culinary supports, measurable batches and no lost dose", () => {
  const goals = { umami: 3, herbal: 2 };
  for (const heat of ["directo", "indirecto"]) {
    const supports = new Set();
    let repeated = 0;
    for (const food of ["res", "cerdo", "pollo", "pescado", "mariscos", "vegetales", "cordero"]) {
      const options = { food, heat, step: 1, priorities: Object.keys(goals) };
      const mix = designStarter(catalog, goals, options, food);
      assert.ok(validAmounts(mix.ids, mix.amounts, "g"));
      assert.ok(fitsScale(mix, options.step));
      if (food !== "vegetales") assert.ok(hasFirstUseDose(mix, catalog, food), food);
      const scores = profile(mix);
      for (const [key, value] of Object.entries(goals)) assert.ok(Math.abs(scores[key] - value) <= .100001, food);
      supports.add([...mix.ids].sort().join(","));
      if (mix.ids.includes("paprika_dulce") && mix.ids.some(id => id.startsWith("cebolla_"))) repeated++;
    }
    assert.ok(supports.size >= 5);
    assert.ok(repeated <= 2);
  }
});

test("Brisket: lower salt with a real carrier and retain the other ingredients on all scales", () => {
  for (const step of labSteps) {
    const { mix, cards } = preview(107, { salado: 3 }, { step });
    assert.ok(profile(mix).salado > 4.5);
    assert.match(cards[0].reason, /Diluye/);
    assert.ok(Math.abs(profile(cards[0].next).salado - 3) <= .1);
    assert.ok(mix.ids.every(id => cards[0].next.ids.includes(id)));
    assert.ok(cards.every(c => c.id !== "perejil_seco"));
    preview(107, { salado: 3 }, { step, banned: ["paprika_dulce"] });
  }
});

test("Swap a source instead of stacking herbs; keep the citrus hit and preview all three goals", () => {
  for (const step of labSteps) {
    const { mix, cards, fresh } = preview(111, { ahumado: 3, herbal: 2, citrico: 4 }, { step });
    const card = cards[0];
    assert.match(card.reason, /Sustituye/);
    assert.equal(card.next.ids.length, mix.ids.length);
    assert.ok(profile(card.next).herbal < profile(mix).herbal - 1);
    assert.ok(Math.abs(profile(card.next).citrico - 4) <= .1);
    assert.equal(fresh.hits, 3);
    assert.deepEqual(profile(fresh.next), fresh.scores);
  }
});

test("Zero, exclusions and only-selected mode survive both paths", () => {
  const goals = { salado: 0, ahumado: 4 };
  const { cards, fresh } = preview(105, goals);
  assert.equal(profile(cards[0].next).salado, 0);
  assert.equal(fresh.scores.salado, 0);
  const locked = preview(105, goals, { onlySelected: true });
  assert.deepEqual(locked.cards, []);
  assert.equal(locked.fresh, undefined);
  preview(105, goals, { noSalt: true, banned: ["levadura_nutricional","ajo_granulado"] });
  preview(110, { picante: 0, dulce: 4 }, { noHeat: true });
  const ribs = preview(108, { dulce: 0 });
  assert.ok(ribs.cards.every(c => c.next.amounts.paprika_ahumada && c.id !== "perejil_seco"));
});

test("Exclusion fits remaining goals even when a proportional batch already passes ingredient limits", () => {
  const amounts = { sal_kosher: 5, paprika_ahumada: 18, chile_guajillo: 23, ajo_granulado: 15, cebolla_tostada: 14, paprika_dulce: 25 };
  const mix = { ids: Object.keys(amounts), amounts };
  const goals = { salado: 0, ahumado: 3 };
  const options = { recipeId: 112, food: "pollo", heat: "indirecto", noSalt: true, priorities: ["ahumado"], onlySelected: true };
  for (const step of labSteps) {
    const next = recoverExclusion(catalog, mix, goals, { ...options, step });
    assert.deepEqual(next.ids, mix.ids.slice(1));
    assert.ok(fitsScale(next, step));
    assert.deepEqual(exclusionGaps(catalog, next, goals, Object.keys(goals)), []);
  }
});

test("R045: a better base is available explicitly, without replacing the ordinary exclusion or mutating the recipe", () => {
  for (const [recipeId, goals, amounts] of [
    [103, { salado: 0, ahumado: 3 }, { ajo_granulado: 30, pimienta_negra: 25, oregano_mexicano: 15, paprika_ahumada: 30 }],
    [110, { salado: 0, dulce: 3 }, { azucar_morena: 11, chile_ancho: 34, chile_guajillo: 5, mostaza_polvo: 20, ajo_granulado: 30 }],
    [112, { salado: 0, ahumado: 3 }, { sal_kosher: 12, paprika_ahumada: 18, chile_guajillo: 25, ajo_granulado: 30, oregano_mexicano: 15 }],
    [108, { dulce: 3, picante: 0 }, { sal_kosher: 38, azucar_morena: 12, paprika_ahumada: 35, chile_ancho: 6, ajo_granulado: 9 }],
  ]) for (const step of labSteps) {
    const mix = { ids: Object.keys(amounts), amounts };
    const { food, heat } = labPreset(recipeId);
    const key = goals.salado === 0 ? "noSalt" : "noHeat";
    const options = { recipeId, food, heat, priorities: Object.keys(goals), step, banned: ["levadura_nutricional"] };
    const original = structuredClone({ mix, goals, options });
    const comparison = compareExclusion(catalog, mix, goals, options, key);
    assert.deepEqual({ mix, goals, options }, original);
    assert.equal(comparison.hits, 2);
    assert.ok(fitsScale(comparison.next, step));
    assert.deepEqual(profile(comparison.next), comparison.scores);
    const active = { ...options, [key]: true, freeBase: true, priorities: options.priorities.filter(k => goals[k] !== 0) };
    assert.ok(withinBlendLimits(catalog, comparison.next, goals, active));
    assert.ok(designMix(catalog, comparison.next, goals, { ...active, keepWeights: true }).reached);
    assert.equal(compareExclusion(catalog, mix, goals, { ...options, onlySelected: true }, key), undefined);
  }
});

test("Do not offer another base when removing heat already meets the remaining target", () => {
  const amounts = { sal_kosher: 51, paprika_ahumada: 22, ajo_granulado: 15, shiitake_seco: 12 };
  const mix = { ids: Object.keys(amounts), amounts };
  const goals = { picante: 0, umami: 4 };
  const options = { recipeId: 106, food: "res", heat: "indirecto", step: 1, priorities: Object.keys(goals) };
  assert.equal(compareExclusion(catalog, mix, goals, options, "noHeat"), undefined);
});

test("Conflicting extremes: compare, don't promise a perfect score or add brown sugar on direct heat", () => {
  const targets = { dulce: 5, picante: 5, salado: 5, ahumado: 5, acido: 0, amargo: 0, umami: 0,
    herbal: 0, citrico: 0, terroso: 0 };
  const { mix, fresh } = preview(103, targets);
  assert.ok(fresh.hits < 10 && fresh.scores.terroso > 0 && fresh.scores.ahumado >= 4);
  assert.ok(!fresh.next.amounts.azucar_morena);
  assert.ok(fresh.total < Object.keys(targets).reduce((s,k) => s + Math.abs(profile(mix)[k] - targets[k]), 0));
});

test("A small gain in bitterness must not turn a hamburger rub into a citrus rub", () => {
  for (const step of labSteps) {
    const { mix, cards } = preview(105, { amargo: 1 }, { step });
    for (const card of cards) {
      assert.ok(profile(card.next).citrico - profile(mix).citrico < 1.5);
    }
  }
});

test("A single reversible offer can cover both missing notes without changing the original tray", () => {
  const goals = { ahumado: 2, acido: 2 };
  for (const step of labSteps) {
    const { mix, cards } = preview(109, goals, { step });
    const { next, reason } = cards[0];
    const added = next.ids.filter(id => !mix.ids.includes(id));
    assert.equal(added.length, 2);
    assert.ok(added.includes("paprika_ahumada"));
    assert.ok(added.some(id => ["sumac", "limon_negro"].includes(id)));
    assert.ok(reason.includes(catalog.find(i => i.id === added[1]).nombre));
    assert.ok(reason.includes(next.amounts[added[1]] + " g"));
    for (const axis in goals) assert.ok(Math.abs(profile(next)[axis] - goals[axis]) <= .100001);
    assert.ok(hasFirstUseDose(next, catalog, "cerdo"));
    const blocked = preview(109, goals, { step, banned: ["sumac", "limon_negro"] });
    assert.ok(blocked.cards.every(c => !c.next.amounts.sumac && !c.next.amounts.limon_negro));
    assert.deepEqual(preview(109, goals, { step, onlySelected: true }).cards, []);
  }
});

test("Joint recipe previews cover the whole brief, disclose other changes and retain a usable dose", () => {
  for (const [recipeId, goals, options] of [
    [108, { dulce: 3, picante: 3 }, { heatSource: "chile" }],
    [109, { ahumado: 3, acido: 2 }, {}],
    [111, { herbal: 3, salado: 2 }, {}],
    [112, { ahumado: 2, citrico: 2 }, {}],
    [106, { ahumado: 3, salado: 2, terroso: 2 }, {}],
    [110, { ahumado: 3, herbal: 2, acido: 2 }, {}],
  ]) {
    const { food, heat } = labPreset(recipeId);
    const { mix, cards } = preview(recipeId, goals, options);
    const { next, id, reason } = cards[0];
    const context = { ...options, food, heat, recipeId, priorities: Object.keys(goals), step: 1 };
    assert.ok(hasFirstUseDose(next, catalog, food), recipeId);
    assert.equal(doseImpact(catalog, mix, next, context).penalty, 0);
    assert.ok(withinBlendLimits(catalog, next, goals, context));
    assert.deepEqual(exclusionGaps(catalog, next, goals, context.priorities), [], recipeId);
    assert.ok(designMix(catalog, next, goals, { ...context, keepWeights: true }).reached);
    if (options.heatSource) assert.ok(sourceShare(catalog, next, options.heatSource) >= .5);
    for (const item of catalog) {
      if (mix.ids.includes(item.id) && !next.ids.includes(item.id)) assert.ok(reason.includes(item.nombre));
      if (!mix.ids.includes(item.id) && next.ids.includes(item.id) && item.id !== id) {
        assert.ok(reason.includes(item.nombre));
        assert.ok(reason.includes(next.amounts[item.id] + " g"));
      }
    }
  }
  const goals = { ahumado: 3, herbal: 2, acido: 2 };
  const veto = preview(110, goals, { banned: ["sumac", "limon_negro"] });
  assert.ok(veto.cards.every(c => !c.next.amounts.sumac && !c.next.amounts.limon_negro));
  assert.deepEqual(preview(110, goals, { onlySelected: true }).cards, []);
});

test("Chicken: preserve the recipe's herb note while adding citrus and tuning smoke", () => {
  const goals = { ahumado: 3, citrico: 2 };
  const amounts = labPreset(112).amounts;
  const original = profile({ ids: Object.keys(amounts), amounts });
  for (const step of labSteps) {
    const { cards } = preview(112, goals, { step });
    assert.ok(cards.length);
    const after = profile(cards[0].next);
    assert.ok(Math.abs(after.herbal - original.herbal) < .5);
    for (const axis in goals) assert.ok(Math.abs(after[axis] - goals[axis]) <= .100001);
  }
});

test("A fish rub gets acidity from sumac or black lime, not extra lemon peel", () => {
  const { mix, cards } = preview(115, { acido: 3 });
  assert.ok(mix.amounts.cascara_limon <= labPreset(115).amounts.cascara_limon);
  assert.ok(["sumac", "limon_negro"].includes(cards[0].id));
  assert.ok(Math.abs(profile(cards[0].next).acido - 3) <= .100001);
  const veto = preview(115, { acido: 3 }, { banned: ["sumac", "limon_negro"] });
  assert.ok(veto.cards.every(c => !c.next.amounts.sumac && !c.next.amounts.limon_negro));
});

test("Chicken: tied chiles must not add an unnecessary earthy lead or compare against a discarded batch", () => {
  const { mix, cards } = preview(113, { picante: 2 }, { heatSource: "chile" });
  assert.ok(cards.length > 0);
  for (const { next, reason } of cards) {
    assert.ok(Math.abs(profile(next).picante - 2) <= .100001);
    assert.ok(Math.abs(profile(next).terroso - profile(mix).terroso) < 1.5);
    if (cards.length === 1) assert.doesNotMatch(reason, /otra opción/);
  }
});

test("Arrachera: show the requested chile and the citrus accent in one reversible preview", () => {
  const goals = { picante: 3, citrico: 2 };
  const { mix, cards } = preview(103, goals, { heatSource: "chile" });
  const { next, reason } = cards[0];
  assert.ok(hasFirstUseDose(next, catalog, "res"));
  assert.ok(profile(next).ahumado < 1);
  assert.ok(sourceShare(catalog.filter(i => next.ids.includes(i.id)), next, "chile") >= .5);
  assert.ok(mix.amounts.pimienta_negra);
  for (const [axis, value] of Object.entries(goals)) assert.ok(Math.abs(profile(next)[axis] - value) <= .100001);
  for (const id of next.ids.filter(id => id !== cards[0].id && !mix.ids.includes(id))) {
    assert.ok(reason.includes(catalog.find(i => i.id === id).nombre));
    assert.ok(reason.includes(next.amounts[id] + " g"));
  }
  const banned = catalog.filter(i => i.familia === "Chile").map(i => i.id);
  preview(103, goals, { heatSource: "chile", banned });
});

test("A mild chile option retains the shrimp guide instead of chasing a fraction of a step", () => {
  const { cards } = preview(116, { citrico: 3, picante: 2 }, { heatSource: "chile" });
  assert.ok(cards.length > 0);
  assert.ok(cards.every(c => hasFirstUseDose(c.next, catalog, "mariscos")));
});

test("R054 L16 · shrimp can keep the chosen heat source, both targets and the first-use guide", () => {
  for (const step of labSteps) for (const goals of [{ picante: 3, citrico: 3 }, { citrico: 3, picante: 3 }]) {
    const options = { step, heatSource: "chile" };
    const { cards } = preview(116, goals, options);
    const { next, id, reason } = cards[0];
    const scores = profile(next);
    assert.ok(Math.abs(scores.picante - 3) <= .100001 && Math.abs(scores.citrico - 3) <= .100001);
    assert.ok(scores.terroso < 4 && hasFirstUseDose(next, catalog, "mariscos"));
    assert.ok(sourceShare(catalog, next, "chile") >= .5);
    assert.match(reason, /pimienta negra \([0-9.]+ g\)/);
    assert.equal(next.amounts.chile_ancho <= 20 && next.amounts.pimienta_negra <= 15, true);
    if (step === 1) {
      const baseline = sensoryProfile(catalog, labPreset(116).amounts);
      const tags = comparePriorities(catalog, cards, baseline, goals, Object.keys(goals));
      assert.equal(tags[id], "Más cerca de tus metas");
      assert.equal(tags[cards[1].id], "Conserva más el perfil de la receta");
      assert.ok(sourceShare(catalog, cards[1].next, "chile") < .5);
    }
  }
  // Neither side of a combined suggestion may bypass a ban.
  for (const banned of [["pimienta_negra"], ["chile_ancho"]]) {
    const { cards } = preview(116, { picante: 3, citrico: 3 }, { banned, heatSource: "chile" });
    assert.ok(cards.every(c => !c.next.ids.includes(banned[0])));
  }
});

test("R054 N0140 · an in-range ribeye with pepper still owes the cook a chile option", () => {
  const goals = { picante: 3 };
  const options = { recipeId: 104, food: "res", heat: "directo", heatSource: "chile", priorities: ["picante"], keepWeights: true };
  const amounts = { sal_kosher: 47, pimienta_negra: 18, shiitake_seco: 20, cebolla_tostada: 15 };
  const mix = { ids: Object.keys(amounts), amounts };
  const start = structuredClone(mix);
  const design = designMix(catalog, mix, goals, options, options.food);
  assert.ok(design.reached);
  assert.equal(sourceChecks(catalog, mix, goals, options)[0].matches, false);
  const [proposal] = alternatives(catalog, mix, goals, options, design.suggestions);
  assert.equal(proposal.kind, "balance");
  assert.equal(sourceChecks(catalog, proposal.next, goals, options)[0].matches, true);
  assert.ok(Math.abs(profile(proposal.next).picante - 3) <= .100001);
  assert.deepEqual(sourceChecks(catalog, mix, { picante: 0 }, options), []);
  assert.deepEqual(sourceChecks(catalog, mix, goals, { ...options, priorities: [] }), []);
  assert.deepEqual(sourceChecks(catalog, mix, goals, { ...options, noHeat: true }), []);
  assert.deepEqual(mix, start);
});

test("Reformulations survive accepting with the recipe attached and avoid dose inversions", () => {
  for (const [recipeId, targets, amounts] of [
    [107, { picante: 2 }, { sal_kosher: 60, pimienta_negra: 13, ajo_granulado: 10, cebolla_tostada: 17 }],
    [115, { citrico: 3, acido: 1, herbal: 2 }, { sal_kosher: 55, cascara_limon: 14, perejil_seco: 9, cebolla_granulada: 22 }],
    [103, { salado: 0, picante: 3 }, { sal_kosher: 11, ajo_granulado: 30, pimienta_negra: 24, oregano_mexicano: 15, paprika_dulce: 20 }],
    [107, { salado: 0, picante: 4 }, { sal_kosher: 10, pimienta_negra: 40, ajo_granulado: 30, paprika_dulce: 20 }],
  ]) {
    const { food, heat } = labPreset(recipeId);
    const options = { recipeId, food, heat, step: 1, priorities: Object.keys(targets) };
    const mix = { ids: Object.keys(amounts), amounts };
    const fresh = reformulate(catalog, mix, targets, options);
    assert.ok(fresh);
    const accepted = { ...options, keepWeights: true, freeBase: true };
    assert.ok(withinBlendLimits(catalog, fresh.next, targets, accepted));
    assert.equal(doseImpact(catalog, mix, fresh.next, accepted).penalty, 0);
    assert.equal(designMix(catalog, fresh.next, targets, accepted).reached, true);
  }
});
