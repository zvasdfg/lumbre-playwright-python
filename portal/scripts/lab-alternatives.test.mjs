import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { alternatives, reformulate } from "../static/lab-alternatives.ts";
import { designMix, initialGoals, sourceShare, withinBlendLimits } from "../static/lab-design.ts";
import { doseImpact, hasFirstUseDose } from "../static/lab-kitchen.ts";
import { labPreset } from "../static/lab-presets.ts";
import { labSteps, fitsScale } from "../static/lab-scale.ts";
import { validAmounts } from "../static/lab-formula.ts";
import { sensoryProfile } from "../static/lab-sensory.ts";
import { excludedIngredient } from "../static/lab-adjust.ts";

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
