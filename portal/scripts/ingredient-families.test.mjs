import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { familyLabel, orderIngredientFamilies } from "../static/ingredient-family-presentation.ts";
import { ingredientObservations } from "../data/ingredient-observations.ts";
import { ingredientTones } from "../data/ingredient-tones.ts";

test("laboratory families follow cooking order without dropping catalog families", () => {
  const catalog = new URL("../data/ingredientes/", import.meta.url);
  const families = [...new Set(readdirSync(catalog).filter(file => file.endsWith(".json"))
    .map(file => JSON.parse(readFileSync(new URL(file, catalog), "utf8")).familia))];
  const original = [...families];
  assert.deepEqual(orderIngredientFamilies(families), [
    "Sal", "Pimienta", "Allium", "Endulzante", "Chile", "Hierba",
    "Semilla_aromatica", "Citrico", "Especia_calida", "Umami", "Tostado",
  ]);
  assert.deepEqual(families, original);
  assert.deepEqual(orderIngredientFamilies(["Otra_familia", "Umami", "Sal"]), ["Sal", "Umami", "Otra_familia"]);
});

test("family labels explain less familiar ingredient groups", () => {
  assert.equal(familyLabel("Especia_calida"), "Canela, clavo y otras especias");
  assert.equal(familyLabel("Semilla_aromatica"), "Aromáticos");
  assert.equal(familyLabel("Tostado"), "Tostados: café y cacao");
  assert.equal(familyLabel("Otra_familia"), "Otra familia");
});

test("each ingredient ships a distinct, bounded observation plate and useful captions", () => {
  const catalog = new URL("../data/ingredientes/", import.meta.url);
  const art = new URL("../public/editorial/ingredient-illustrations/observation-r001/", import.meta.url);
  const ids = readdirSync(catalog).filter(file => file.endsWith(".json"))
    .map(file => JSON.parse(readFileSync(new URL(file, catalog), "utf8")).id);
  const expected = ids.map(id => `${id}.jpg`).sort();
  assert.deepEqual(Object.keys(ingredientObservations).sort(), ids.toSorted());
  assert.deepEqual(readdirSync(art).sort(), expected);
  for (const id of ids) {
    const { overview, detail, anchor } = ingredientObservations[id];
    assert.ok(overview.trim() && detail.trim(), `${id} needs two descriptive views`);
    if (anchor) {
      const [x, y] = anchor;
      assert.ok(x > 0 && x < 174 && y > 0 && y < 200, `${id} callout must target view A`);
    }
  }
  const hashes = expected.map(file => {
    const bytes = readFileSync(new URL(file, art));
    assert.equal(bytes.readUInt16BE(0), 0xffd8, `${file} must be a JPEG`);
    assert.ok(bytes.length < 160 * 1024, `${file} exceeds the mobile image budget`);
    return createHash("sha256").update(bytes).digest("hex");
  });
  assert.equal(new Set(hashes).size, ids.length, "ingredients may not reuse an illustration");
});

const rgb = (hex) => [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16));

test("observation tones retain quiet colors and readable ink for the full catalog", () => {
  assert.deepEqual(Object.keys(ingredientTones).sort(), Object.keys(ingredientObservations).sort());
  for (const [id, { label, ink, swatch }] of Object.entries(ingredientTones)) {
    assert.ok(label.trim(), `${id} needs a text alternative for the tone`);
    assert.match(ink, /^#[0-9a-f]{6}$/i);
    assert.match(swatch, /^#[0-9a-f]{6}$/i);
    const c = rgb(ink).map(value => value / 255);
    const lin = c.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    const luminance = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    assert.ok(1.05 / (luminance + 0.05) >= 4.5, `${id} ink must stay dark against white`);
    const swatchRgb = rgb(swatch);
    assert.ok(Math.max(...swatchRgb) - Math.min(...swatchRgb) <= 82, `${id} swatch must stay muted`);
  }
  const pepperIds = ["pimienta_negra", "pimienta_blanca", "pimienta_verde", "pimienta_rosa", "pimienta_larga", "granos_paraiso"];
  assert.equal(new Set(pepperIds.map(id => ingredientTones[id].swatch.toLowerCase())).size, pepperIds.length);
});
