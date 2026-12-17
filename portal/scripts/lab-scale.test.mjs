import test from "node:test";
import assert from "node:assert/strict";
import { fitsScale, labSteps, toBatch } from "../static/lab-scale.ts";
import { validAmounts } from "../static/lab-formula.ts";

const mix = amounts => ({ ids: Object.keys(amounts), amounts });

test("normalization is deterministic, stable at every precision and does not rewrite source", () => {
  const thirds = mix({ a: 1, b: 1, c: 1 });
  assert.deepEqual(toBatch(thirds).amounts, { a: 33.34, b: 33.33, c: 33.33 });
  assert.deepEqual(toBatch(thirds, 1).amounts, { a: 34, b: 33, c: 33 });
  assert.deepEqual(thirds.amounts, { a: 1, b: 1, c: 1 });
  assert.deepEqual(toBatch(mix({ a: .01, b: 199.99 }), 1).amounts, { a: 1, b: 99 });
  assert.deepEqual(toBatch(mix({ a: 150, b: 50 })).amounts, { a: 75, b: 25 });
});

test("only valid, weighable components are normalized", () => {
  for (const a of [-1, 0, NaN, .001, Infinity, 201]) assert.equal(toBatch(mix({ a, b: 3 })), null);
  for (const step of [0, -1, .05, .001, 10]) assert.equal(toBatch(mix({ a: 1, b: 3 }), step), null);
  assert.equal(toBatch(mix({ a: 1 })), null);
  assert.equal(toBatch({ ids: ["a", "a"], amounts: { a: 1 } }), null);
});

test("2 to 12 components: ties, skewed weights and rounding always close at exactly 100 g", () => {
  for (const step of labSteps) for (let count = 2; count <= 12; count++) {
    for (let seed = 0; seed <= 60; seed++) {
      const ids = Array.from({ length: count }, (_, i) => String(i));
      const amounts = Object.fromEntries(ids.map((id, i) => [id, (1 + (seed * i * 113) % 15000) / 100]));
      const batch = toBatch({ ids, amounts }, step);
      assert.ok(validAmounts(ids, batch.amounts, "g"));
      assert.ok(fitsScale(batch, step));
      assert.deepEqual(toBatch(batch, step), batch);
    }
  }
});
