import test from "node:test";
import { matchesBase, recipeDraft } from "../static/lab-preset-editor.ts";
import { readLabIntent, recoverLabEditorDraft } from "../static/lab-formula.ts";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { QUICK_COOKS } from "../data/quick-cooks.ts";
import { labPresets, labPreset } from "../static/lab-presets.ts";
import { designMix, initialGoals, withinBlendLimits } from "../static/lab-design.ts";
import { culinaryReview } from "../static/lab-culinary.ts";
import { labGramTotal, sensoryAxes, validAmounts } from "../static/lab-formula.ts";
import { firstUse } from "../static/lab-kitchen.ts";
import { fitsScale, labSteps } from "../static/lab-scale.ts";
import { excludedIngredient } from "../static/lab-adjust.ts";
import { sensoryProfile } from "../static/lab-sensory.ts";

const dir = new URL("../data/ingredientes/", import.meta.url);
const catalog = readdirSync(dir).filter(f => f.endsWith(".json"))
  .map(f => JSON.parse(readFileSync(new URL(f, dir), "utf8")));
const byId = new Map(catalog.map(item => [item.id, item]));
const batch = ({ amounts }) => ({ ids: Object.keys(amounts), amounts });

test("each active recipe has one identifiable, compatible 100 g practice batch", () => {
  assert.equal(labPresets.length, 14);
  assert.equal(labPresets.length, QUICK_COOKS.length);
  assert.equal(new Set(labPresets.map(p => p.recipeId)).size, labPresets.length);
  assert.equal(new Set(labPresets.map(p => JSON.stringify(Object.entries(p.amounts).sort()))).size, labPresets.length);
  assert.equal(labPreset(), undefined);
  assert.equal(labPreset(-1), undefined);
  for (const cook of QUICK_COOKS) {
    const preset = labPreset(cook.recipeId);
    assert.ok(preset && preset.title && cook.label.startsWith(preset.title), cook.label);
    assert.ok(preset.profile.trim(), cook.label);
    assert.equal(preset.heat, cook.fire.method === "indirecto" ? "indirecto" : "directo");
    if (preset.heat === "directo") assert.ok(!preset.amounts.azucar_morena);
    const base = batch(preset);
    assert.ok(validAmounts(base.ids, base.amounts, "g"));
    assert.equal(labGramTotal(Object.values(base.amounts)), 100);
    for (const id of base.ids) {
      assert.ok(byId.get(id)?.compatibilidad[preset.food] >= 4, preset.title + ": " + id);
    }
    // A trial portion of raw boneless food, not the gross weight of the cut.
    const trial = firstUse(base, catalog, preset.food, 1000, false, 1, "camaron");
    assert.equal(trial.reason, "estimate", preset.title);
    assert.ok(trial.grams > 0 && trial.grams <= (preset.food === "mariscos" ? 5 : 10));
  }
});

test("both radars can tune each preset without modifying its reference or other goals", () => {
  for (const preset of labPresets) {
    const base = batch(preset);
    const reference = { ...base.amounts };
    const targets = initialGoals(catalog, base);
    const scores = mix => sensoryProfile(mix.ids.map(id => byId.get(id)), mix.amounts);
    const original = scores(base);
    for (const step of labSteps) {
      const opts = { step, heat: preset.heat, onlySelected: true, priorities: sensoryAxes.filter(k => targets[k] > 0) };
      const unchanged = designMix(catalog, base, targets, opts, preset.food);
      assert.deepEqual(unchanged.mix, base, preset.title);
      assert.equal(unchanged.note, undefined, preset.title);
      const adjustable = original.filter(({ axis, score }) => {
        const priorities = [...new Set([...opts.priorities, axis])];
        const [low, high] = [0, 5].map(level => {
          const goals = Object.freeze({ ...targets, [axis]: level });
          const { mix } = designMix(catalog, base, goals, { ...opts, priorities }, preset.food);
          assert.deepEqual(mix.ids, base.ids);
          assert.ok(fitsScale(mix, step));
          assert.equal(labGramTotal(Object.values(mix.amounts)), 100);
          return scores(mix).find(row => row.axis === axis).score;
        });
        // At a saturated endpoint the only visible direction is down.
        return low < score && (score < high || (score === 5 && high === 5));
      });
      assert.ok(adjustable.some(r => r.axis === "salado"), preset.title);
      assert.ok(adjustable.some(r => ["picante", "ahumado", "herbal", "citrico"].includes(r.axis)), preset.title);
      assert.deepEqual(base.amounts, reference);
    }
  }
});

test("restrictions also apply to suggestions made from recipe presets", () => {
  for (const preset of labPresets) {
    const base = batch(preset);
    const goals = { ...initialGoals(catalog, base), picante: 5, salado: 5 };
    for (const restriction of [{ noHeat: true }, { noSalt: true }, { banned: [base.ids[1]] }]) {
      const options = { ...restriction, heat: preset.heat, priorities: ["salado", "picante"] };
      const result = designMix(catalog, base, goals, options, preset.food);
      for (const mix of [result.mix, ...result.suggestions.map(s => s.next)]) {
        assert.ok(mix.ids.every(id => !excludedIngredient(byId.get(id), options)), preset.title);
      }
    }
  }
});

test("recipe drafts remember the reference, but restore the user's grams on reload", () => {
  const ids = new Set(byId.keys());
  for (const preset of labPresets) {
    const { draft, omitted } = recipeDraft(preset, catalog, {}, []);
    assert.deepEqual(omitted, []);
    assert.ok(matchesBase(draft.selection, batch(preset)));
    assert.deepEqual(draft.intent.priorities, []);
    const edited = structuredClone(draft);
    const [a, b] = edited.selection.ids;
    edited.selection.amounts[a] -= 1;
    edited.selection.amounts[b] += 1;
    const recovered = recoverLabEditorDraft(JSON.parse(JSON.stringify(edited)), ids);
    assert.equal(recovered.intent.recipeId, preset.recipeId);
    assert.deepEqual(recovered.intent.priorities, []);
    assert.deepEqual(recovered.selection, edited.selection);
    assert.ok(!matchesBase(recovered.selection, batch(preset)));
    assert.ok(matchesBase(draft.selection, batch(preset)));
  }
  assert.equal(readLabIntent({ recipeId: 9999 }, ids)?.recipeId, undefined);
});

test("loading and restoring presets preserve exclusions or decline an impossible batch", () => {
  const fish = labPreset(115);
  const { draft, omitted } = recipeDraft(fish, catalog, { noSalt: true, step: 0.1 }, []);
  assert.deepEqual(omitted, [byId.get("sal_kosher").nombre]);
  assert.equal(draft.intent.noSalt, true);
  assert.equal(draft.intent.step, 0.1);
  assert.ok(!draft.selection.ids.includes("sal_kosher"));
  assert.equal(labGramTotal(Object.values(draft.selection.amounts)), 100);
  assert.ok(fitsScale(draft.selection, 0.1));
  assert.match(recipeDraft(fish, catalog, { onlySelected: true }, []).error, /Solo mis ingredientes/);
  assert.match(recipeDraft(labPreset(107), catalog, { noHeat: true }, []).error, /Tu mezcla no cambió/);
});

test("an exclusion cannot load a weak or concentrated preset under another recipe's limits", () => {
  const prior = { recipeId: 115, food: "pescado", priorities: ["picante"], freeBase: true };
  for (const step of labSteps) {
    const restricted = { ...prior, step, banned: ["ajo_granulado"] };
    const selected = ["sal_kosher", "pimienta_negra"];
    const before = structuredClone(restricted);
    const brisket = recipeDraft(labPreset(107), catalog, restricted, selected);
    assert.match(brisket.error, /concentrada.*límites.*Tu mezcla no cambió/);
    assert.equal(brisket.draft, undefined);
    assert.deepEqual(restricted, before);
    assert.deepEqual(selected, ["sal_kosher", "pimienta_negra"]);
    const ribs = recipeDraft(labPreset(108), catalog, { ...prior, step, noHeat: true }, []);
    assert.match(ribs.error, /sal o azúcar.*Tu mezcla no cambió/);
    assert.equal(ribs.draft, undefined);
    const restrictedRibs = recipeDraft(labPreset(108), catalog, { ...prior, step, onlySelected: true },
      ["sal_kosher", "azucar_morena"]);
    assert.match(restrictedRibs.error, /Solo mis ingredientes.*Tu mezcla no cambió/);
  }
});

test("every accepted filtered preset is viable in the editor without inherited flavor priorities", () => {
  for (const preset of labPresets) for (const filter of [{ noHeat: true }, { noSalt: true },
    ...Object.keys(preset.amounts).map(id => ({ banned: [id] }))]) {
    const expected = recipeDraft(preset, catalog, filter, []);
    const actual = recipeDraft(preset, catalog, { ...filter, recipeId: 108, food: "cerdo",
      priorities: ["picante"], freeBase: true, keepWeights: true }, []);
    assert.deepEqual(actual, expected);
    if ("error" in actual) continue;
    const { selection, intent, heat } = actual.draft;
    assert.deepEqual(intent.priorities, []);
    assert.ok(withinBlendLimits(catalog, selection, intent.targets, intent));
    assert.ok(!culinaryReview(catalog, selection, intent.targets, [], preset.food, heat).weak);
    assert.ok(selection.ids.every(id => id in preset.amounts));
  }
});

test("tuning one recipe note does not drain the salt to chase an unreachable goal", () => {
  const axes = ["ahumado", "umami", "umami", "ahumado", "picante", "dulce", "herbal",
    "dulce", "citrico", "picante", "herbal", "herbal", "citrico", "citrico"];
  labPresets.forEach((preset, index) => {
    const { draft } = recipeDraft(preset, catalog, {}, []);
    const axis = axes[index];
    const tune = (selection, goals) => designMix(catalog, selection, { ...draft.intent.targets, ...goals },
      { ...draft.intent, heat: draft.heat, priorities: Object.keys(goals) }, preset.food);
    const first = tune(draft.selection, { [axis]: 5 }).mix;
    assert.ok(first.amounts.sal_kosher > 1, preset.title);
    assert.equal(labGramTotal(Object.values(first.amounts)), 100);
    assert.deepEqual(first.ids, draft.selection.ids);
    const sweet = tune(draft.selection, { dulce: 5 }).mix;
    const both = tune(sweet, { dulce: 5, ahumado: 5 });
    const smoke = mix => sensoryProfile(mix.ids.map(id => byId.get(id)), mix.amounts)
      .find(row => row.axis === "ahumado").score;
    assert.ok(smoke(both.mix) >= smoke(sweet), preset.title + ": adding a smoke goal lowered smoke");
    if (preset.recipeId === 108) {
      assert.equal(both.reached, true);
      assert.equal(smoke(both.mix), 5);
      assert.deepEqual(both.suggestions, []);
    } else {
      assert.ok(both.suggestions.length > 0, preset.title);
      assert.ok(both.suggestions[0].next.amounts.sal_kosher > 1, preset.title);
      assert.equal(labGramTotal(Object.values(both.suggestions[0].next.amounts)), 100);
    }
    const low = tune(draft.selection, { salado: 0 }).mix;
    assert.ok(low.amounts.sal_kosher < preset.amounts.sal_kosher, preset.title);
  });
});
