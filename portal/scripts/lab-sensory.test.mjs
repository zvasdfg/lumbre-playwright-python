import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { compareLabMixes, describeIntent, sensoryAxes, sensoryProfile, tastingGuide } from "../static/lab-sensory.ts";
import { readLabIntent, recoverLabEditorDraft, weightedProfile } from "../static/lab-formula.ts";
import { intensity, potency, targetLoad } from "../static/lab-intensity.ts";

const dir = new URL("../data/ingredientes/", import.meta.url);
const catalog = readdirSync(dir).filter(name => name.endsWith(".json"))
  .map(name => JSON.parse(readFileSync(new URL(name, dir))));
const selected = amounts => catalog.filter(item => Object.hasOwn(amounts, item.id));
const score = (amounts, axis) => sensoryProfile(selected(amounts), amounts).find(row => row.axis === axis).score;
const sweet = { sal_kosher: 3.5, paprika_dulce: 1.5 };
const smoky = { sal_kosher: 3.5, paprika_ahumada: 1.5 };

test("guided intent distinguishes concentration from adding salt or chile", () => {
  const before = { sal_kosher: 3, comino: 1, cascara_limon: 1 };
  const citrus = describeIntent(catalog, { ...before, cascara_limon: 2 }, { axis: "citrico", before });
  assert.equal(citrus.summary, "Cítrico · 3.92 → 5/5");
  assert.match(citrus.detail, /Cáscara de limón: de 20 % a 33.33 %/);
  assert.match(citrus.detail, /Sal: de 60 % a 50 %/);
  const spicy = { pimienta_negra: 1, chile_morita: .5 };
  const lessSalt = describeIntent(catalog, spicy, { axis: "picante", before: { ...spicy, sal_kosher: 6 } });
  assert.equal(lessSalt.summary, "Picante · 4.18 → 5/5");
  assert.match(lessSalt.detail, /sin cambiar sus gramos/);
  assert.match(lessSalt.detail, /Sal: de 80 % a 0 %/);
  const saturated = describeIntent(catalog, spicy, { axis: "picante", before: { ...spicy, sal_kosher: 3 } });
  assert.equal(saturated.summary, "Picante · 5/5");
  assert.equal(saturated.changed, true);
  assert.doesNotMatch(saturated.detail, /sube|baja/);
  const noSmoke = describeIntent(catalog, sweet, { axis: "ahumado", before: smoky });
  assert.equal(noSmoke.summary, "Ahumado · 5 → 0/5");
  assert.match(noSmoke.detail, /Ya no se refleja la nota ahumada/);
  const proportional = describeIntent(catalog, { sal_kosher: 7, paprika_ahumada: 3 }, { axis: "ahumado", before: smoky });
  assert.match(proportional.detail, /se mantiene/);
  assert.doesNotMatch(proportional.summary, /→/);
});

test("a focus survives rename and draft recovery, but corrupt context never invalidates a usable selection", () => {
  const ids = new Set(catalog.map(item => item.id));
  const intent = { axis: "ahumado", before: smoky, changedAxis: "salado" };
  const draft = { title: "Sin pistas en el título", heat: "directo", intent, selection: { ids: Object.keys(smoky), amounts: smoky } };
  assert.deepEqual(recoverLabEditorDraft(draft, ids).intent, intent);
  assert.equal(recoverLabEditorDraft({ ...draft, intent: { axis: "__proto__" } }, ids).intent, undefined);
  assert.deepEqual(readLabIntent({ ...intent, before: { ...smoky, unknown: 1 } }, ids), { axis: "ahumado" });
  assert.deepEqual(readLabIntent({ ...intent, before: [] }, ids), { axis: "ahumado" });
  assert.equal(describeIntent(catalog, smoky, undefined), undefined);
});

test("legacy gram averages stay available; all ten index axes account for potency, mass and coverage", () => {
  assert.deepEqual(sensoryAxes, ["salado", "dulce", "acido", "amargo", "umami",
    "picante", "ahumado", "herbal", "citrico", "terroso"]);
  for (const [i, item] of catalog.entries()) {
    const other = catalog[(i + 1) % catalog.length];
    const amounts = { [item.id]: 1, [other.id]: 3 };
    const pair = [item, other];
    const legacy = weightedProfile(pair, amounts, sensoryAxes);
    for (const { axis, value } of legacy) {
      const a = item.perfil_sensorial[axis], b = other.perfil_sensorial[axis];
      assert.equal(value, a === null || b === null ? null : (a + 3 * b) / 4, item.id + "/" + axis);
    }
    assert.deepEqual(legacy.slice(0, 5), weightedProfile(pair, amounts));
    const profile = sensoryProfile(pair, amounts);
    assert.deepEqual(profile.map(row => row.axis), sensoryAxes);
    const load = axis => potency(item, axis) + 3 * potency(other, axis);
    for (const [j, { axis, value, coverage }] of profile.entries()) {
      assert.equal(coverage, legacy[j].coverage);
      if (coverage < 1) {
        assert.equal(value, null);
        continue;
      }
      const mask = axis === "amargo" ? .1 * load("salado") + .08 * load("dulce") : 0;
      const expected = Math.min(5, 15 * load(axis) / (2 * (4 + mask) + load(axis)));
      assert.ok(Number.isFinite(value) && Math.abs(value - expected) < 1e-12, item.id + "/" + axis);
    }
  }
});

test("at equal mass, chile de árbol, pepper and smoked paprika do not give the same heat", () => {
  const heat = id => score({ [id]: 4, sal_kosher: 96 }, "picante");
  assert.deepEqual(["chile_arbol", "pimienta_negra", "paprika_ahumada"].map(heat), [3, .81, .02]);
  assert.equal(score({ pimienta_negra: 17.5, sal_kosher: 82.5 }, "picante"), 3);
});

test("sugar is a stronger sweetener than cinnamon; smoked paprika gives more smoke than coffee", () => {
  const sweetness = id => score({ [id]: 12.5, sal_kosher: 87.5 }, "dulce");
  const smoke = id => score({ [id]: 13, sal_kosher: 87 }, "ahumado");
  assert.deepEqual(["azucar_morena", "canela_cassia"].map(sweetness), [3, .93]);
  assert.deepEqual(["paprika_ahumada", "cafe_molido"].map(smoke), [3, .67]);
});

test("fixed anchors permit independent maxima; the inverse covers every slider step without inflating weak notes", () => {
  assert.deepEqual([0, .5, 1, 1.5, 100].map(intensity), [0, 3, 5, 5, 5]);
  for (let step = 0; step <= 50; step++) {
    const target = step / 10;
    assert.ok(Math.abs(intensity(targetLoad(target)) - target) < 1e-12);
    if (step) assert.ok(targetLoad(target) > targetLoad(target - .1));
  }
  const pair = { sal_kosher: 50, paprika_ahumada: 26, pimienta_negra: 24 };
  assert.deepEqual(["salado", "ahumado", "acido"].map(axis => score(pair, axis)), [5, 5, 0]);
  assert.equal(score({ sal_kosher: 25, paprika_dulce: 75 }, "salado"), 3);
  assert.equal(score({ cascara_limon: 15, sal_kosher: 85 }, "citrico"), 3);
  assert.equal(score({ porcini_seco: 15, sal_kosher: 85 }, "umami"), 3);
  assert.equal(score({ sal_kosher: 100 }, "terroso"), .4);
  assert.equal(score(pair, "terroso"), 1.36);
});

test("salt and sweetness mask bitterness without changing the coffee mass or dampening its acidity", () => {
  // A zero-signal control keeps concentration constant without adding a second source of bitterness.
  const neutral = { id: "neutral", familia: "control", perfil_sensorial: Object.fromEntries(sensoryAxes.map(k => [k, 0])) };
  const items = [...selected({ cafe_molido: 1, sal_kosher: 1, azucar_morena: 1 }), neutral];
  const sample = (salt, sugar) => {
    const amounts = { cafe_molido: 11, sal_kosher: salt, azucar_morena: sugar, neutral: 89 - salt - sugar };
    return Object.fromEntries(sensoryProfile(items, amounts).map(row => [row.axis, row.value]));
  };
  const plain = sample(0, 0), salty = sample(25, 0), sweetened = sample(0, 12.5), combined = sample(25, 12.5);
  assert.ok(plain.amargo > salty.amargo && salty.amargo > combined.amargo && combined.amargo > 0);
  assert.ok(plain.amargo > sweetened.amargo && sweetened.amargo > combined.amargo);
  for (const result of [salty, sweetened, combined]) assert.equal(result.acido, plain.acido);
});

test("equal-weight paprika swap distinguishes sweetness, smoke, heat and herbs without changing the salt", () => {
  const { weights, total, profile, summary } = compareLabMixes(catalog, sweet, smoky);
  assert.deepEqual(total, { a: 5, b: 5, delta: 0 });
  assert.deepEqual(Object.fromEntries(weights.map(row => [row.id, row.delta])),
    { sal_kosher: 0, paprika_dulce: -1.5, paprika_ahumada: 1.5 });
  assert.deepEqual(profile.filter(row => row.delta !== 0).map(row => [row.axis, row.delta]),
    [["dulce", -.45], ["picante", .12], ["ahumado", 5], ["herbal", -.12]]);
  assert.match(summary, /ahumada sube/);
  assert.match(compareLabMixes(catalog, smoky, sweet).summary, /ahumada baja/);
  const equal = { sal_kosher: 2, paprika_ahumada: 2 };
  assert.match(tastingGuide(sensoryProfile(selected(equal), equal)), /lo salado y la nota ahumada/);
});

test("different batch weights preserve proportions; changes use B minus A and keep legacy precision", () => {
  const a = { sal_kosher: .1, paprika_dulce: .2 }, b = { sal_kosher: .3, paprika_dulce: .6 };
  const { weights, profile, total } = compareLabMixes(catalog, a, b);
  assert.deepEqual(total, { a: .3, b: .9, delta: .6 });
  assert.equal(weights.find(row => row.id === "sal_kosher").delta, .2);
  assert.ok(profile.every(row => row.delta === 0));
  const legacy = compareLabMixes(catalog, { ...a, sal_kosher: .001 }, a);
  assert.equal(legacy.total.delta, .099);
  assert.ok(legacy.profile.every(row => Math.abs(row.delta - (row.b - row.a)) < 1e-10));
  const original = { sal_kosher: 20.1, paprika_dulce: 79.9 };
  assert.equal(weightedProfile(selected(original), original)[0].value, 1.005);
  assert.equal(score(original, "salado"), 2.51);
  // 6.7/93.3 is exactly 1.005 on the new salt curve; retain half-up rounding.
  const boundary = { sal_kosher: 6.7, paprika_dulce: 86.6 };
  const taste = sensoryProfile(selected(boundary), boundary).find(row => row.axis === "salado");
  assert.equal(taste.score, 1.01);
  assert.equal(compareLabMixes(catalog, boundary, a).profile.find(row => row.axis === "salado").a, taste.score);
});

test("incomplete catalog scores stay unknown and invalid sheets cannot be compared", () => {
  const incomplete = selected(smoky).map(item => item.id === "sal_kosher"
    ? { ...item, perfil_sensorial: { ...item.perfil_sensorial, ahumado: null } } : item);
  const mixed = compareLabMixes(incomplete, { ...smoky, sal_kosher: .0001 }, smoky);
  const smoke = mixed.profile.find(row => row.axis === "ahumado");
  assert.deepEqual([smoke.a, smoke.b, smoke.delta], [null, null, null]);
  assert.doesNotMatch(tastingGuide(sensoryProfile(incomplete, smoky)), /ahumada/);
  for (const invalid of [{}, { ...sweet, sal_kosher: NaN }, { ...sweet, unknown: 1 },
    { ...sweet, sal_kosher: -1 }, { ...sweet, sal_kosher: 200 }]) {
    assert.equal(compareLabMixes(catalog, sweet, invalid), null);
  }
});
