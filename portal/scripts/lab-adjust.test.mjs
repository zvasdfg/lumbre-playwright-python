import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { balanceLab, excludedIngredient } from "../static/lab-adjust.ts";
import { atLevel, balanceLevel, reachablePeak } from "../static/lab-levels.ts";
import { foods } from "../static/lab-bases.ts";
import { readLabIntent } from "../static/lab-formula.ts";
import { labGramTotal, sensoryAxes, validAmounts } from "../static/lab-formula.ts";
import { compareLabMixes, sensoryProfile } from "../static/lab-sensory.ts";

const dir = new URL("../data/ingredientes/", import.meta.url);
const catalog = readdirSync(dir).filter(name => name.endsWith(".json"))
  .map(name => JSON.parse(readFileSync(new URL(name, dir))));
const byId = new Map(catalog.map(row => [row.id, row]));
const mix = (amounts, typed) => ({ ids: Object.keys(amounts), amounts, typed });
const chicken = mix({ sal_kosher: 40, ajo_granulado: 30, paprika_ahumada: 30 },
  { sal_kosher: "40,00", ajo_granulado: "30.00", paprika_ahumada: "30" });
const beef = mix({ sal_kosher: 40, pimienta_negra: 15, paprika_ahumada: 30, cascara_limon: 15 });
const balance = (selection, axis, target, options) => balanceLab(catalog, selection, axis, target, options);
const score = (selection, axis) => sensoryProfile(selection.ids.map(id => byId.get(id)), selection.amounts)
  .find(row => row.axis === axis).score;

test("each practice tray reaches level 5 on all axes, with and without yeast, at each precision", () => {
  for (const food of foods) for (const step of [1, .1, .01]) for (const banned of [[], ["levadura_nutricional"]]) {
    const base = mix(food.amounts);
    const options = { step, banned };
    for (const axis of sensoryAxes) {
      const peak = reachablePeak(catalog, base, axis, options);
      const start = score(base, axis);
      const pivot = { score: start, level: balanceLevel(start, peak, { score: 0, level: 0 }) };
      const result = atLevel(catalog, base, axis, 5, peak, options, pivot);
      assert.equal(result.level, 5, food.value + ":" + axis);
      assert.equal(result.limited, false);
      assert.equal(score(result.next, axis), peak);
      assert.equal(labGramTotal(Object.values(result.next.amounts)), 100);
      assert.equal(result.next.ids.some(id => banned.includes(id)), false);
      assert.ok(result.next.ids.every(id => Number.isInteger(Math.round(result.next.amounts[id] * 100) / (step * 100))));
    }
  }
});

test("a lock changes remaining travel, not resting position or direction; zero is not a false 5", () => {
  const axis = "umami";
  const base = mix(foods.find(f => f.value === "pollo").amounts);
  const initial = reachablePeak(catalog, base, axis, {});
  const start = score(base, axis);
  const pivot = { score: start, level: balanceLevel(start, initial, { score: 0, level: 0 }) };
  const options = { locked: { salado: score(base, "salado") }, banned: ["levadura_nutricional"] };
  const peak = reachablePeak(catalog, base, axis, options);
  assert.ok(peak < initial);
  assert.equal(balanceLevel(start, peak, pivot), pivot.level);
  assert.equal(atLevel(catalog, base, axis, pivot.level, peak, options, pivot).next, base);
  const top = atLevel(catalog, base, axis, 5, peak, options, pivot);
  assert.equal(top.level, 5);
  assert.equal(score(top.next, "salado"), options.locked.salado);
  assert.ok(top.next.ids.includes("shiitake_seco"));
  assert.equal(balanceLevel(0, 0, pivot), 0);
  assert.equal(atLevel(catalog, base, axis, 5, 0, options, pivot), null);
  for (let tick = 1; tick < 500; tick++) {
    assert.ok(balanceLevel(tick / 100, 5, pivot) >= balanceLevel((tick - 1) / 100, 5, pivot));
  }
});

test("the saved veto is allowed without a goal; saved control levels only accept valid axes and scores", () => {
  const banned = ["levadura_nutricional"];
  const ids = new Set(byId.keys());
  assert.deepEqual(readLabIntent({ banned: [...banned, ...banned, "unknown"] }, ids), { banned });
  assert.deepEqual(readLabIntent({ step: .01, banned }, ids), { step: .01, banned });
  assert.equal(readLabIntent({ step: .001 }, ids), undefined);
  const point = { score: 1.99, level: 5 };
  assert.deepEqual(readLabIntent({ axis: "umami", banned, levels: {
    umami: point, unsafe: point, dulce: { score: 0, level: 5 }, salado: { score: 1, level: 90 },
  } }, ids), { axis: "umami", banned, levels: { umami: point } });
});

function checkProposal(base, axis, target, options = {}) {
  const { next, achieved, limited, reason } = balance(base, axis, target, options);
  assert.ok(validAmounts(next.ids, next.amounts, "g"));
  assert.equal(labGramTotal(Object.values(next.amounts)), 100);
  const scale = 1 / (options.step ?? 1);
  for (const id of next.ids) {
    assert.equal(Math.round(next.amounts[id] * scale) / scale, next.amounts[id]);
    assert.equal(excludedIngredient(byId.get(id), options), false);
  }
  for (const [key, expected] of Object.entries(options.locked ?? {})) assert.equal(score(next, key), expected);
  if (options.onlySelected) assert.deepEqual(next.ids, base.ids);
  assert.deepEqual(next.ids.slice(0, base.ids.length), base.ids);
  assert.ok(next.ids.length <= base.ids.length + 1);
  const comparison = compareLabMixes(catalog, base.amounts, next.amounts);
  assert.equal(comparison.total.delta, 0);
  const row = comparison.profile.find(row => row.axis === axis);
  assert.equal(achieved, row.b);
  assert.equal(limited, achieved !== target);
  assert.equal(Boolean(reason), limited);
  assert.ok(Math.abs(target - achieved) <= Math.abs(target - row.a) + 1e-9);
  for (const { id, a, b } of comparison.weights) {
    assert.ok(b >= a / 2, id);
    const item = byId.get(id);
    if (axis !== "salado" || target <= row.a) {
      if (item.familia === "Sal" || item.perfil_sensorial.salado > 0) assert.ok(b <= a, id);
    }
    if (axis !== "picante" || target <= row.a) {
      if (item.perfil_sensorial.picante >= 3) assert.ok(b <= a, id);
    }
  }
  return { next, achieved };
}

test("dragging is reversible and preserves typed inputs for untouched ingredients", () => {
  const before = structuredClone(chicken);
  const up = balance(chicken, "ahumado", 1.28);
  assert.deepEqual(up.next.amounts, { sal_kosher: 40, ajo_granulado: 28, paprika_ahumada: 32 });
  assert.deepEqual(up.next.typed, { sal_kosher: "40,00" });
  assert.equal(up.achieved, 1.28);
  assert.equal(up.limited, false);
  assert.equal(up.reason, undefined);
  balance(chicken, "ahumado", 5);
  assert.deepEqual(balance(chicken, "ahumado", 1.28), up);
  assert.deepEqual(balanceLab([...catalog].reverse(), chicken, "ahumado", 1.28), up);
  assert.deepEqual(balance(chicken, "ahumado", 1.2), { next: before, achieved: 1.2, limited: false });
  assert.deepEqual(chicken, before);
});

test("all ten bars move both ways, track reachable targets and stop at realistic bounds", () => {
  assert.equal(sensoryAxes.length, 10);
  for (const axis of sensoryAxes) {
    const start = score(beef, axis);
    for (const direction of [-1, 1]) {
      const target = Math.round((start + direction * .1) * 100) / 100;
      assert.equal(checkProposal(beef, axis, target, { step: .01 }).achieved, target, axis);
      const edge = direction > 0 ? 5 : 0;
      const { achieved } = checkProposal(beef, axis, edge);
      assert.ok(direction * (achieved - start) > 0 && achieved !== edge, axis);
    }
  }
});

test("fixed-base drags are monotone across 100 g trays, scale precisions and coupled limits", () => {
  for (const [base, options] of [
    [beef, { step: 1 }], [chicken, { step: .1, locked: { picante: score(chicken, "picante") } }],
    [mix({ ajo_granulado: .01, cebolla_granulada: .03, paprika_ahumada: 99.96 }), { step: .01 }],
    [mix({ sal_kosher: 40, sal_colima: 20, semilla_apio: 5, pimienta_negra: 12, chile_arbol: 8, ajo_granulado: 15 }), {}],
  ]) {
    for (const axis of sensoryAxes) {
      let previous = -1;
      for (let tick = 0; tick <= 500; tick += base === beef ? 1 : 5) {
        const { achieved } = checkProposal(base, axis, tick / 100, options);
        assert.ok(achieved >= previous, axis + " at tick " + tick);
        previous = achieved;
      }
    }
  }
});

test("a missing note can introduce only one accent, unless only owned ingredients are enabled", () => {
  const full = mix({ sal_kosher: 65, chile_arbol: 35 });
  const citrus = checkProposal(full, "citrico", .5);
  assert.deepEqual(citrus.next.ids, [...full.ids, "cascara_limon"]);
  assert.equal(citrus.next.amounts.cascara_limon, 10);
  assert.equal(citrus.achieved, .5);
  const milder = checkProposal(full, "picante", 0);
  assert.equal(milder.next.amounts.sal_kosher, 65);
  assert.ok(milder.next.amounts.chile_arbol < 35);
  const unsalted = mix({ ajo_granulado: 60, paprika_dulce: 40 });
  assert.equal(checkProposal(unsalted, "salado", 1).next.amounts.sal_kosher, 20);
  assert.equal(checkProposal(unsalted, "ahumado", 1).next.amounts.paprika_ahumada, 25);
  const unavailable = balance(unsalted, "ahumado", 1, { onlySelected: true });
  assert.deepEqual(unavailable.next, unsalted);
  assert.match(unavailable.reason, /ingredientes.*añadir/);
});

test("salt and heat exclusions use the complete catalog profile, including non-obvious sources", () => {
  assert.equal(excludedIngredient(byId.get("semilla_apio"), { noSalt: true }), true);
  assert.equal(excludedIngredient(byId.get("sal_kosher"), { noSalt: true }), true);
  assert.equal(excludedIngredient(byId.get("ajo_granulado"), { noHeat: true }), true);
  assert.equal(excludedIngredient(byId.get("paprika_dulce"), { noHeat: true }), false);
  const base = mix({ paprika_dulce: 37, azucar_morena: 23, cascara_limon: 20, shiitake_seco: 20 });
  const options = { noSalt: true, noHeat: true };
  for (const axis of ["salado", "picante"]) {
    const result = balance(base, axis, 2, options);
    assert.equal(result.limited, true);
    assert.deepEqual(result.next, base);
    assert.match(result.reason, /sin sal|sin picante/);
  }
  for (const onlySelected of [true, false]) {
    for (const step of [1, .1, .01]) {
      const locked = { citrico: score(base, "citrico"), amargo: score(base, "amargo") };
      for (const axis of sensoryAxes) {
        for (const target of [0, 1.23, 5]) {
          checkProposal(base, axis, target, { ...options, step, onlySelected, locked });
        }
      }
    }
  }
  assert.equal(balance(chicken, "citrico", 4, options), null);
});

test("individual exclusions cover current ingredients, suggested accents and alternatives", () => {
  const yeast = "levadura_nutricional";
  const mushroom = "shiitake_seco";
  const base = mix({ sal_kosher: 50, ajo_granulado: 30, paprika_ahumada: 20 });
  const original = structuredClone(base);
  assert.ok(balance(base, "umami", 5).next.ids.includes(yeast));
  const banned = [yeast];
  assert.ok(excludedIngredient(byId.get(yeast), { banned }));
  assert.equal(excludedIngredient(byId.get(mushroom), { banned }), false);
  for (const step of [1, .1, .01]) {
    const alternative = checkProposal(base, "umami", 5, { step, banned });
    assert.ok(alternative.next.ids.includes(mushroom));
    assert.equal(alternative.next.amounts[yeast], undefined);
    const neither = checkProposal(base, "umami", 5, { step, banned: [yeast, mushroom] });
    assert.deepEqual(neither.next.ids, base.ids);
    assert.equal(balance(alternative.next, "umami", 1, { step, banned: [mushroom] }), null);
  }
  assert.deepEqual(banned, [yeast]);
  assert.deepEqual(base, original);
  assert.deepEqual(balance(base, "umami", 5, { banned: [] }), balance(base, "umami", 5));
});

test("individual exclusions combine with locks and filters on all axes, including softeners", () => {
  const base = mix({ azucar_morena: 35, perejil_seco: 30, cascara_limon: 20, shiitake_seco: 15 });
  const banned = ["levadura_nutricional", "paprika_dulce", "tomillo", "cacao_puro"];
  for (const axis of sensoryAxes) {
    for (const target of [0, 5]) {
      for (const onlySelected of [false, true]) {
        checkProposal(base, axis, target, {
          banned, noHeat: true, noSalt: true, onlySelected, locked: { citrico: score(base, "citrico") },
        });
      }
    }
  }
});

test("a locked trait is compensated exactly, including when a direct swap cannot do it", () => {
  const locked = { picante: score(chicken, "picante") };
  const proposal = checkProposal(chicken, "ahumado", 2, { locked, onlySelected: true });
  assert.equal(proposal.achieved, 2);
  assert.deepEqual(proposal.next.amounts, { sal_kosher: 30, ajo_granulado: 20, paprika_ahumada: 50 });
  const pair = { amargo: score(beef, "amargo"), umami: score(beef, "umami") };
  const next = checkProposal(beef, "ahumado", 1.53, { locked: pair, onlySelected: true });
  assert.equal(next.achieved, 1.53);
  assert.ok(beef.ids.every(id => beef.amounts[id] !== next.next.amounts[id]));
  const options = { locked: { ...locked, salado: score(chicken, "salado") }, onlySelected: true };
  for (const axis of ["picante", "ahumado"]) {
    const fixed = balance(chicken, axis, 3, options);
    assert.equal(fixed.limited, true);
    assert.match(fixed.reason, /fijo/);
    assert.deepEqual(fixed.next, chicken);
  }
  const stale = balance(chicken, "dulce", 3, { locked: { salado: 1 } });
  assert.deepEqual(stale.next, chicken);
  assert.match(stale.reason, /fijar/);
});

test("repeated adjustments on fractional batches preserve the original locks without cumulative drift", () => {
  let base = mix({ sal_kosher: 40.11, pimienta_negra: 15.31, paprika_ahumada: 29.78, cascara_limon: 14.8 });
  const locked = { salado: score(base, "salado"), picante: score(base, "picante") };
  for (let i = 0; i < 18; i++) {
    const axis = sensoryAxes[i % sensoryAxes.length];
    const result = checkProposal(base, axis, (17 * i % 49) / 10, { step: .01, locked });
    base = result.next;
  }
});

test("splitting salt or strong heat across several ingredients cannot defeat the cap", () => {
  const salty = mix({ sal_colima: 30, sal_kosher: 45, ajo_granulado: 25 });
  const { next: salt } = checkProposal(salty, "salado", 5);
  assert.equal(salt.amounts.sal_colima + salt.amounts.sal_kosher, 80);
  const hot = mix({ chile_arbol: 12, chile_morita: 10, paprika_dulce: 78 });
  const { next: pepper } = checkProposal(hot, "picante", 5);
  assert.equal(pepper.amounts.chile_arbol + pepper.amounts.chile_morita, 25);
});

test("at 12 ingredients, redistribute within the tray or explain why no change is possible", () => {
  const items = catalog.filter(item => item.perfil_sensorial.citrico === 0).slice(0, 12);
  const base = mix(Object.fromEntries(items.map((item, i) => [item.id, i === 0 ? 12 : 8])));
  const locked = balance(base, "citrico", 2);
  assert.match(locked.reason, /12 ingredientes/);
  assert.equal(locked.limited, true);
  assert.deepEqual(locked.next, base);
  const smoke = checkProposal(base, "ahumado", 4);
  assert.deepEqual(smoke.next.ids, base.ids);
  assert.ok(smoke.achieved > score(base, "ahumado"));
});

test("a coarse scale reports the shortfall; a finer one can reach the target", () => {
  const coarse = balance(chicken, "salado", 2.01, { step: 1 });
  assert.equal(coarse.limited, true);
  assert.match(coarse.reason, /pasos de 1 g/);
  assert.deepEqual(coarse.next, chicken);
  for (const step of [.1, .01]) assert.equal(checkProposal(chicken, "salado", 2.01, { step }).achieved, 2.01);
});

test("reject invalid raw inputs, missing data, off-step amounts, invalid options and non-100 g batches", () => {
  for (const selection of [
    mix({}), mix({ sal_kosher: 100 }), mix({ sal_kosher: 1, unknown: 99 }),
    ...[NaN, Infinity, .001, 0, -1, 98.99, 99.01, 149].map(grams => mix({ sal_kosher: 1, ajo_granulado: grams })),
    mix({ sal_kosher: 50.1, ajo_granulado: 49.9 }),
    mix({ sal_kosher: 1, ajo_granulado: 99 }, { ajo_granulado: "99," }),
    { ids: ["sal_kosher", "sal_kosher"], amounts: { sal_kosher: 1, ajo_granulado: 99 } },
  ]) assert.equal(balance(selection, "ahumado", 1), null);
  for (const target of [-.01, 5.01, NaN, Infinity]) assert.equal(balance(chicken, "citrico", target), null);
  assert.equal(balance(chicken, "otro", 3), null);
  for (const options of [{ step: .001 }, { step: 0 }, { step: NaN }, { locked: { raro: 2 } }, { locked: { dulce: Infinity } },
    { banned: "sal_kosher" }, { banned: [123] }, { banned: null }]) {
    assert.equal(balance(chicken, "dulce", 3, options), null);
  }
  for (const key of ["ahumado", "salado", "picante"]) {
    const missing = catalog.map(item => item.id === "ajo_granulado"
      ? { ...item, perfil_sensorial: { ...item.perfil_sensorial, [key]: null } } : item);
    assert.equal(balanceLab(missing, chicken, "ahumado", 3), null);
  }
});
