import { recipeCardSrcSet } from "./card-images.ts";

const inkSubjects: Readonly<Record<number, string>> = {
  103: "carne asada en rebanadas",
  104: "un corte de ribeye sin hueso",
  105: "una hamburguesa de res en su pan",
  106: "un costillar de res con hueso",
  107: "un brisket ahumado",
  108: "un costillar de cerdo",
  109: "bisteces de lomo de cerdo asado",
  110: "cerdo deshebrado",
  111: "un pollo entero asado",
  112: "piezas de pollo asado con hueso",
  113: "pechuga de pollo sin hueso",
  114: "un pavo entero asado",
  115: "un filete de pescado a la parrilla",
  116: "camarones a la parrilla",
};

export function getRecipeIllustration(recipeId: number, placement: "card" | "sheet" = "sheet") {
  const subject = inkSubjects[recipeId];
  if (!subject) throw new Error(`Falta la ilustración de la receta ${recipeId}`);
  const src = `/editorial/recipe-illustrations/ink-r001/recipe-${recipeId}.jpg`;
  return {
    src,
    // A card is at most 150 CSS pixels wide. Sheets and print use the original.
    srcSet: placement === "card" ? recipeCardSrcSet(src) : undefined,
    sizes: placement === "card" ? "150px" : undefined,
    alt: `Ilustración a tinta de ${subject}`,
    width: 360,
    height: 240,
  };
}
