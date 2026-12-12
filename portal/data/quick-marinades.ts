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
const marinade = (label: string, ingredients: readonly string[], minutes: string): QuickMarinade => ({
  label, meatGrams: 500, ingredients,
  steps: [
    "Mezcla los ingredientes del marinado. Cubre la carne y refrigera tapada.",
    `Deja marinar ${minutes} min en el refrigerador. Escurre la carne y desecha el líquido que estuvo en contacto con ella cruda.`,
    "Sigue la cocción indicada en la receta. Omite el sazonado en seco: ya usaste el sazonador en el marinado.",
  ],
  source: safetySource,
});

const recipes: Readonly<Record<string, QuickMarinade>> = {
  "res-sin-hueso": marinade("Marinado de naranja y ajo", [
    "2 cucharadas de jugo de naranja", "1 cucharada de aceite", "1 diente de ajo rallado", "Sazonador para res Lumbre (LMB-F-002), al gusto en lugar de sal",
  ], "20–30"),
  "pollo-sin-hueso": marinade("Marinado de limón y orégano", [
    "1 cucharada de jugo de limón", "2 cucharadas de aceite", "½ cucharadita de orégano seco", "Sazonador para pollo Lumbre (LMB-F-004), al gusto en lugar de sal",
  ], "20–30"),
  "cerdo-sin-hueso": marinade("Marinado de mostaza y vinagre de manzana", [
    "1 cucharada de mostaza", "1 cucharada de aceite", "1 cucharada de vinagre de manzana", "Sazonador para cerdo Lumbre (LMB-F-003), al gusto en lugar de sal",
  ], "20–30"),
};

export const getQuickMarinade = (id: string): QuickMarinade | undefined => Object.hasOwn(recipes, id) ? recipes[id] : undefined;
