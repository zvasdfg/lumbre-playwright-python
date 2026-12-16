import assert from "node:assert/strict";
import test from "node:test";
import { recipePreparations } from "../data/recipe-preparations.ts";
import { quickRecipePreparations } from "../data/quick-recipes.ts";
import { calculateMeat, calculateSide, COOK_CASES, getCookCase, MAX_GUESTS } from "../static/cook-cases.ts";
import { buildShoppingList, calculateAvailableMeat, calculateFreeMeat, DEFAULT_MEAT_CUT, getMeatCut, MAX_PORTION_GRAMS, MAX_RAW_GRAMS, MEAT_CUTS, MIN_PORTION_GRAMS, parseRawGrams, shoppingExtraKey } from "../static/meat-portion.ts";

test("cook-case purchase inputs match the public recipe's weight and servings", () => {
  for (const c of COOK_CASES) {
    const recipe = recipePreparations[c.recipeId];
    assert.ok(recipe, c.label);
    assert.equal(c.meat.recipeServings, recipe.servings, c.label);
    const [main] = recipe.ingredients;
    const match = main.match(/(\d+(?:\.\d+)?)\s*(kg|g)\b/);
    assert.ok(match, c.label);
    // Ribeye recipe lists two steaks with a per-steak weight, not a total.
    const perPieceCount = c.recipeId === 7 ? Number(main.match(/^\d+/)?.[0]) : 1;
    assert.equal(c.meat.recipeGrams, Number(match[1]) * (match[2] === "kg" ? 1000 : 1) * perPieceCount, c.label);
  }
});

test("complete meal and meat-only estimates are positive, monotone and never under-round", () => {
  for (const c of COOK_CASES) {
    for (const withSides of [true, false]) {
      let previous = 0;
      for (let persons = 1; persons <= MAX_GUESTS; persons++) {
        const result = calculateMeat(c, persons, withSides);
        assert.ok(result.rawGrams >= result.targetGrams, c.label);
        assert.ok(result.rawGrams >= previous, c.label);
        previous = result.rawGrams;
        assert.ok(calculateMeat(c, persons, false).rawGrams >= calculateMeat(c, persons, true).rawGrams);
      }
      for (const invalid of [0, -1, 1.5, MAX_GUESTS + 1, NaN, Infinity]) assert.equal(calculateMeat(c, invalid, withSides), null);
    }
  }
});

test("carne asada has arrachera as the main and chorizo only as an optional side", () => {
  const c = getCookCase("carne-asada");
  assert.match(c.meat.label, /arrachera/i);
  assert.equal(calculateMeat(c, 8, true).rawGrams, 1600);
  assert.equal(calculateMeat(c, 8, false).rawGrams, 1850);
  const chorizo = c.sides.find(s => s.id === "chorizo");
  assert.equal(chorizo.optional, true);
  assert.equal(calculateSide(chorizo, 8), "400 g");
  assert.equal(COOK_CASES.filter(c => c.sides.some(s => s.id === "chorizo")).length, 1);
  assert.ok(COOK_CASES.every(c => !/chorizo/i.test(c.meat.label)));
});

test("buy complete birds and round sides by unit without turning cook time into a guest multiplier", () => {
  const chicken = getCookCase("pollo-asado");
  assert.equal(calculateMeat(chicken, 1, true).rawGrams, 1500);
  assert.equal(calculateMeat(chicken, 8, true).pieces.count, 2);
  assert.equal(calculateMeat(chicken, 4, false).pieces.count, 1);
  assert.equal(calculateMeat(getCookCase("hamburguesas"), 9, true).pieces.count, 9);
  const ribs = getCookCase("costillas-bbq");
  assert.equal(calculateSide(ribs.sides.find(s => s.id === "elotes"), 3), "2 pzas.");
  assert.equal(calculateMeat(ribs, 8, true).rawGrams, 2700);
  assert.equal(ribs.fire.hours, 5);
});

test("one preparation model starts in cooked edible grams and converts to a cut-specific purchase", () => {
  const basic = calculateFreeMeat(DEFAULT_MEAT_CUT, 8, true);
  assert.equal(basic.cookedGramsPerPerson, 150);
  assert.equal(basic.cookedTargetLabel, "1.2 kg");
  assert.equal(basic.cookedTargetGrams, 1200);
  assert.equal(basic.rawGrams, 1800);
  assert.equal(basic.purchaseLabel, "1.8 kg");
  assert.equal(basic.manual, false);
  assert.equal(calculateFreeMeat(DEFAULT_MEAT_CUT, 8, false).rawGrams, 2650);
  assert.equal(calculateFreeMeat("ribeye", 8, true).rawGrams, 1600);
  assert.equal(calculateFreeMeat("res-molida", 8, true).rawGrams, 1200);
  assert.equal(calculateFreeMeat("pavo-entero", 8, true).rawGrams, 4000);
  assert.equal(calculateFreeMeat("", 8, true), null);
  assert.ok(MEAT_CUTS.every(cut => !/chorizo/i.test(cut.label)));
});

test("manual cooked grams replace the suggestion and never receive a second sides adjustment", () => {
  const withSides = calculateFreeMeat(DEFAULT_MEAT_CUT, 7, true, 231);
  assert.deepEqual(calculateFreeMeat(DEFAULT_MEAT_CUT, 7, false, 231), withSides);
  assert.equal(withSides.cookedTargetGrams, 1617);
  assert.equal(withSides.rawGrams, 2400);
  assert.equal(withSides.estimatedCookedGrams, 1632);
  assert.equal(withSides.manual, true);
  for (const bad of [0, MIN_PORTION_GRAMS - 1, 200.5, MAX_PORTION_GRAMS + 1, NaN, Infinity]) {
    assert.equal(calculateFreeMeat(DEFAULT_MEAT_CUT, 8, true, bad), null);
  }
  for (const bad of [0, -1, 1.5, MAX_GUESTS + 1, NaN, Infinity]) {
    assert.equal(calculateFreeMeat(DEFAULT_MEAT_CUT, bad, true, 200), null);
  }
});

test("whole brisket purchase separates the group's need, estimated portions, and potential surplus", () => {
  const brisket = calculateFreeMeat("brisket", 4, true);
  assert.equal(brisket.cookedTargetGrams, 600);
  assert.equal(brisket.rawGrams, 5000);
  assert.equal(brisket.estimatedCookedGrams, 2500);
  assert.equal(brisket.estimatedPortions, 16);
  assert.equal(brisket.estimatedSurplusGrams, 1900);
  assert.deepEqual(brisket.pieces, { count: 1, label: "brisket entero", referenceGrams: 5000, minGrams: 4500, maxGrams: 5500 });
  const bigger = calculateFreeMeat("brisket", 18, true);
  assert.equal(bigger.pieces.count, 1);
  assert.equal(bigger.rawGrams, 5400);
  assert.equal(calculateFreeMeat("brisket", 19, true).pieces.count, 2);
});

test("bone-in ribs buy full racks and the recipe batch means something different from a group estimate", () => {
  const pork = calculateFreeMeat("costilla-cerdo", 2, true);
  assert.equal(pork.cookedTargetGrams, 360);
  assert.equal(pork.pieces.count, 1);
  assert.equal(pork.rawGrams, 1350);
  assert.equal(pork.estimatedPortions, 2);
  assert.equal(calculateFreeMeat("costilla-cerdo", 8, true).rawGrams, 5400);
  assert.equal(calculateFreeMeat("costilla-cerdo", 8, true, undefined, "horno").rawGrams, 4050);
  const beef = calculateFreeMeat("costilla-res", 6, true);
  assert.equal(beef.rawGrams, 2500);
  assert.equal(beef.estimatedPortions, 6);
  const turkey = calculateFreeMeat("pavo-entero", 8, true);
  assert.equal(turkey.estimatedPortions, 10);
  assert.equal(getMeatCut("pavo-entero").recipeBatch.servings, 10);
  const pulledPork = getMeatCut("espaldilla-cerdo");
  assert.deepEqual(pulledPork.recipeBatch, { rawGrams: 2400, servings: 8 });
  assert.equal(calculateFreeMeat(pulledPork.id, 8, true).rawGrams, 2400);
  assert.equal(calculateFreeMeat(pulledPork.id, 4, true).pieces.count, 1);
  assert.equal(calculateFreeMeat(pulledPork.id, 4, true).estimatedPortions, 8);
});

test("preparations have sourced yields and raw purchase covers the cooked target", () => {
  assert.equal(new Set(MEAT_CUTS.map(cut => cut.id)).size, MEAT_CUTS.length);
  for (const cut of MEAT_CUTS) {
    assert.ok(cut.yield.percent > 0 && cut.yield.percent <= 100, cut.label);
    assert.match(cut.yield.source.url, /^https:\/\//);
    assert.ok(cut.recipeBatch.rawGrams > 0 && cut.recipeBatch.servings > 0, cut.label);
    assert.ok(cut.yield.basis.length > 25, cut.label);
    let previous = 0;
    for (let guests = 1; guests <= MAX_GUESTS; guests++) {
      const result = calculateFreeMeat(cut.id, guests, true);
      assert.ok(result.rawGrams >= previous, cut.label);
      assert.ok(result.rawGrams >= result.minRawGrams, cut.label);
      assert.ok(result.estimatedCookedGrams >= result.cookedTargetGrams, cut.label);
      assert.ok(result.estimatedPortions >= guests, cut.label);
      if (result.pieces) {
        assert.ok(result.rawGrams >= result.pieces.count * result.pieces.minGrams, cut.label);
        assert.ok(result.rawGrams <= result.pieces.count * result.pieces.maxGrams, cut.label);
      }
      assert.ok(calculateFreeMeat(cut.id, guests, false).rawGrams >= result.rawGrams, cut.label);
      previous = result.rawGrams;
    }
  }
});

test("raw weights accept decimal commas, reject invalid precision and never round up to a portion", () => {
  for (const [value, unit, expected] of [
    ["1,005", "kg", 1005], ["2.5", "kg", 2500], [".75", "kg", 750], ["1250", "g", 1250],
    ["2.5", "g", null], ["0", "kg", null], ["", "kg", null], ["1,1.3", "kg", null],
    ["-1", "kg", null], ["1e3", "g", null], ["1.0001", "kg", null], ["501", "kg", null],
  ]) assert.equal(parseRawGrams({value, unit}), expected, value);
  const small = calculateAvailableMeat("brisket", 299, true);
  assert.equal(small.estimatedCookedGrams, 149);
  assert.equal(small.guests, 0);
  assert.equal(small.estimatedSurplusGrams, 149);
  assert.equal(calculateAvailableMeat("brisket", 300, true).guests, 1);
  assert.equal(calculateAvailableMeat("ribeye", 1005, true).purchaseLabel, "1.005 kg");
  assert.ok(calculateAvailableMeat("ribeye", 30000, true).guests > MAX_GUESTS);
  for (const invalid of [0, -1, 0.1, NaN, Infinity, MAX_RAW_GRAMS + 1]) {
    assert.equal(calculateAvailableMeat("ribeye", invalid, true), null);
  }
  assert.equal(calculateAvailableMeat("bad", 1500, true), null);
  assert.equal(calculateAvailableMeat("ribeye", 1500, true, 0), null);
});

test("reference batch, net yield and suggested portions for all 14 preparations", () => {
  const expected = {
    "res-sin-hueso": [68, 150, 225], ribeye: [82, 160, 225], "res-molida": [69, 100, 200],
    "costilla-res": [38, 150, 225], brisket: [50, 150, 225], "costilla-cerdo": [35, 180, 225],
    "cerdo-sin-hueso": [79, 150, 225], "espaldilla-cerdo": [60, 180, 225], "pollo-entero": [44, 150, 225],
    "pollo-hueso": [49, 150, 225], "pollo-sin-hueso": [73, 150, 225], "pavo-entero": [47, 180, 225],
    "filete-pescado": [70, 150, 225], "camaron-limpio": [62, 150, 225],
  };
  for (const [id, [percent, withSides, alone]] of Object.entries(expected)) {
    const cut = getMeatCut(id);
    const batch = calculateAvailableMeat(id, cut.recipeBatch.rawGrams, true);
    assert.equal(batch.guests, cut.recipeBatch.servings, id);
    assert.equal(batch.cookedGramsPerPerson, withSides, id);
    assert.equal(calculateAvailableMeat(id, 1000, false).cookedGramsPerPerson, alone, id);
    assert.equal(calculateAvailableMeat(id, 1000, true).estimatedCookedGrams, percent * 10, id);
  }
});

test("actual weights respect trimming and oven method without subtracting bones twice", () => {
  assert.equal(calculateAvailableMeat("brisket", 5000, true, undefined, {trimmed: true}).estimatedCookedGrams, 3000);
  assert.equal(calculateAvailableMeat("brisket", 5000, true).estimatedCookedGrams, 2500);
  assert.equal(calculateAvailableMeat("costilla-res", 2500, true).estimatedCookedGrams, 950);
  assert.equal(calculateAvailableMeat("costilla-cerdo", 4050, true).guests, 7);
  assert.equal(calculateAvailableMeat("costilla-cerdo", 4050, true, undefined, {variant: "horno"}).guests, 8);
});

test("every shopping list converts back to at least the planned group without rounding up on-hand weight", () => {
  for (const cut of MEAT_CUTS) for (const variant of cut.ovenYield ? [undefined, "horno"] : [undefined]) {
    for (const withSides of [false, true]) for (const manual of [undefined, 250, MAX_PORTION_GRAMS]) {
      for (let guests = 1; guests <= MAX_GUESTS; guests++) {
        const buy = calculateFreeMeat(cut.id, guests, withSides, manual, variant);
        const have = calculateAvailableMeat(cut.id, buy.rawGrams, withSides, manual, {variant});
        assert.equal(have.estimatedCookedGrams, buy.estimatedCookedGrams);
        assert.equal(have.guests, buy.estimatedPortions);
        assert.ok(have.guests >= guests && have.estimatedSurplusGrams < have.cookedGramsPerPerson);
        assert.equal(have.cookedTargetGrams + have.estimatedSurplusGrams, have.estimatedCookedGrams);
        assert.equal(have.pieces, null);
      }
    }
  }
});

test("every quick preparation has measured, unambiguous accompaniment suggestions", () => {
  const requested = [
    "res-sin-hueso", "ribeye", "res-molida", "costilla-res", "brisket",
    "costilla-cerdo", "cerdo-sin-hueso", "espaldilla-cerdo", "pollo-entero",
    "pollo-hueso", "pollo-sin-hueso", "pavo-entero", "filete-pescado", "camaron-limpio",
  ];
  for (const id of requested) assert.ok(getMeatCut(id), id);
  for (const cut of MEAT_CUTS) {
    assert.ok(cut.group.trim().length && cut.label.trim().length);
    assert.ok(cut.sides.length > 0, cut.label);
    assert.equal(new Set(cut.sides.map(s => s.id)).size, cut.sides.length, cut.label);
    for (const side of cut.sides) {
      assert.ok(side.label.trim().length);
      assert.ok(Number.isFinite(side.perPerson) && side.perPerson > 0);
      assert.ok(["g", "pzas."].includes(side.unit));
    }
  }
  const chorizos = MEAT_CUTS.flatMap(cut => cut.sides.filter(side => /chorizo/i.test(side.label)).map(side => ({ cut, side })));
  assert.equal(chorizos.length, 1);
  assert.equal(chorizos[0].cut.id, "res-sin-hueso");
  assert.equal(chorizos[0].side.optional, true);
});

test("shopping, copy and print share each recipe's required items without adding optional ingredients", () => {
  for (const cut of MEAT_CUTS) {
    const recipe = quickRecipePreparations[cut.recipeId];
    const plan = calculateFreeMeat(cut.id, recipe.servings, true);
    const list = buildShoppingList(cut, plan, { withSides: true });
    const required = recipe.ingredients.slice(1).filter(line => !line.includes("opcional"));
    assert.equal(list.ingredients.length, required.length, cut.label);
    assert.equal(list.ingredients.find(item => item.id === "sazonador")?.quantity, "al gusto");
    assert.ok(list.text.includes(cut.productCode), cut.label);
    const oil = required.find(line => line.includes("aceite neutro"));
    assert.equal(list.ingredients.find(item => item.id === "aceite")?.quantity, oil?.split(" de ")[0], cut.label);
    assert.ok(list.meat.includes(plan.purchaseLabel), cut.label);
    assert.deepEqual(list.sides.map(item => item.id), cut.sides.filter(side => !side.optional).map(side => side.id));
    for (const row of [...list.ingredients, ...list.sides]) {
      const label = row.code ? `${row.label} (${row.code})` : row.label;
      assert.ok(list.text.includes(`${label}: ${row.quantity}`), cut.label);
    }
  }
});

test("hamburgers need one bun per guest even for doubles and custom portions, not one per patty", () => {
  const cut = getMeatCut("res-molida");
  for (const withSides of [true, false]) for (const portion of [undefined, 250]) {
    const plan = calculateFreeMeat(cut.id, 7, withSides, portion);
    const list = buildShoppingList(cut, plan, { withSides });
    assert.match(list.meat, /carne molida de res/);
    assert.match(list.text, /Pan para hamburguesa: 7 pzas\./);
    assert.equal(list.text.includes("Papas:"), withSides);
    assert.equal(list.text.includes("Ensalada de col:"), withSides);
    assert.doesNotMatch(list.text, /jitomate|lechuga/i);
    assert.equal(list.text.includes("250 g por persona"), !!portion);
  }
  const available = buildShoppingList(cut, calculateAvailableMeat(cut.id, 1200, false), { withSides: false });
  assert.match(available.text, /Pan para hamburguesa: 4 pzas\./);
  assert.match(available.text, /Aceite neutro: 16 g/);
  assert.doesNotMatch(available.text, /Comprar:/);
});

test("shopping counts only the chosen sides and the guests served, not a whole piece's surplus", () => {
  const cut = getMeatCut(DEFAULT_MEAT_CUT);
  const chorizo = cut.sides.find(side => side.id === "chorizo");
  const extras = { [shoppingExtraKey(cut, chorizo)]: true };
  const plan = calculateFreeMeat(cut.id, 7, true);
  assert.match(buildShoppingList(cut, plan, { withSides: true, extras }).text, /Chorizo fresco: 350 g/);
  assert.doesNotMatch(buildShoppingList(cut, plan, { withSides: false, extras }).text, /Chorizo|Tortillas|Acompañamientos/);
  const turkey = getMeatCut("pavo-entero");
  const list = buildShoppingList(turkey, calculateFreeMeat(turkey.id, 2, true), { withSides: true, extras });
  assert.match(list.meat, /4 kg.*1 pavo entero/);
  assert.match(list.text, /Aceite neutro: 18 g/);
  assert.match(list.text, /Puré de papa: 240 g/);
  assert.doesNotMatch(list.text, /Chorizo/);
});

test("shopping never re-rounds the raw weight on hand, loses the method, or suggests buying a piece", () => {
  const brisket = getMeatCut("brisket");
  const options = { withSides: true };
  assert.equal(buildShoppingList(brisket, null, options), null);
  assert.equal(buildShoppingList(brisket, calculateAvailableMeat(brisket.id, 50, true), options), null);
  const have = calculateAvailableMeat(brisket.id, 1005, true, 200, { trimmed: true });
  const list = buildShoppingList(brisket, have, options);
  assert.match(list.meat, /Dispones de 1\.005 kg en crudo, ya recortado: 3 porciones/);
  assert.doesNotMatch(list.text, /Comprar:|brisket entero/);
  assert.match(list.text, /Frijoles cocidos: 270 g/);
  const ribs = getMeatCut("costilla-cerdo");
  const oven = calculateAvailableMeat(ribs.id, 4050, true, undefined, { variant: "horno" });
  const roasted = buildShoppingList(ribs, oven, { ...options, variant: "horno" });
  assert.match(roasted.title, /al horno · 8 personas/);
  assert.match(roasted.meat, /4\.05 kg en crudo con hueso/);
  assert.match(roasted.text, /Elotes: 4 pzas\./);
});
