import assert from "node:assert/strict";
import test from "node:test";
import { recipePreparations } from "../data/recipe-preparations.ts";
import { calculateMeat, calculateSide, COOK_CASES, getCookCase, MAX_GUESTS } from "../static/cook-cases.ts";
import { calculateFreeMeat, DEFAULT_MEAT_CUT, getMeatCut, MAX_PORTION_GRAMS, MEAT_CUTS, MIN_PORTION_GRAMS } from "../static/meat-portion.ts";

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
  assert.equal(basic.rawGrams, 1750);
  assert.equal(basic.purchaseLabel, "1.75 kg");
  assert.equal(basic.manual, false);
  assert.equal(calculateFreeMeat(DEFAULT_MEAT_CUT, 8, false).rawGrams, 2000);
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
  assert.equal(withSides.rawGrams, 2350);
  assert.equal(withSides.estimatedCookedGrams, 1645);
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
  assert.equal(brisket.estimatedCookedGrams, 2250);
  assert.equal(brisket.estimatedPortions, 15);
  assert.equal(brisket.estimatedSurplusGrams, 1650);
  assert.deepEqual(brisket.pieces, { count: 1, label: "brisket entero", referenceGrams: 5000, minGrams: 4500, maxGrams: 5500 });
  const bigger = calculateFreeMeat("brisket", 16, true);
  assert.equal(bigger.pieces.count, 1);
  assert.equal(bigger.rawGrams, 5350);
  assert.equal(calculateFreeMeat("brisket", 17, true).pieces.count, 2);
});

test("bone-in ribs buy full racks and the recipe batch means something different from a group estimate", () => {
  const pork = calculateFreeMeat("costilla-cerdo", 3, true);
  assert.equal(pork.cookedTargetGrams, 450);
  assert.equal(pork.pieces.count, 1);
  assert.equal(pork.rawGrams, 1350);
  assert.equal(pork.estimatedPortions, 3);
  assert.equal(calculateFreeMeat("costilla-cerdo", 8, true).rawGrams, 4050);
  const beef = calculateFreeMeat("costilla-res", 6, true);
  assert.equal(beef.rawGrams, 2500);
  assert.equal(beef.estimatedPortions, 6);
  const turkey = calculateFreeMeat("pavo-entero", 8, true);
  assert.equal(turkey.estimatedPortions, 12);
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
