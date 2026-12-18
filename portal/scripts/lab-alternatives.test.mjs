import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { alternatives, reformulate } from "../static/lab-alternatives.ts";
import { designMix, initialGoals } from "../static/lab-design.ts";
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
