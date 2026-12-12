import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { recipePreparations, baseRecipePreparations, recipeSources, recipeBlendRecommendations, recipeBlendIngredient } from "../data/recipe-preparations.ts";
import { productionProducts } from "../data/production-products.ts";
import { recipes } from "../data/data.ts";
import { QUICK_COOKS } from "../data/quick-cooks.ts";
import { quickRecipePreparations, quickRecipeTechniqueSources } from "../data/quick-recipes.ts";
import { getQuickSideRecipe } from "../data/quick-sides.ts";
import { getQuickMarinade } from "../data/quick-marinades.ts";
import { calculateFreeMeat } from "../static/meat-portion.ts";

const catalog = readFileSync(new URL("../data/data.ts", import.meta.url), "utf8");
const ids = [...catalog.slice(0, catalog.indexOf("const categoryLabels")).matchAll(/\bid: (\d+)/g)].map((match) => Number(match[1]));
assert.ok(ids.length > 100, "Connected edition adds at least one reviewed recipe");
assert.deepEqual(ids, Array.from({ length: ids.length }, (_, i) => i + 1), "Preserve 001–100 and append unique recipe IDs");
assert.deepEqual(Object.keys(recipePreparations).map(Number), [...ids].sort((a, b) => a - b));
const methods = new Set();
for (const id of ids) {
  const item = recipePreparations[id];
  assert.ok(Number.isInteger(item.servings) && item.servings > 0, `servings ${id}`);
  assert.match(item.total, /\d.*(?:h|min)/, `total ${id}`);
  for (const key of ["timing", "fire", "doneness"]) assert.ok(item[key].length >= 5, `${key} ${id}`);
  const blend = recipeBlendRecommendations[id];
  assert.ok(item.ingredients.length >= (blend ? 3 : 4), `ingredients ${id}`);
  assert.ok(item.ingredients.every((line) => /\d/.test(line.replace(/LMB-F-\d+/g, "")) || (blend?.mode === "integrated" && line === recipeBlendIngredient(blend.productCode))), `Unquantified ingredient ${id}`);
  if (blend) {
    if (blend.productCode === "LMB-F-004") assert.match(blend.note, /chile pasilla molido/i, `Chicken declaration ${id}`);
    assert.ok(productionProducts.some(product => product.details.productCode === blend.productCode), `Missing blend ${id}`);
    if (blend.mode === "integrated") {
      assert.equal(item.ingredients.filter(line => line === recipeBlendIngredient(blend.productCode)).length, 1);
      assert.ok(blend.replaces.length > 0 && blend.replaces.every(line => baseRecipePreparations[id].ingredients.includes(line) && !item.ingredients.includes(line)), `Duplicate/missing seasoning ${id}`);
      assert.ok(item.steps.join(" ").includes(blend.productCode), `Missing method substitution ${id}`);
      assert.ok(!item.ingredients.some(line => /^\d.* de sal$/.test(line)), `Separate salt ${id}`);
    }
  }
  if (blend?.mode !== "integrated") assert.deepEqual(item, baseRecipePreparations[id], `Unexpected base change ${id}`);
  for (const key of ["servings", "total", "timing", "fire", "doneness", "sources"]) assert.deepEqual(item[key], baseRecipePreparations[id][key], `Preserved ${key} ${id}`);
  assert.equal(item.steps.length, 4, `Steps ${id}`);
  assert.ok(item.steps.every((step) => step.trim().length > 10), `Empty step ${id}`);
  assert.equal(new Set(item.ingredients).size, item.ingredients.length, `Duplicate ingredient ${id}`);
  assert.ok(item.sources.length >= 3 && item.sources.every((key) => recipeSources[key]), `Sources ${id}`);
  assert.ok(!/\b(?:TBD|pendiente|Lorem ipsum)\b|\bTODO\b/.test(JSON.stringify(item)), `Placeholder ${id}`);
  methods.add(item.steps.join(" "));
}
assert.equal(methods.size, ids.length, "Repeated preparation");
for (const id of [4, 21, 22, 23, 31, 48, 49, 50, 102]) assert.match(recipePreparations[id].doneness, /74 °C/, `Poultry ${id}`);
for (const id of [29, 36]) assert.match(recipePreparations[id].doneness, /71 °C/, `Game ${id}`);
assert.match(recipePreparations[59].steps.join(" "), /No prepares sales de curado/);
assert.match(recipePreparations[60].steps.join(" "), /no se incluye elaboración ni secado casero/);
assert.match(recipePreparations[20].doneness, /63 °C/);
const historicalRecommendations = Object.entries(recipeBlendRecommendations).filter(([id]) => Number(id) <= 100).map(([, r]) => r);
assert.equal(historicalRecommendations.length, 73);
for (const id of ids.filter(id => id > 100)) assert.ok(recipeBlendRecommendations[id], `New recipe ${id} should have a reviewed Lumbre use`);
for (const [code, integrated, optional] of [["001",10,28],["002",15,5],["003",3,4],["004",5,3]]) {
  const records = historicalRecommendations.filter(r => r.productCode === `LMB-F-${code}`);
  assert.equal(records.filter(r => r.mode === "integrated").length, integrated);
  assert.equal(records.filter(r => r.mode === "optional").length, optional);
}
assert.ok(productionProducts.find(p => p.details.productCode === "LMB-F-002").details.components.some(c => c.id === "ajo_granulado"));
assert.ok(recipePreparations[44].ingredients.includes("10 g de chile ancho molido"));
assert.ok(recipePreparations[44].ingredients.includes("200 ml de caldo sin sal"));
for (const [id, title, formerTitle] of [
  [7, "Ribeye", "Ribeye con mantequilla de chile morita"],
  [8, "Carne asada", "Arrachera con cebollas tatemadas"],
  [39, "Brisket ahumado", "Brisket con pimienta y encino"],
  [40, "Pulled pork", "Pulled pork con manzana"],
]) {
  const item = recipes.find(recipe => recipe.id === id);
  assert.equal(item?.title, title);
  assert.ok(item?.searchAliases?.includes(formerTitle), `Preserve search for recipe ${id}'s previous title`);
}
assert.match(recipePreparations[39].fire, /encino es una opción/);
assert.ok(recipePreparations[40].ingredients.includes("2 manzanas (opcionales)"));
assert.equal(recipes.find(recipe => recipe.id === 21)?.title, "Alitas con glaseado de tamarindo");
const smokedWings = recipes.find(recipe => recipe.id === 102);
assert.equal(smokedWings?.title, "Alitas de pollo ahumadas");
assert.equal(smokedWings?.image, "", "A new method must not advertise an unverified photograph");
assert.match(smokedWings.preparation.fire, /Indirecto.*aporte de humo/);
assert.ok(smokedWings.preparation.sources.includes("wings"));
assert.equal(QUICK_COOKS.length, 14);
assert.equal(new Set(QUICK_COOKS.map(cook => cook.id)).size, 14, "Duplicate preparation");
assert.deepEqual(QUICK_COOKS.map(cook => cook.recipeId), Object.keys(quickRecipePreparations).map(Number));
for (const cook of QUICK_COOKS) {
  const item = quickRecipePreparations[cook.recipeId];
  assert.ok(Number.isInteger(item.servings) && item.servings > 0, cook.label);
  assert.equal(item.servings, cook.recipeBatch.servings, cook.label);
  const raw = item.ingredients[0].match(/^(\d+(?:\.\d+)?) (kg|g) de /);
  assert.ok(raw, `${cook.label}: first ingredient must identify the raw recipe batch`);
  assert.equal(Math.round(Number(raw[1]) * (raw[2] === "kg" ? 1000 : 1)), cook.recipeBatch.rawGrams, cook.label);
  assert.ok(item.timing.includes(item.cookTime) && item.timing.includes("preparación"), cook.label);
  assert.equal(item.ingredients.filter(line => line.includes(cook.productCode)).length, 1, cook.label);
  assert.match(item.steps.join(" "), new RegExp(cook.productCode));
  assert.ok(!item.ingredients.some(line => /^\d+ g de sal$/.test(line)), cook.label);
  assert.ok(productionProducts.some(product => product.details.productCode === cook.productCode), cook.label);
  assert.ok(cook.sides.length > 0 && cook.sides.every(side => side.perPerson > 0), cook.label);
  assert.equal(calculateFreeMeat(cook.id, item.servings, true).rawGrams, cook.recipeBatch.rawGrams, cook.label);
  for (const side of cook.sides) {
    const recipe = getQuickSideRecipe(side.id);
    assert.ok(recipe?.servings > 0 && recipe.ingredients.length > 0 && recipe.steps.length > 0, side.id);
  }
  const marinade = getQuickMarinade(cook.id);
  if (marinade) {
    assert.ok(marinade.ingredients.some(line => line.includes(cook.productCode)));
    assert.match(marinade.steps.join(" "), /refrigera.*desecha/iu);
  }
  assert.equal(item.steps.length, 4);
  assert.ok(item.fire.includes(`${cook.fire.tempC} °C`), cook.label);
  assert.ok(item.sources.includes("temperatures") && item.sources.every(key => recipeSources[key]), cook.label);
}
for (const id of [111, 112, 113, 114]) assert.match(quickRecipePreparations[id].doneness, /74 °C/);
assert.match(quickRecipePreparations[105].doneness, /71 °C/);
assert.match(quickRecipePreparations[106].ingredients[0], /^2\.5 kg.*placa.*con hueso/);
assert.equal(quickRecipePreparations[106].cookTime, "7–9 h");
assert.match(quickRecipePreparations[107].ingredients[0], /^5 kg.*entero.*antes de recortar/);
assert.match(quickRecipePreparations[107].steps[0], /grasa dura.*5–8 mm/);
assert.match(quickRecipePreparations[108].ingredients[0], /^1\.35 kg.*una pieza/);
assert.match(quickRecipePreparations[108].fire, /125 °C.*177 °C.*1 h 30 min–2 h/);
assert.match(quickRecipePreparations[110].ingredients[0], /^2\.4 kg.*sin hueso/);
for (const id of [106, 107, 108, 110, 114]) assert.ok(quickRecipeTechniqueSources[id]?.length);
console.log(`PASS: 14 quick recipes with portions, sources and real Lumbre SKUs; ${ids.length} historical recipes preserved.`);
