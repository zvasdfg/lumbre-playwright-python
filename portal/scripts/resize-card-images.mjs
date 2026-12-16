// Optional macOS maintenance command, never part of build or deploy:
// node --experimental-strip-types portal/scripts/resize-card-images.mjs
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { cardImagePath, productCardWidths, recipeCardWidth } from "../data/card-images.ts";
import { productionProducts } from "../data/production-products.ts";
import { QUICK_COOKS } from "../data/quick-cooks.ts";
import { getRecipeIllustration } from "../data/recipe-illustrations.ts";

const localPath = url => fileURLToPath(new URL(`../public${url}`, import.meta.url));
// Use the official standalone symbol, not the logo with the wordmark.
execFileSync("/usr/bin/sips", [
  "--resampleHeightWidthMax", "192", localPath("/brand/lumbre-mark-red.png"),
  "--out", localPath("/brand/lumbre-mark-header.png"),
]);

function resize(original, width) {
  const target = cardImagePath(original, width);
  execFileSync("/usr/bin/sips", [
    "-s", "format", "jpeg", "-s", "formatOptions", "82", "--resampleHeightWidthMax", String(width),
    localPath(original), "--out", localPath(target),
  ]);
  console.log(target);
}

for (const { details } of productionProducts) {
  for (const width of productCardWidths) resize(details.image, width);
}
for (const { recipeId } of QUICK_COOKS) resize(getRecipeIllustration(recipeId).src, recipeCardWidth);
