import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  LAB_BATCH_MAX_GRAMS, validStoredAmounts, styles, toggleLabSelection, weightedProfile,
  relativeProfile, validAmounts, formulaSignature, normalizeLabSearch, createLabSearch,
  labStarterPreview, dominantTraits, recoverLabEditorDraft, parseLabGrams, labGramTotal,
} from "../static/lab-formula.ts";
import { familyLabel } from "../static/ingredient-family-presentation.ts";
import { ingredientSimilarity, productionMatches } from "../static/lab-product-matches.ts";
import "./lab-sensory.test.mjs";
import "./lab-adjust.test.mjs";
import "./lab-scale.test.mjs";
import "./lab-kitchen.test.mjs";
import { editorKey, libraryKey, openLabStorage, readTastings } from "../static/lab-storage.ts";
import { productionProducts } from "../data/production-products.ts";

function memoryStore() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
}

test("a stale laboratory tab never overwrites newer work in another tab", () => {
  const host = { localStorage: memoryStore(), sessionStorage: memoryStore() };
  const a = openLabStorage(host), b = openLabStorage(host);
  a.write(editorKey, "newer");
  assert.throws(() => b.write(editorKey, "older"), /Otra pestaña/);
  assert.equal(host.localStorage.getItem(editorKey), "newer");
  b.write(libraryKey, "notes");
  assert.throws(() => a.write(libraryKey, "stale"));
  assert.equal(openLabStorage(host).read(libraryKey), "notes");
});

test("a partial migration leaves the original session available for recovery", () => {
  const local = memoryStore(), sessionStorage = memoryStore();
  sessionStorage.setItem(libraryKey, "saved");
  sessionStorage.setItem(editorKey, "draft");
  const localStorage = { ...local, setItem(key, value) {
    if (key === editorKey) throw new Error("Quota");
    local.setItem(key, value);
  } };
  const fallback = openLabStorage({ localStorage, sessionStorage });
  assert.equal(fallback.scope, "session");
  assert.equal(fallback.read(libraryKey), "saved");
  assert.equal(fallback.read(editorKey), "draft");
  fallback.write(libraryKey, "saved during fallback");
  const recovered = openLabStorage({ localStorage: local, sessionStorage });
  assert.equal(recovered.read(libraryKey), "saved during fallback");
  assert.equal(recovered.read(editorKey), "draft");
});

test("journal keeps valid entries without trusting malformed browser data", () => {
  const row = { when: "2026-12-16T00:00:00Z", food: "Papas", notes: "Me gustó", repeat: "Sí" };
  assert.deepEqual(readTastings([null, {}, row, { ...row, repeat: 1 }, { ...row, notes: [] }]), [row]);
  assert.equal(readTastings(Array(24).fill(row)).length, 20);
});

test('MATRIX-002 every ingredient pair: weighted tastes, order independence and normalization', () => {
  const catalog = readdirSync(new URL('../data/ingredientes/', import.meta.url))
    .filter(file=>file.endsWith('.json')).map(file=>ingredient(file.slice(0,-5)));
  let checked=0;
  for(let a=0;a<catalog.length;a++) for(let b=a+1;b<catalog.length;b++) {
    const items=[catalog[a],catalog[b]], amounts={[items[0].id]:50,[items[1].id]:100};
    const rows=weightedProfile(items,amounts);
    assert.deepEqual(rows,weightedProfile([...items].reverse(),amounts));
    for(const row of rows) {
      const values=items.map(item=>item.perfil_sensorial[row.axis]);
      if(values.every(v=>typeof v==='number')) {
        assert.ok(Math.abs(row.value-(values[0]+2*values[1])/3)<1e-10,`${items.map(i=>i.id)} ${row.axis}`);
      } else assert.equal(row.value,null);
    }
    const relative=relativeProfile(rows).filter(row=>row.value!==null).map(row=>row.value);
    assert.ok(relative.every(v=>v>=0&&v<=1));
    if(relative.some(v=>v>0)) assert.equal(Math.max(...relative),1);
    checked++;
  }
  assert.equal(checked,catalog.length*(catalog.length-1)/2);
  console.log(`MATRIX-002: ${catalog.length} ingredients; ${checked} pairs; five axes each`);
});

test("production recommendation includes exact 80 percent but excludes lower scores", () => {
  const ids = productionProducts[3].details.components.map(item => item.id);
  assert.equal(ingredientSimilarity(["a", "b", "c", "d"], ["a", "b", "c", "d", "e"]).score, .8);
  assert.equal(ingredientSimilarity(ids.slice(0, 5), ids).score, 5 / 6);
  assert.ok(productionMatches(ids.slice(0, 5)).some(match => match.product.id === 124));
  assert.ok(!productionMatches(ids.slice(0, 4)).some(match => match.product.id === 124));
  assert.equal(ingredientSimilarity(["a", "a"], ["a"]).score, 1);
  assert.equal(ingredientSimilarity([], []).score, 0);
  assert.equal(ingredientSimilarity(["a", "b", "c", "extra"], ["a", "b", "c"]).score, .75);
});

test("all canonical blends match themselves first, with no invented ingredient equivalences", () => {
  for (const product of productionProducts) {
    const ids = product.details.components.map(item => item.id);
    const matches = productionMatches(ids);
    assert.equal(matches[0].score, 1);
    assert.ok(matches.every(match => /^LMB-F-\d+$/.test(match.product.details.productCode) && match.score >= .8));
    assert.equal(matches[0].product.id, product.id);
    assert.equal(productionMatches([...ids].reverse())[0].product.id, product.id);
  }
  assert.deepEqual(productionMatches([]), []);
  assert.ok(!productionMatches(["sal_kosher", "pimienta_negra", "ajo_granulado"]).some(match => match.product.id === 121));
});

const ingredient = id => JSON.parse(readFileSync(new URL(`../data/ingredientes/${id}.json`, import.meta.url)));

test("relative radar puts dominant tastes at the edge and preserves ratios, ties, zero and unknown", () => {
  const rows = values => values.map((value, i) => ({axis: String(i), value, coverage: value === null ? 0 : 1}));
  const profile = rows([2, 1, .5, 0, 2]);
  assert.deepEqual(relativeProfile(profile).map(row => row.value), [1, .5, .25, 0, 1]);
  assert.deepEqual(profile.map(row => row.value), [2, 1, .5, 0, 2]);
  assert.deepEqual(relativeProfile(rows([0, 0, 0])).map(row => row.value), [0, 0, 0]);
  assert.deepEqual(relativeProfile(rows([null, .2, .1])).map(row => row.value), [null, 1, .5]);
  assert.deepEqual(relativeProfile(rows([null, null])).map(row => row.value), [null, null]);
  const items = [ingredient("sal_kosher"), ingredient("azucar_morena")];
  for (const amounts of [{sal_kosher: 120, azucar_morena: 30}, {sal_kosher: 30, azucar_morena: 120}]) {
    assert.equal(Math.max(...relativeProfile(weightedProfile(items, amounts)).map(row => row.value ?? 0)), 1);
  }
});

test("quantities reject corrupt, empty, negative, nonfinite and incomplete storage", () => {
  const ids = ["sal_kosher", "pimienta_negra"];
  for (const bad of [null, [], {}, {sal_kosher: 2}, {sal_kosher: 2, pimienta_negra: 0},
    {sal_kosher: -1, pimienta_negra: 2}, {sal_kosher: NaN, pimienta_negra: 2},
    {sal_kosher: Infinity, pimienta_negra: 2}, {sal_kosher: "2", pimienta_negra: 2},
    {sal_kosher: 101, pimienta_negra: 2}]) assert.equal(validAmounts(ids, bad), false);
  assert.equal(validAmounts(ids, {sal_kosher: 0.25, pimienta_negra: 1.5}), true);
  assert.equal(validAmounts(["sal_kosher", "sal_kosher"], {sal_kosher: 1}), false);
});

test("grams accept either decimal mark, block invalid precision and never round an excess into the batch", () => {
  for (const [text, grams] of [["0,25", .25], ["0.25", .25], [",5", .5], [" 1,5 ", 1.5], [".01", .01]]) {
    assert.equal(parseLabGrams(text), grams);
  }
  for (const text of ["", "0,", "1.235", "1,234", "2..3", "1e1", "1.0,5", "-1", "+2", "2 g"]) {
    assert.ok(Number.isNaN(parseLabGrams(text)), text);
  }
  assert.equal(labGramTotal([.1, .2]), .3);
  assert.equal(labGramTotal([1.23, 2.34]), 3.57);
  const ids = ["a", "b"];
  for (const amounts of [{a: .001, b: .001}, {a: 1.235, b: 2.345}, {a: 149.995, b: .006}]) {
    assert.equal(validAmounts(ids, amounts, "g"), false);
    assert.equal(validStoredAmounts(ids, amounts, "g"), true, "a legacy record stays readable");
  }
  assert.equal(labGramTotal([.001, .001]), .002);
  assert.equal(labGramTotal([149.995, .006]), 150.001);
  const draft = {title: "Manual", heat: "directo", selection: {
    ids, amounts: {a: 25, b: null}, typed: {a: "0,25", b: "1,235", bad: "10"},
  }};
  const recovered = recoverLabEditorDraft(draft, new Set(ids)).selection;
  assert.deepEqual(recovered.typed, {a: "0,25", b: "1,235"});
  assert.deepEqual(recovered.amounts, {a: .25, b: NaN});
  assert.equal(labStarterPreview(recovered), null, "incomplete text is not a blank");
  const cleared = toggleLabSelection(recovered, "b", ids.map(id => ({id})), "manual");
  assert.deepEqual(cleared.typed, {a: "0,25"});
});

test("ingredient search handles natural names, accents, aliases and whole words before prefixes", () => {
  assert.equal(normalizeLabSearch("  ORÉGANO  "), normalizeLabSearch("oregano"));
  assert.equal(normalizeLabSearch("LIMÓN"), normalizeLabSearch("limon"));
  const catalog = readdirSync(new URL("../data/ingredientes/", import.meta.url))
    .filter(file => file.endsWith(".json")).map(file => ingredient(file.slice(0, -5)));
  const search = createLabSearch(catalog, familyLabel);
  assert.deepEqual(search("   "), catalog);
  for (const item of catalog) {
    assert.ok(search(item.nombre).includes(item), item.nombre);
    assert.ok(search(familyLabel(item.familia)).includes(item), item.familia);
  }
  for (const [query, expected] of [
    ["flor de sal", ["flor_sal"]], ["  CÁSCARA  de LIMÓN  ", ["cascara_limon"]],
    ["cascara de limon", ["cascara_limon"]], ["granos del paraíso", ["granos_paraiso"]],
    ["semilla de mostaza", ["semilla_mostaza"]], ["sal de Colima", ["sal_colima"]],
    ["ajo", ["ajo_granulado", "ajo_negro"]], ["ajo negro", ["ajo_negro"]],
    ["ajon", ["ajonjoli_blanco", "ajonjoli_negro"]], ["ajonjolí negro", ["ajonjoli_negro"]],
    ["cebolla", ["cebolla_granulada", "cebolla_tostada"]],
    ["Ajo y cebolla", ["ajo_granulado", "ajo_negro", "cebolla_granulada", "cebolla_tostada"]],
    ["café", ["cafe_molido"]], ["canela", ["canela_cassia"]], ["clavo", ["clavo_olor"]],
    ["sal", ["flor_sal", "sal_colima", "sal_kosher", "sal_mar_gruesa"]],
    ["salv", ["salvia_seca"]], ["ajo en polvo", []], ["limón en polvo", []], ["de", []],
    ["chile DE árbol", ["chile_arbol"]], ["PIMENTON ahumado", ["paprika_ahumada"]],
    ["ajo en grano", ["ajo_granulado"]], ["piloncillo", []], ["mascabado", []],
    ["pimienta negra molida", ["pimienta_negra"]], ["pimentón dulce", ["paprika_dulce"]],
    ["pimientas", ["pimienta_blanca", "pimienta_gorda", "pimienta_larga", "pimienta_negra", "pimienta_rosa", "pimienta_verde"]],
    ["hongo shiitake", ["shiitake_seco"]], ["hongos porcini", ["porcini_seco"]],
    ["sal de mar", ["sal_mar_gruesa"]], ["SÉSAMO negro", ["ajonjoli_negro"]],
  ]) {
    assert.deepEqual(search(query).map(item => item.id).sort(), expected, query);
  }
});

test("draft recovery preserves unfinished values without trusting corrupt entries", () => {
  const catalog = new Set(["sal", "pimienta", "comino"]);
  const draft = { title: "AB", heat: "indirecto", selection: { ids: ["sal", "pimienta", "comino"], amounts: { sal: 155, pimienta: NaN, comino: -2, unknown: 99 } } };
  const recovered = recoverLabEditorDraft(JSON.parse(JSON.stringify(draft)), catalog);
  assert.deepEqual(recovered, {...draft, selection: { ids: draft.selection.ids, amounts: { sal: 155, pimienta: NaN, comino: -2 } }});
  assert.equal(recoverLabEditorDraft({...draft, heat:"desconocido"}, catalog), undefined);
  assert.equal(recoverLabEditorDraft({...draft, selection: {...draft.selection, ids: ["sal", "sal"]}}, catalog), undefined);
  assert.equal(recoverLabEditorDraft({...draft, selection: {...draft.selection, ids: ["sal", "unknown"]}}, catalog), undefined);
});

test("variant identity includes quantities, purpose and source, independent of ingredient order", () => {
  const draft = {baseId: "salt-pepper", amounts: {sal_kosher: 2, pimienta_negra: 1.5}};
  const signature = formulaSignature("res", draft);
  assert.equal(signature, formulaSignature("res", {...draft, amounts: {pimienta_negra: 1.5, sal_kosher: 2}}));
  assert.notEqual(signature, formulaSignature("res", {...draft, amounts: {...draft.amounts, sal_kosher: 1}}));
  assert.notEqual(signature, formulaSignature("pollo", draft));
  assert.notEqual(signature, formulaSignature("res", {...draft, baseId: "sweet-bbq"}));
  assert.equal(signature, formulaSignature("res", JSON.parse(JSON.stringify(draft))));
});

test("radar responds to weight and preserves missing data instead of treating it as zero", () => {
  const items = [ingredient("sal_kosher"), ingredient("azucar_morena")];
  const salty = weightedProfile(items, {sal_kosher: 120, azucar_morena: 30});
  const sweet = weightedProfile(items, {sal_kosher: 30, azucar_morena: 120});
  assert.ok(salty[0].value > sweet[0].value);
  assert.ok(salty[1].value < sweet[1].value);
  assert.deepEqual(salty, weightedProfile(items, {sal_kosher: 60, azucar_morena: 15}));
  const unknown = {...items[1], perfil_sensorial: {...items[1].perfil_sensorial, dulce: null}};
  assert.equal(weightedProfile([items[0], unknown], {sal_kosher: 120, azucar_morena: 30})[1].value, null);
  assert.ok(weightedProfile(items, {}).every(row => row.value === null));
});

test("plain salts do not add umami and aromas never leak into the five taste axes", () => {
  for (const id of ["sal_mar_gruesa", "sal_kosher", "flor_sal", "sal_colima"]) {
    assert.equal(weightedProfile([ingredient(id)], {[id]: 75}).find(row => row.axis === "umami").value, 0);
  }
  const original = ingredient("cascara_limon");
  const modified = {...original, perfil_sensorial: {...original.perfil_sensorial, citrico: 5, herbal: 5, ahumado: 5, terroso: 5, picante: 5}};
  assert.deepEqual(weightedProfile([original], {[original.id]: 10}), weightedProfile([modified], {[original.id]: 10}));
  assert.deepEqual(weightedProfile([original], {[original.id]: 10}).map(row => row.axis), ["salado", "dulce", "acido", "amargo", "umami"]);
});

test("all four peppers contribute additively by mass without artificial taste conversion", () => {
  const amounts = {sal_mar_gruesa:75, pimienta_negra:20, pimienta_blanca:20, pimienta_rosa:20, pimienta_verde:15};
  const items = Object.keys(amounts).map(ingredient);
  const profile = weightedProfile(items, amounts);
  for (const row of profile) {
    const expected = items.reduce((sum, item) => sum + item.perfil_sensorial[row.axis] * amounts[item.id], 0) / 150;
    assert.ok(Math.abs(row.value - expected) < 1e-10);
  }
  assert.ok(Math.abs(relativeProfile(profile).find(row => row.axis === "umami").value - 55 / 375) < 1e-10);
  const removed = {...amounts, pimienta_negra: 0};
  assert.notDeepEqual(weightedProfile(items, removed), profile);
});

test("grams and legacy teaspoons are never confused in saved identity", () => {
  const draft = {baseId: "salt-pepper", amounts: {sal_kosher: 2, pimienta_negra: 1}};
  assert.notEqual(formulaSignature("res", draft), formulaSignature("res", {...draft, unit: "g", heat: "directo"}));
  assert.notEqual(formulaSignature("res", {...draft, unit: "g", heat: "directo"}), formulaSignature("res", {...draft, unit: "g", heat: "indirecto"}));
});

test("manual explorer never invents grams or changes salt when adding/removing another ingredient", () => {
  const catalog = [ingredient("sal_mar_gruesa"), ingredient("pimienta_negra"), ingredient("ajo_granulado")];
  const saved = {ids: ["sal_mar_gruesa", "pimienta_negra"], amounts: {sal_mar_gruesa: 60, pimienta_negra: 40}};
  const added = toggleLabSelection(saved, "ajo_granulado", catalog, "manual");
  assert.equal(added.amounts.sal_mar_gruesa, 60);
  assert.equal(added.amounts.pimienta_negra, 40);
  assert.ok(Number.isNaN(added.amounts.ajo_granulado));
  assert.equal(validAmounts(added.ids, added.amounts, "g"), false);
  assert.deepEqual(toggleLabSelection(added, "ajo_granulado", catalog, "manual"), saved);
  assert.match(labStarterPreview(added).error, /Reduce los gramos/);
  assert.ok(Number.isNaN(added.amounts.ajo_granulado), "Preview leaves the draft unchanged");
  assert.equal(labStarterPreview(saved), null);
  assert.deepEqual(dominantTraits(ingredient("chile_arbol")), ["picante"]);
  assert.deepEqual(dominantTraits(ingredient("cascara_limon")), ["cítrico"]);
  assert.deepEqual(dominantTraits(ingredient("pimienta_negra")), []);
  assert.deepEqual(dominantTraits({ perfil_sensorial: { dulce: null, salado: 0 } }), []);
});

test("all ingredients stay blank on selection and preserve unrelated manual amounts", () => {
  const catalog = readdirSync(new URL("../data/ingredientes/", import.meta.url))
    .filter(file => file.endsWith(".json")).map(file => ingredient(file.slice(0, -5)));
  for (const style of styles) {
    for (const item of catalog) {
      const base = { ids: [], amounts: {} };
      const selected = toggleLabSelection(base, item.id, catalog, style.id);
      assert.ok(Number.isNaN(selected.amounts[item.id]));
      assert.deepEqual(toggleLabSelection(selected, item.id, catalog, style.id), base);
    }
  }
  const filled = { ids: ["sal_kosher", "comino"], amounts: { sal_kosher: 17, comino: 23 } };
  assert.equal(validAmounts(filled.ids, filled.amounts, "g"), false);
  assert.deepEqual(toggleLabSelection(filled, "not-in-catalog", catalog, "manual"), filled);
});
test("legacy style identifiers retain validation without any automatic recipe allocation", () => {
  assert.deepEqual(styles.filter(style => style.heats.includes("directo")).map(style => style.id), ["salt-pepper", "manual"]);
  assert.equal(styles.filter(style => style.heats.includes("indirecto")).length, 4);
  assert.equal(validAmounts(["a", "b"], { a: 75, b: 75.01 }, "g"), false);
  assert.equal(validAmounts(["a", "b"], { a: 75, b: 25 }, "g"), true);
  assert.notEqual(formulaSignature("res", { baseId: "manual", amounts: { a: 1, b: 2 }, referencePolicy: "manual-v1" }),
    formulaSignature("res", { baseId: "manual", amounts: { a: 1, b: 2 }, referencePolicy: "user-v1" }));
});

test("manual batches total exactly 100 g and preserve entered weights", () => {
  assert.equal(LAB_BATCH_MAX_GRAMS, 100);
  for (const count of [2, 3, 6, 12]) {
    const ids = Array.from({length: count}, (_, i) => `ingredient-${i}`);
    const blank = { ids, amounts: Object.fromEntries(ids.map(id => [id, NaN])) };
    assert.equal(labStarterPreview(blank).total, 100);
    const cents = Math.floor(10000 / count), remainder = 10000 % count;
    const amounts = Object.fromEntries(ids.map((id, i) => [id, (cents + (i < remainder ? 1 : 0)) / 100]));
    assert.deepEqual(labStarterPreview(blank).amounts, amounts);
    assert.equal(validAmounts(ids, amounts, "g"), true);
    assert.equal(validAmounts(ids, {...amounts, [ids[0]]: amounts[ids[0]] + .01}, "g"), false);
    assert.equal(validAmounts(ids, JSON.parse(JSON.stringify(amounts)), "g"), true);
  }
  const previous = {a: 75, b: 75};
  const partial = a => ({ ids: ["a", "b"], amounts: { a, b: NaN } });
  assert.equal(labStarterPreview({ ids: ["a"], amounts: { a: NaN } }), null);
  for (const entered of [0, -1, Infinity, .001, 100, 150, 200]) assert.ok(labStarterPreview(partial(entered)).error);
  assert.deepEqual(labStarterPreview(partial(99.99)), { amounts: { a: 99.99, b: .01 }, count: 1, total: 100 });
  assert.equal(validAmounts(["a", "b"], previous, "g"), false);
  assert.equal(validStoredAmounts(["a", "b"], previous, "g"), true);
  assert.deepEqual(previous, {a: 75, b: 75});
  assert.equal(validAmounts(["a", "b"], {a: 150, b: .01}, "g"), false);
  assert.equal(validAmounts(["a", "b"], {a: 151, b: 1}, "g"), false);
  // The old teaspoons contract is intentionally unchanged.
  assert.equal(validAmounts(["a", "b"], {a: 101, b: 1}), false);
});

test("older saved batches remain readable but cannot be saved above the current limit", () => {
  const amounts = {a: 100, b: 100};
  assert.equal(validStoredAmounts(["a", "b"], amounts, "g"), true);
  assert.equal(validAmounts(["a", "b"], amounts, "g"), false);
  assert.deepEqual(amounts, {a: 100, b: 100});
  assert.equal(validStoredAmounts(["a", "b"], {a: 100, b: 100.01}, "g"), false);
});
