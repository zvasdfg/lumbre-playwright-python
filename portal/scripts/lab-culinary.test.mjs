import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { culinaryReview } from "../static/lab-culinary.ts";
import { comparePriorities } from "../static/lab-alternatives.ts";
import { goalImpact, inGoal } from "../static/lab-goal-status.ts";
import { designMix, designStarter } from "../static/lab-design.ts";
import { readLabIntent, recoverLabEditorDraft, validAmounts } from "../static/lab-formula.ts";
import { recipeDraft } from "../static/lab-preset-editor.ts";
import { labPreset } from "../static/lab-presets.ts";
import { labSteps, fitsScale } from "../static/lab-scale.ts";
import { sensoryProfile } from "../static/lab-sensory.ts";

const dir = new URL("../data/ingredientes/", import.meta.url);
const catalog = readdirSync(dir).filter(f => f.endsWith(".json"))
  .map(f => JSON.parse(readFileSync(new URL(f, dir), "utf8")));
const batch = amounts => ({ ids: Object.keys(amounts), amounts });
const review = (mix, goals, food, heat = "directo") =>
  culinaryReview(catalog, mix, goals, Object.keys(goals), food, heat);
const scores = mix => Object.fromEntries(sensoryProfile(catalog, mix.amounts).map(row => [row.axis, row.score]));

test("R045 · preview, active goals and accepted batches use the same margin, never for a zero", () => {
  for (const value of [1.9, 2, 2.03, 2.1]) {
    assert.ok(inGoal(value, 2));
    assert.equal(goalImpact(0, value, 2).caption, "Meta lograda");
  }
  assert.equal(goalImpact(2, 2.1, 2).caption, "Sigue en meta");
  assert.equal(goalImpact(2, 2.1, 2).caution, false);
  assert.equal(goalImpact(0, 1.89, 2).caption, "Se acerca");
  assert.equal(goalImpact(1, 0, 0).caption, "Meta lograda");
  assert.equal(goalImpact(1, .01, 0).caption, "Aún presente");
  assert.equal(goalImpact(1, .01, 0).caution, true);
  assert.equal(inGoal(.01, 0), false);
});

test("R045 P013 · two in-range peppers differ in earthiness, not success", () => {
  const original = sensoryProfile(catalog, labPreset(115).amounts);
  const cards = [
    { id: "pimienta_blanca", kind: "target", next: batch({ sal_kosher: 42, cascara_limon: 22, eneldo_seco: 15, perejil_seco: 11, pimienta_blanca: 10 }) },
    { id: "pimienta_negra", kind: "target", next: batch({ sal_kosher: 42, cascara_limon: 21, eneldo_seco: 14, perejil_seco: 12, pimienta_negra: 11 }) },
  ];
  for (const { next } of cards) {
    assert.equal(designMix(catalog, next, { picante: 2 }, { priorities: ["picante"], keepWeights: true, recipeId: 115 }).reached, true);
    const verdict = culinaryReview(catalog, next, { picante: 2 }, ["picante"], "pescado", "directo", original);
    assert.match(verdict.caution, /Herbal se mantiene en 5/);
  }
  assert.deepEqual(comparePriorities(catalog, cards, original, { picante: 2 }, ["picante"]), {
    pimienta_blanca: "En meta · Terroso 0.87/5", pimienta_negra: "En meta · Terroso 0.65/5",
  });
});

test("R045 P074 · warn about a newly dominant note without changing the culinary ranking", () => {
  const original = sensoryProfile(catalog, labPreset(112).amounts);
  const mix = batch({ sal_kosher: 41, paprika_ahumada: 13, chile_guajillo: 15, ajo_granulado: 11, oregano_mexicano: 15, cascara_naranja: 5 });
  const goals = { ahumado: 3, citrico: 2 };
  const verdict = culinaryReview(catalog, mix, goals, Object.keys(goals), "pollo", "indirecto", original);
  assert.match(verdict.caution, /Herbal sube de 3.41 a 5/);
  assert.equal(verdict.penalty, review(mix, goals, "pollo", "indirecto").penalty);
});

test("P054 · a preferred source changes the picor, not the targets or the accepted ingredients", () => {
  const goals = { picante: 3, umami: 2 };
  const base = batch(labPreset(116).amounts);
  const opts = { priorities: Object.keys(goals), heat: "directo", food: "mariscos", banned: ["levadura_nutricional"] };
  for (const step of labSteps) for (const heatSource of ["chile", "pimienta"]) {
    const options = { ...opts, heatSource, step };
    const mix = designStarter(catalog, goals, options, opts.food);
    assert.ok(validAmounts(mix.ids, mix.amounts, "g") && fitsScale(mix, step));
    assert.ok(mix.ids.some(id => id.startsWith(heatSource + "_")));
    assert.ok(!mix.ids.some(id => id.startsWith(heatSource === "chile" ? "pimienta_" : "chile_")));
    assert.ok(!mix.ids.includes("levadura_nutricional"));
    for (const [key, value] of Object.entries(goals)) assert.ok(Math.abs(scores(mix)[key] - value) <= .100001);
    const result = designMix(catalog, base, { picante: 3 }, { ...options, priorities: ["picante"], keepWeights: true });
    assert.deepEqual(result.mix, base);
    assert.ok(result.suggestions[0].id.startsWith(heatSource + "_"));
  }
});

test("source preference yields to restrictions and stays dormant without an explicit heat target", () => {
  const options = { food: "mariscos", priorities: ["picante"], heat: "directo" };
  const goals = { picante: 3 };
  const withoutChile = catalog.filter(i => i.familia === "Chile").map(i => i.id);
  const filtered = { ...options, heatSource: "chile", banned: withoutChile };
  const mix = designStarter(catalog, goals, filtered, options.food);
  assert.ok(!mix.ids.some(id => withoutChile.includes(id)));
  const edited = designMix(catalog, batch(labPreset(116).amounts), goals, filtered);
  assert.ok(edited.suggestions.length && edited.suggestions.every(s => !withoutChile.includes(s.id)));
  const mild = { ...options, noHeat: true, priorities: ["herbal"] };
  assert.deepEqual(designStarter(catalog, { herbal: 2 }, mild, mild.food),
    designStarter(catalog, { herbal: 2 }, { ...mild, heatSource: "chile" }, mild.food));
  assert.deepEqual(designStarter(catalog, goals, options, options.food),
    designStarter(catalog, goals, { ...options, heatSource: undefined }, options.food));
});

test("only a known explicit source survives preset restore and editor recovery", () => {
  const ids = new Set(catalog.map(i => i.id));
  assert.equal(readLabIntent({ heatSource: "cualquiera" }, ids), undefined);
  assert.deepEqual(readLabIntent({ food: "res" }, ids), { food: "res" });
  for (const heatSource of ["chile", "pimienta"]) {
    const { draft } = recipeDraft(labPreset(116), catalog, { heatSource }, []);
    assert.equal(draft.intent.heatSource, heatSource);
    const restored = recoverLabEditorDraft(JSON.parse(JSON.stringify(draft)), ids);
    assert.equal(restored.intent.heatSource, heatSource);
    assert.deepEqual(restored.selection.amounts, draft.selection.amounts);
  }
});

test("R038 · keep both target readings without letting an unrelated note dominate a starter", () => {
  for (const [food, goals, options] of [
    ["pescado", { herbal: 2, umami: 2 }, { noHeat: true }],
    ["mariscos", { picante: 3, umami: 2 }, { banned: ["levadura_nutricional"] }],
    ["cerdo", { dulce: 4, ahumado: 3 }, { heat: "indirecto" }],
    ["pollo", { herbal: 3, acido: 2 }, {}],
    ["cerdo", { herbal: 3, citrico: 3 }, { noSalt: true }],
    ["vegetales", { herbal: 3, picante: 2 }, {}],
  ]) for (const step of labSteps) {
    const heat = options.heat ?? "directo";
    const mix = designStarter(catalog, goals, { priorities: Object.keys(goals), heat, step, ...options }, food);
    assert.ok(mix && validAmounts(mix.ids, mix.amounts, "g") && fitsScale(mix, step));
    const actual = scores(mix);
    for (const [axis, value] of Object.entries(goals)) {
      assert.ok(Math.abs(actual[axis] - value) <= .100001, JSON.stringify({ food, step, goals, actual }));
    }
    assert.equal(review(mix, goals, food, heat).dominant, undefined);
    if (options.noSalt) assert.equal(actual.salado, 0);
    if (food === "pescado") {
      assert.equal(actual.picante, 0);
      assert.ok((mix.amounts.cascara_limon ?? 0) < 25 && actual.citrico < 4);
    }
    if (food === "mariscos") {
      assert.ok(!mix.ids.includes("levadura_nutricional"));
      assert.ok(mix.ids.some(id => id.startsWith("chile_")));
    }
    if (goals.acido) assert.ok(mix.amounts.sumac || mix.amounts.limon_negro);
    if (goals.ahumado) assert.ok(mix.amounts.azucar_morena && mix.amounts.paprika_ahumada);
  }
});

test("culinary review flags actual sources, heat and secondary notes; it does not edit a saved batch", () => {
  const fish = batch({ sal_kosher: 20, paprika_dulce: 20, cebolla_tostada: 19, cascara_limon: 33, perejil_seco: 8 });
  const goals = { herbal: 2, umami: 2 };
  assert.equal(review(fish, goals, "pescado").dominant, "citrico");
  assert.equal(review(fish, { ...goals, citrico: 5 }, "pescado").dominant, undefined);
  const chicken = batch({ sal_kosher: 39, cascara_limon: 20, ajo_granulado: 27, perejil_seco: 14 });
  assert.match(review(chicken, { herbal: 3, acido: 2 }, "pollo").caution, /aroma cítrico no equivale a acidez/);
  assert.match(review(chicken, { ahumado: 3 }, "pollo").caution, /ahumar/);
  const sweet = batch({ sal_kosher: 40, azucar_morena: 30, paprika_dulce: 30 });
  const saved = structuredClone(sweet);
  assert.match(review(sweet, { dulce: 4 }, "cerdo").caution, /fuego directo/);
  assert.ok(review(sweet, { dulce: 4 }, "cerdo").penalty > review(sweet, { dulce: 4 }, "cerdo", "indirecto").penalty);
  assert.deepEqual(sweet, saved);
  assert.ok(review(batch({ sal_kosher: 70, pimienta_negra: 20 }), {}, "res").weak);
  assert.equal(review(batch({ sal_kosher: 75, pimienta_negra: 25 }), {}, "res").weak, false);
});

test("P092 · salt and sugar after excluding heat need an optional, allowed aromatic, not a success badge", () => {
  const mix = batch({ sal_kosher: 56, azucar_morena: 44 });
  const options = { recipeId: 110, heat: "indirecto", keepWeights: true, noHeat: true, priorities: ["dulce"] };
  assert.ok(review(mix, { dulce: 4 }, "cerdo", "indirecto").weak);
  for (const step of labSteps) for (const banned of [[], ["paprika_dulce"]]) {
    const result = designMix(catalog, mix, { dulce: 4 }, { ...options, step, banned });
    assert.deepEqual(result.mix, mix);
    const [proposal] = result.suggestions;
    assert.match(proposal.reason, /aroma/);
    assert.ok(!banned.includes(proposal.id) && proposal.next.amounts[proposal.id] >= 3);
    assert.equal(scores(proposal.next).picante, 0);
    assert.ok(fitsScale(proposal.next, step) && !review(proposal.next, { dulce: 4 }, "cerdo", "indirecto").weak);
  }
  const restricted = designMix(catalog, mix, { dulce: 5 }, { ...options, recipeId: undefined, onlySelected: true });
  assert.equal(restricted.reached, false);
  assert.deepEqual(restricted.suggestions, []);
});
