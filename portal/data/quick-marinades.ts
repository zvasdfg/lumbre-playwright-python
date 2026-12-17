import { hasGramPrecision, measure, tbsp, tsp } from "./kitchen-measures.ts";

export type QuickMarinade = {
  label: string;
  meatGrams: number;
  ingredients: readonly string[];
  steps: readonly string[];
  source: { title: string; url: string };
};

const safetySource = {
  title: "USDA FSIS · marinar en frío y desechar la marinada usada",
  url: "https://ask.fsis.usda.gov/article/How-long-can-meat-and-poultry-be-marinated",
};

// Seasoning is a finished Lumbre product, not a recipe for the seasoning.
// The times below are culinary suggestions, not a safety treatment.
type MarinadeTemplate = Omit<QuickMarinade, "ingredients"> & { ingredients: (scale: number) => string[] };
const marinade = (label: string, ingredients: MarinadeTemplate["ingredients"], minutes: string): MarinadeTemplate => ({
  label, meatGrams: 500, ingredients,
  steps: [
    "Mezcla los ingredientes del marinado. Cubre la carne y refrigera tapada.",
    `Deja marinar ${minutes} min en el refrigerador. Escurre la carne y desecha el líquido que estuvo en contacto con ella cruda.`,
    "Sigue la cocción indicada en la receta. Omite el sazonado en seco: ya usaste el sazonador en el marinado.",
  ],
  source: safetySource,
});

const recipes: Readonly<Record<string, MarinadeTemplate>> = {
  "res-sin-hueso": marinade("Marinado de naranja y ajo", scale => [
    tbsp(2 * scale, "jugo de naranja"), tbsp(scale, "aceite"), measure(scale, "diente de ajo rallado", "dientes de ajo rallado"),
    "Sazonador para res Lumbre (LMB-F-002), al gusto en lugar de sal",
  ], "20–30"),
  "pollo-sin-hueso": marinade("Marinado de limón y orégano", scale => [
    tbsp(scale, "jugo de limón"), tbsp(2 * scale, "aceite"), tsp(scale / 2, "orégano seco"),
    "Sazonador para pollo Lumbre (LMB-F-004), al gusto en lugar de sal",
  ], "20–30"),
  "cerdo-sin-hueso": marinade("Marinado de mostaza y vinagre de manzana", scale => [
    tbsp(scale, "mostaza"), tbsp(scale, "aceite"), tbsp(scale, "vinagre de manzana"),
    "Sazonador para cerdo Lumbre (LMB-F-003), al gusto en lugar de sal",
  ], "20–30"),
};

export function getQuickMarinade(id: string, rawGrams?: number): QuickMarinade | undefined {
  if (!Object.hasOwn(recipes, id)) return undefined;
  const recipe = recipes[id];
  const meatGrams = rawGrams ?? recipe.meatGrams;
  if (!hasGramPrecision(meatGrams) || meatGrams <= 0) return undefined;
  return { ...recipe, meatGrams, ingredients: recipe.ingredients(meatGrams / recipe.meatGrams) };
}
