// These JPEGs are generated offline by scripts/resize-card-images.mjs.
export const productCardWidths = [120, 240, 360, 640, 960] as const;
export const recipeCardWidth = 450;

export function cardImagePath(original: string, width: number) {
  if (!original.endsWith(".jpg")) throw new Error(`Se esperaba una imagen JPEG: ${original}`);
  return `${original.slice(0, -4)}-${width}.jpg`;
}

export function productCardSrcSet(original: string) {
  return productCardWidths.map(width => `${cardImagePath(original, width)} ${width}w`).join(", ");
}

export function recipeCardSrcSet(original: string) {
  return `${cardImagePath(original, recipeCardWidth)} ${recipeCardWidth}w, ${original} 900w`;
}
