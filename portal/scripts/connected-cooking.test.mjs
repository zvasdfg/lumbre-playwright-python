import assert from "node:assert/strict";
import test from "node:test";
import { COOK_CASES, getCookCase } from "../static/cook-cases.ts";
import { configurationForCook } from "../static/linked-fire-plan.ts";
import { initialConfiguration, issues, configurationSchema } from "../static/fire-plan-model.ts";
import { recipes } from "../data/data.ts";
import { recipeBlendRecommendations } from "../data/recipe-blends.ts";
import { QUICK_COOKS } from "../data/quick-cooks.ts";
import { recipeVariantForSearch, searchRecipes } from "../static/recipe-search.ts";

test("connected cook cases resolve to real recipes and editorial rub recommendations", () => {
  assert.ok(COOK_CASES.length >= 8, "Cover the requested menus, not just one demo");
  assert.equal(new Set(COOK_CASES.map(c => c.id)).size, COOK_CASES.length);
  assert.equal(getCookCase("missing"), undefined);
  for (const cook of COOK_CASES) {
    assert.equal(getCookCase(cook.id), cook);
    assert.ok(recipes.some(recipe => recipe.id === cook.recipeId), cook.label);
    if (cook.productCode) assert.equal(cook.productCode, recipeBlendRecommendations[cook.recipeId]?.productCode, cook.label);
  }
});

test("case fuel parameters are valid and do not scale with guest count", () => {
  for (const cook of COOK_CASES) {
    if (!cook.fire) continue;
    const request = { sequence: 1, caseId: cook.id, label: cook.label, guests: 4, profile: cook.fire };
    const first = configurationForCook(request);
    const moreGuests = configurationForCook({ ...request, guests: 12 });
    assert.ok(configurationSchema.safeParse(first).success, cook.label);
    assert.deepEqual(issues(first), [], cook.label);
    assert.equal(first.durationHours, moreGuests.durationHours, cook.label);
    assert.equal(first.temperature, moreGuests.temperature, cook.label);
    assert.match(moreGuests.notes, /12 personas.*una tanda/);
  }
});

test("manual cook cases do not carry over another cook's hours or temperature", () => {
  const manual = getCookCase("birria");
  assert.ok(manual);
  assert.equal(manual.fire, undefined);
  const draft = configurationForCook({ sequence: 2, caseId: manual.id, label: manual.label, guests: 8 });
  assert.deepEqual(draft, initialConfiguration);
  assert.equal(draft.durationHours, "");
});

test("common names and punctuation return the existing canonical recipe", () => {
  for (const [query, id] of [
    ["PÉCHO de res, en ahumador", 107], ["cerdo deshebrado", 110],
    ["hamburguesa", 105], ["rib-eye", 104], ["costillas de cerdo", 108],
    ["costillas de res", 106], ["piernas al carbón", 112],
    ["pavo de Navidad", 114], ["camarón a la parrilla", 116], ["arrac", 103],
    ["costillas de cerdo al horno", 108], ["brochetas de camarón", 116],
  ]) {
    const { matches, suggestions } = searchRecipes(query, "todas");
    assert.deepEqual(matches.map(cook => cook.recipeId), [id], query);
    assert.deepEqual(suggestions, [], query);
  }
});

test("search recovery offers up to three real recipes without presenting them as matches", () => {
  for (const [query, firstId] of [
    ["pollo a la naranja", 111], ["hamburgesas", 105], ["huachinango", 115],
    ["costillas de res BBQ con miel", 106], ["arrachera encebollada", 103],
  ]) {
    const { matches, suggestions, outsideGroup } = searchRecipes(query, "todas");
    assert.deepEqual(matches, [], query);
    assert.ok(suggestions.length <= 3 && suggestions.every(cook => QUICK_COOKS.includes(cook)), query);
    assert.equal(suggestions[0]?.recipeId, firstId, query);
    assert.equal(outsideGroup, false, query);
  }
  const chicken = searchRecipes("pollo a la naranja", "todas");
  assert.ok(chicken.suggestions.every(cook => cook.id.startsWith("pollo-")));
});

test("unknown queries, conflicting proteins, cuts, methods and diets never suggest a substitute", () => {
  for (const query of [
    "zz receta inexistente 12345", "hamburguesas de lentejas", "hamburguesas veganas",
    "pavo ahumado navideño", "huachinango entero al carbón", "pescado entero",
    "alitas de pollo ahumadas", "pechugas a la plancha", "costillas de pollo",
    "pollo frito", "costillar de res sin hueso", "hamburguesas sin res", "camarones sin ajo",
    "hamburguesas de cordero", "brisket sin ahumar",
  ]) {
    assert.deepEqual(searchRecipes(query, "todas"), { matches: [], suggestions: [], outsideGroup: false }, query);
  }
});

test("excluded seasoning ingredients cannot return a card or a suggestion, including oven variants", () => {
  for (const query of [
    "costillas de cerdo sin azúcar", "costillas de cerdo sin nada de azúcar",
    "pechuga de pollo sin ajo", "pechuga de pollo sin usar ajo", "hamburguesas sin pimienta",
    "pulled pork sin chile", "pavo sin comino", "camarones sin nada de sal",
    "arrachera sin hongos", "ribeye sin ajo", "ribeye sin shiitake", "pavo sin sumac",
    "COSTILLAS de cerdo al horno, sin chiles", "costillas de cerdo sin humo ni pimienta",
    "pollo sin añadir nada de chile", "hamburguesas sin usar la pimienta negra",
  ]) {
    for (const group of ["todas", "Res", "Cerdo"]) {
      assert.deepEqual(searchRecipes(query, group), { matches: [], suggestions: [], outsideGroup: false }, query);
    }
  }
});

test("required recipe ingredients veto both direct matches and fallback suggestions", () => {
  for (const query of [
    "hamburguesas sin pan", "hamburguesas sin usar pan", "hamburguesas no quiero pan",
    "hamburguesas sin panes", "burger sin bollo", "hamburguesas sin jitomate ni pan",
    "hamburguesas sin lechuga y pan", "hamburguesas sin ponerle pan", "lomo de cerdo sin aceite",
    "hamburguesas sin aceite", "arrachera sin aceite", "pollo asado sin aceite",
    "pavo sin aceite", "camarones sin aceite", "pescado sin aceite", "bistec de cerdo sin aceite",
    "bistec de puerco sin aceite", "pechuga sin usar el aceite", "pollo sin ajo",
  ]) {
    for (const group of ["todas", "Res", "Cerdo"]) {
      assert.deepEqual(searchRecipes(query, group), { matches: [], suggestions: [], outsideGroup: false }, query);
    }
  }
  // Neither optional toppings nor serving suggestions are required by the recipe.
  for (const [query, id] of [
    ["hamburguesas sin jitomate", 105], ["hamburguesa sin lechuga", 105],
    ["brisket sin aceite", 107], ["brisket sin agua", 107], ["pulled pork sin pan", 110],
  ]) {
    const { matches, suggestions } = searchRecipes(query, "todas");
    assert.deepEqual([...matches, ...suggestions].map(cook => cook.recipeId), [id], query);
  }
});

test("rib synonyms preserve the cut, animal, method and exclusions", () => {
  for (const [query, expected] of [
    ["costillita", [106, 108]], ["costillitas", [106, 108]], ["costillares", [106, 108]],
    ["costillitas de res", [106]], ["short ribs", [106]], ["costillitas de puerco", [108]],
    ["costillitas de cerdo", [108]], ["costillitas BBQ", [108]], ["costillitas ahumadas", [106, 108]],
    ["costillitas al horno", [108]], ["costillitas sin humo", [108]],
  ]) {
    const { matches, suggestions } = searchRecipes(query, "todas");
    assert.deepEqual(matches.map(cook => cook.recipeId), expected, query);
    assert.deepEqual(suggestions, [], query);
    assert.equal(recipeVariantForSearch(query, matches[0]), /horno|sin humo/.test(query) ? "horno" : undefined, query);
  }
  for (const query of ["costillitas de res sin cerdo", "costillitas de res con miel", "ribs de res con miel"]) {
    const { matches, suggestions } = searchRecipes(query, "todas");
    assert.deepEqual([...matches, ...suggestions].map(cook => cook.recipeId), [106], query);
  }
  const loinRibs = searchRecipes("costillitas de lomo", "todas");
  assert.deepEqual([...loinRibs.matches, ...loinRibs.suggestions].map(cook => cook.recipeId), [108]);
  for (const query of [
    "costillitas de res al horno", "costillitas sin hueso", "costillitas de cerdo sin azúcar",
    "costillitas de pollo", "costillitas ahumadas al horno", "baby back ribs de res", "short ribs de cerdo",
  ]) {
    assert.deepEqual(searchRecipes(query, "todas"), { matches: [], suggestions: [], outsideGroup: false }, query);
  }
});

test("protein and bone exclusions respect plurals without losing compatible preparations", () => {
  for (const query of [
    "brochetas sin camarón", "brochetas sin camarones", "brochetas sin usar los camarones",
    "hamburguesas sin carne de res", "hamburguesas sin res", "costillas de res sin hueso",
    "costillas de res sin huesos", "brisket sin ahumador y sin humo",
  ]) {
    assert.deepEqual(searchRecipes(query, "todas"), { matches: [], suggestions: [], outsideGroup: false }, query);
  }
  for (const [query, id] of [
    ["pollo sin huesos", 113], ["pollo sin hueso", 113], ["costillas sin cerdo", 106],
    ["costillas sin carne de cerdo", 106], ["costillas sin chile", 106],
    ["costillas sin hongos", 108], ["brochetas de camarones", 116],
  ]) {
    const { matches, suggestions } = searchRecipes(query, "todas");
    assert.deepEqual([...matches, ...suggestions].map(cook => cook.recipeId), [id], query);
  }
});

test("questions surface compatible recipes outside a conflicting category without dropping constraints", () => {
  for (const [id, query] of [
    [103, "¿Cómo hacer carne asada?"], [104, "¿Cómo preparo un rib eye sin hueso?"],
    [105, "¿Cómo hago hamburguesas de res?"], [106, "¿Cómo ahumar costillas de res?"],
    [107, "¿Cómo ahumar un brisket?"], [108, "¿Cómo preparo costillas de cerdo?"],
    [109, "¿Cómo asar lomo de cerdo?"], [110, "¿Cómo ahumar espaldilla de cerdo?"],
    [111, "¿Cómo asar un pollo entero?"], [112, "¿Cómo cocinar muslos de pollo?"],
    [113, "¿Cómo asar pechugas sin hueso?"], [114, "¿Cómo hacer pavo de Navidad al horno?"],
    [115, "¿Cómo asar un filete de pescado?"], [116, "¿Cómo preparar camarones a la parrilla?"],
  ]) {
    const all = searchRecipes(query, "todas");
    assert.equal([...all.matches, ...all.suggestions][0]?.recipeId, id, query);
    const filtered = searchRecipes(query, id <= 107 ? "Cerdo" : "Res");
    assert.deepEqual(filtered.matches, [], query);
    assert.deepEqual(filtered.suggestions.map(cook => cook.recipeId), [id], query);
    assert.equal(filtered.outsideGroup, true, query);
  }
});

test("negations, unverified exclusions and different patty bases also veto cross-category fallbacks", () => {
  for (const query of [
    "pollo libre de ajo", "pollo que no lleve ajo", "pollo que no contenga comino",
    "pollo que no incluya el chile pasilla", "pavo evitando comino", "pollo sin polvo de ajo",
    "pollo libre de frutos secos", "hamburguesa de frijoles", "hamburguesas de portobello",
    "hamburguesas de quinoa", "hamburguesa portobello", "hamburguesas de avena",
    "costillas de jabalí", "costillitas de búfalo", "costillas sin chile y sin hongos",
    "¿Cómo ahumar un brisket que no tenga shiitake?", "¿Cómo hacer hamburguesas sin pan?",
  ]) {
    for (const category of ["todas", "Res", "Cerdo", "Pollo y pavo"]) {
      assert.deepEqual(searchRecipes(query, category), { matches: [], suggestions: [], outsideGroup: false }, query);
    }
  }
  const allowed = searchRecipes("costillas que no lleven chile", "Cerdo");
  assert.equal(allowed.outsideGroup, true);
  assert.deepEqual(allowed.suggestions.map(cook => cook.recipeId), [106]);
});

test("results respect the selected category and suggestions can reveal hidden matches", () => {
  const filtered = searchRecipes("pecho de res", "Cerdo");
  assert.deepEqual(filtered.matches, []);
  assert.equal(filtered.outsideGroup, true);
  assert.deepEqual(filtered.suggestions.map(cook => cook.recipeId), [107]);
  assert.deepEqual(searchRecipes("", "Cerdo").matches.map(cook => cook.recipeId), [108, 109, 110]);
  assert.equal(searchRecipes("", "todas").matches.length, QUICK_COOKS.length);
});

test("explicit pork rib method selects the verified oven variant in cards and suggestions", () => {
  for (const query of [
    "costillas de cerdo al horno", "COSTILLAR DE CERDO, sin humo", "costillas de puerco horneadas", "costillas de cerdo sin ahumar",
    "costillas de cerdo sin ahumado",
  ]) {
    const { matches, suggestions } = searchRecipes(query, "todas");
    assert.deepEqual(matches.map(cook => cook.recipeId), [108], query);
    assert.equal(recipeVariantForSearch(query, matches[0]), "horno", query);
    assert.deepEqual(suggestions, [], query);
    const hidden = searchRecipes(query, "Res");
    assert.equal(hidden.outsideGroup, true, query);
    assert.deepEqual(hidden.suggestions.map(cook => cook.recipeId), [108], query);
    assert.equal(recipeVariantForSearch(query, hidden.suggestions[0]), "horno", query);
  }
  const relatedQuery = "costillas de cerdo al horno con miel";
  const related = searchRecipes(relatedQuery, "todas");
  assert.equal(related.matches.length, 0);
  assert.equal(related.suggestions[0]?.recipeId, 108);
  assert.equal(recipeVariantForSearch(relatedQuery, related.suggestions[0]), "horno");
});

test("generic and smoked pork ribs keep the base method; contradictory requirements give no results", () => {
  for (const query of ["costillar de cerdo", "costillas de cerdo ahumadas", "costillas de cerdo sin horno"]) {
    const { matches, suggestions } = searchRecipes(query, "todas");
    const recipe = [...matches, ...suggestions].find(cook => cook.recipeId === 108);
    assert.ok(recipe, query);
    assert.equal(recipeVariantForSearch(query, recipe), undefined, query);
  }
  for (const query of [
    "costillas de cerdo ahumadas al horno", "costillas de cerdo ahumadas sin humo", "costillas de cerdo al horno sin horno",
    "costillas de cerdo sin humo y sin horno", "costillas de res al horno",
  ]) {
    assert.deepEqual(searchRecipes(query, "todas"), { matches: [], suggestions: [], outsideGroup: false }, query);
  }
});
