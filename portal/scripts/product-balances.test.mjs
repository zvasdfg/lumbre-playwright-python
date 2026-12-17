import assert from "node:assert/strict";
import test from "node:test";
import { productionProducts } from "../data/production-products.ts";
import { productIngredients } from "../static/product-profiles.ts";
import { ingredientContributions } from "../static/ingredient-contributions.ts";

test("las fichas conservan los sabores editoriales y añaden picor y aromas sin suponer pesos", () => {
  const expected = {
    "LMB-F-001": [[2, 1, 0, 1, 1], [2, 0, 0, 1, 1]],
    "LMB-F-002": [[2, 1, 0, 1, 2], [2, 0, 0, 1, 2]],
    "LMB-F-003": [[2, 2, 1, 1, 1], [2, 0, 0, 1, 2]],
    "LMB-F-004": [[2, 1, 2, 1, 1], [2, 0, 0, 2, 2]],
  };
  assert.equal(productionProducts.length, Object.keys(expected).length);
  for (const { details } of productionProducts) {
    const profiles = details.components.map(item => productIngredients.get(item.id));
    const charts = ingredientContributions(profiles);
    assert.deepEqual(charts.map(chart => chart.rows.map(row => row.level)), expected[details.productCode]);
    assert.deepEqual(charts, ingredientContributions(profiles.reverse()));
  }
});

test("un dato ausente no se sustituye por cero ni se interpola con los demás", () => {
  const garlic = productIngredients.get("ajo_granulado");
  const [tastes, aromas] = ingredientContributions([garlic, { ...garlic, salado: null }]);
  assert.equal(tastes.rows.find(row => row.axis === "salado").level, null);
  assert.equal(aromas.rows.find(row => row.axis === "ahumado").level, 0);
  for (const profiles of [[], [garlic, undefined]]) {
    assert.ok(ingredientContributions(profiles).every(chart => chart.rows.every(row => row.level === null)));
  }
});
