import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { compareLabMixes, describeIntent, sensoryAxes, sensoryProfile, tastingGuide } from "../static/lab-sensory.ts";
import { readLabIntent, recoverLabEditorDraft, weightedProfile } from "../static/lab-formula.ts";

const dir = new URL("../data/ingredientes/", import.meta.url);
const catalog = readdirSync(dir).filter(name => name.endsWith(".json"))
  .map(name => JSON.parse(readFileSync(new URL(name, dir))));
const selected = amounts => catalog.filter(item => Object.hasOwn(amounts, item.id));
const sweet = { sal_kosher: 3.5, paprika_dulce: 1.5 };
const smoky = { sal_kosher: 3.5, paprika_ahumada: 1.5 };

test("guided intent distinguishes concentration from adding salt or chile", () => {
  const before = { sal_kosher: 3, comino: 1, cascara_limon: 1 };
  const citrus = describeIntent(catalog, { ...before, cascara_limon: 2 }, { axis: "citrico", before });
  assert.match(citrus.summary, /Cítrico · 1.4 → 2\/5/);
  assert.match(citrus.detail, /Cáscara de limón: de 20 % a 33.33 %/);
  assert.match(citrus.detail, /Sal: de 60 % a 50 %/);
  const spicy = { pimienta_negra: 1, chile_morita: .5 };
  const lessSalt = describeIntent(catalog, spicy, { axis: "picante", before: { ...spicy, sal_kosher: 3 } });
  assert.match(lessSalt.summary, /Picante · 1.33 → 4\/5/);
  assert.match(lessSalt.detail, /sin cambiar sus gramos/);
  assert.match(lessSalt.detail, /Sal: de 66.67 % a 0 %/);
  const noSmoke = describeIntent(catalog, sweet, { axis: "ahumado", before: smoky });
  assert.match(noSmoke.summary, /1.2 → 0\/5/);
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

test("the ten catalog traits are weighted by grams, preserving the five taste axes", () => {
  assert.deepEqual(sensoryAxes, ["salado", "dulce", "acido", "amargo", "umami",
    "picante", "ahumado", "herbal", "citrico", "terroso"]);
  for (const [i, item] of catalog.entries()) {
    const other = catalog[(i + 1) % catalog.length];
    const amounts = { [item.id]: 1, [other.id]: 3 };
    const profile = sensoryProfile([item, other], amounts);
    for (const { axis, value } of profile) {
      const a = item.perfil_sensorial[axis], b = other.perfil_sensorial[axis];
      assert.equal(value, a === null || b === null ? null : (a + 3 * b) / 4, item.id + "/" + axis);
    }
    assert.deepEqual(profile.slice(0, 5).map(({ axis, value, coverage }) => ({ axis, value, coverage })),
      weightedProfile([item, other], amounts));
  }
});

test("equal-weight paprika swap reveals smoke, heat and herb differences, not a change in taste", () => {
  const { weights, total, profile, summary } = compareLabMixes(catalog, sweet, smoky);
  assert.deepEqual(total, { a: 5, b: 5, delta: 0 });
  assert.deepEqual(Object.fromEntries(weights.map(row => [row.id, row.delta])),
    { sal_kosher: 0, paprika_dulce: -1.5, paprika_ahumada: 1.5 });
  assert.deepEqual(profile.filter(row => row.delta !== 0).map(row => [row.axis, row.delta]),
    [["picante", .3], ["ahumado", 1.2], ["herbal", -.3]]);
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
  const boundary = { sal_kosher: 20.1, paprika_dulce: 79.9 };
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
