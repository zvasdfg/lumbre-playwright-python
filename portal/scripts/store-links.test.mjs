import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { productStoreUrl, storeUrl } from "../static/store-links.ts";
import { productionProducts, productionArchiveRecord } from "../data/production-products.ts";
import { productCardSrcSet } from "../data/card-images.ts";
import { QUICK_COOKS } from "../data/quick-cooks.ts";
import { getRecipeIllustration } from "../data/recipe-illustrations.ts";
import { PORTAL_SECTIONS } from "../static/portal-navigation.ts";

test("all four production rubs use the current owner-approved 99 MXN unit price", () => {
  assert.equal(productionProducts.length, 4);
  for (const product of productionProducts) {
    assert.equal(product.price, 99, product.details.productCode);
  }
});

test("production covers use the current 150 g packaging and keep the original assets", () => {
  const manifest = JSON.parse(readFileSync(new URL("../data/product-images-r016.json", import.meta.url), "utf8"));
  assert.equal(manifest.records.length, 4);
  for (const product of productionProducts) {
    const code = product.details.productCode.toLowerCase();
    assert.equal(product.details.image, `/editorial/products/${code === "lmb-f-004" ? "r016" : "r015"}/${code}.jpg`);
    assert.equal(product.details.netContent, "150 g");
    const cover = readFileSync(new URL(`../public${product.details.image}`, import.meta.url));
    assert.equal(cover.subarray(0, 2).toString("hex"), "ffd8");
    const record = manifest.records.find(row => row.productCode === product.details.productCode);
    assert.equal(record.image, product.details.image);
    assert.equal(record.netContent, product.details.netContent);
    assert.equal(record.labelBackground, "#FFFFFF");
    assert.equal(record.sha256, createHash("sha256").update(cover).digest("hex"));
    assert.ok(readFileSync(new URL(`../public/editorial/products/r011/${code}.jpg`, import.meta.url)).length > 0);
    assert.ok(readFileSync(new URL(`../public/editorial/products/${code}.jpeg`, import.meta.url)).length > 0);
    assert.ok(readFileSync(new URL(`../public/editorial/products/r008/${code}.jpg`, import.meta.url)).length > 0);
  }
});

test("responsive product and recipe thumbnails are smaller JPEGs at the advertised sizes", () => {
  const read = path => readFileSync(new URL(`../public${path}`, import.meta.url));
  function checkCard(original, srcSet, ratio) {
    const candidates = srcSet.split(", ").map(item => item.split(" "));
    assert.ok(candidates.some(([path]) => path !== original));
    for (const [path, descriptor] of candidates) {
      if (path === original) continue;
      const image = read(path);
      assert.ok(image.length < read(original).length, path);
      // Baseline JPEG start-of-frame stores height and width after the sample precision.
      const frame = image.indexOf(Buffer.from([0xff, 0xc0]));
      assert.ok(frame >= 0, path);
      const width = image.readUInt16BE(frame + 7);
      assert.equal(`${width}w`, descriptor, path);
      assert.equal(width / image.readUInt16BE(frame + 5), ratio, path);
    }
  }
  for (const { details } of productionProducts) checkCard(details.image, productCardSrcSet(details.image), 1);
  for (const { recipeId } of QUICK_COOKS) {
    const card = getRecipeIllustration(recipeId, "card");
    const sheet = getRecipeIllustration(recipeId);
    assert.equal(sheet.src, card.src);
    assert.equal(sheet.srcSet, undefined);
    checkCard(card.src, card.srcSet, 1.5);
  }
});

test("chicken declaration, public archive and description include ground pasilla without inventing proportions", () => {
  const chicken = productionProducts.find(product => product.details.productCode === "LMB-F-004");
  const expected = ["sal_mar_gruesa", "pimienta_negra", "ajo_granulado", "comino", "sumac", "chile_pasilla"];
  assert.deepEqual(chicken.details.components.map(item => item.id), expected);
  assert.match(chicken.details.description, /comino, sumac y chile pasilla molido/);
  const archived = productionArchiveRecord({...chicken, createdAt:"2026-12-02", active:true});
  assert.deepEqual(archived.componentes.map(item => item.id), expected);
  assert.equal(archived.producto.contenido_neto, "150 g");
  assert.ok(chicken.details.components.every(item => !('grams' in item) && !('percentage' in item)));
});

test("each production rub links to its matching Tiendanube product", () => {
  const urls = ["001", "002", "003", "004"].map(code => {
    const url = new URL(productStoreUrl(`LMB-F-${code}`));
    assert.equal(url.origin, "https://lumbre16.mitiendanube.com");
    assert.ok(url.pathname.startsWith(`/productos/lmb-f-${code}-`));
    assert.ok(url.pathname.includes("-150-g-"));
    assert.ok(!url.pathname.includes("-200-g-"));
    return url.href;
  });
  assert.equal(new Set(urls).size, 4);
});
test("unknown product falls back to the catalog, never a broken product", () => {
  assert.equal(productStoreUrl("UNKNOWN"), storeUrl);
});
test("store is the first section and first destination in both navigation menus", () => {
  const portal = readFileSync(new URL("../static/portal.tsx", import.meta.url), "utf8");
  assert.match(portal, /<main id="inicio" data-app-ready="true"(?=\s|>)/);
  assert.match(portal.match(/<section\b[^>]*>/)?.[0] ?? "", /id="tienda"/);
  assert.equal((portal.match(/id="tienda"/g) ?? []).length, 1);
  assert.deepEqual(PORTAL_SECTIONS.map(([id]) => id), ["tienda", "recetas", "carne", "planificador", "laboratorio", "metodo"]);
  assert.match(portal, /<nav aria-label="Navegación principal">\s*\{sectionLinks\}/);
  assert.match(portal, /<nav aria-label="Secciones del portal">\{sectionLinks\}/);
  assert.match(portal, /priority=\{index === 0\}/);
});
test("compact storefront has one page title, discoverable tools and explicit product actions", () => {
  const portal = readFileSync(new URL("../static/portal.tsx", import.meta.url), "utf8");
  assert.equal((portal.match(/<h1\b/g) ?? []).length, 1);
  assert.match(portal, /<h1 id="store-title">Sazonadores para cocinar al fuego\.<\/h1>/);
  assert.match(portal, /Cuatro mezclas\. Encuentra la tuya\./);
  assert.doesNotMatch(portal, /className="hero-photo"/);
  assert.match(portal, /className="product-purchase"/);
  assert.match(portal, /aria-label=\{`Comprar \$\{product.name\} en la tienda`\}/);
  assert.match(portal, /className="product-title"/);
  assert.match(portal, /product-image-open/);
  assert.match(portal, /className="product-card-open product-visual"/);
  assert.doesNotMatch(portal, /Ver imagen y ficha de/);
  assert.equal((portal.match(/id="store-availability"/g) ?? []).length, 1);
  assert.match(portal, /aria-label="Herramientas de Lumbre"/);
  assert.doesNotMatch(portal, /className="product-(?:description|ingredients)"/);
  assert.match(portal, /<header\b[^>]*>[\s\S]*?<FireAlmanac\b[^>]*\/>\s*<\/div>[\s\S]*?<\/header>/);
});
