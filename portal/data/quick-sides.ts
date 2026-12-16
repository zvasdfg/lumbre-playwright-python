import { QUICK_COOKS } from "./quick-cooks.ts";
import { measure, tbsp, tsp } from "./kitchen-measures.ts";

export type QuickSideRecipe = {
  label: string;
  servings: number;
  ingredients: readonly string[];
  steps: readonly string[];
  source?: { title: string; url: string };
};

type SideTemplate = Omit<QuickSideRecipe, "ingredients" | "servings"> & {
  ingredients: (scale: number, amount: number, custom: boolean) => string[];
};
const side = (label: string, ingredients: SideTemplate["ingredients"], steps: readonly string[], source?: QuickSideRecipe["source"]): SideTemplate =>
  ({ label, ingredients, steps, ...(source ? { source } : {}) });
const lemon = (count: number) => measure(count, "limón", "limones");
const garlic = (count: number) => measure(count, "diente de ajo", "dientes de ajo");
const sides = new Map(QUICK_COOKS.flatMap(cook => cook.sides.map(item => [item.id, item] as const)));
const baseServings = 4;

// The calculator counts the finished side (e.g. cooked rice), not necessarily
// its raw ingredients. Use the exact purchase amount only for like-for-like items.
const recipes: Readonly<Record<string, SideTemplate>> = {
  tortillas: side("Tortillas de maíz", (_, count) => [`${count} tortillas de maíz`], [
    "Calienta por tandas en comal seco, unos segundos por lado. Apílalas en un paño limpio para que sigan suaves.",
  ]),
  cebollitas: side("Cebollitas cambray", (scale, count) => [
    `${count} cebollitas cambray`, tbsp(scale, "aceite"), lemon(scale), "Sal al gusto",
  ], [
    "Retira las raíces y deja parte del tallo. Pincela las cebollitas con aceite.",
    "Ásalas a fuego medio de 8 a 12 min, girándolas hasta que doren y se ablanden. Termina con limón y sal.",
  ]),
  nopales: side("Nopales asados", scale => [
    `${400 * scale} g de nopales limpios`, tbsp(scale, "aceite"), lemon(scale), "Sal al gusto",
  ], [
    "Pincela los nopales y ásalos a fuego medio de 4 a 6 min por lado, hasta que estén tiernos y tengan marcas.",
    "Córtalos en tiras y termina con limón y sal.",
  ]),
  salsa: side("Salsa tatemada", scale => [
    `${150 * scale} g de jitomate`, scale === 1 ? "¼ de cebolla chica (unos 25 g)" : `${25 * scale} g de cebolla`,
    garlic(scale), measure(scale / 2, "chile serrano", "chiles serranos") + " (o al gusto)", "Sal al gusto",
  ], [
    "Tatema los vegetales en un comal seco; retira el ajo y el chile en cuanto doren. Deja el jitomate hasta que se ablande.",
    "Pela el ajo. Machaca todo en molcajete o licúa a pulsos, con textura. Prueba y ajusta la sal.",
  ]),
  frijoles: side("Frijoles cocidos", (scale, grams) => [
    `${grams} g de frijoles cocidos y escurridos`, `${80 * scale} ml de caldo de frijol o agua`,
    scale === 1 ? "¼ de cebolla chica picada" : `${25 * scale} g de cebolla picada`, tsp(scale, "aceite"), "Sal al gusto",
  ], [
    "Sofríe la cebolla en el aceite hasta que se suavice.",
    "Añade los frijoles y el caldo; deja hervir suavemente 5 min. Machaca una cucharada de frijoles para espesar y ajusta la sal.",
  ]),
  elotes: side("Elotes asados", (scale, count) => [
    measure(count, "elote", "elotes") + " sin hojas ni barbas", tbsp(scale, "aceite"), lemon(scale), "Sal al gusto",
  ], [
    "Pincela con aceite y asa a fuego medio. Gira cada pocos minutos hasta que los granos estén tiernos y se doren por partes.",
    "Corta cada elote en dos porciones y sirve con limón y sal.",
  ]),
  col: side("Ensalada de col", scale => [
    `${230 * scale} g de col finamente rebanada`, `${60 * scale} g de zanahoria rallada`,
    tbsp(2 * scale, "mayonesa"), tbsp(scale, "vinagre de manzana"), "Sal y pimienta al gusto",
  ], [
    "Mezcla la mayonesa con el vinagre, la sal y la pimienta. Incorpora la col y la zanahoria.",
    "Refrigera al menos 15 min para integrar el aderezo. Sirve fría.",
  ]),
  papas: side("Papas doradas a la parrilla", (scale, grams, custom) => [
    `${custom ? grams : 500} g de papas`, tbsp(scale, "aceite"), "Sal o Sazonador Multiuso Lumbre (LMB-F-001), al gusto",
  ], [
    "Corta las papas en cubos de unos 2 cm. Hiérvelas 7–8 min hasta que empiecen a suavizarse y escúrrelas bien.",
    "Mezcla con aceite y dora en una plancha o canastilla de parrilla a fuego medio de 10 a 15 min, volteando hasta que se ablanden por dentro. Sazona al final.",
  ]),
  limon: side("Limones", (_, count) => [lemon(count)], [
    "Lava y corta en gajos. Sírvelos aparte para que cada quien exprima limón sobre el pescado o los camarones al comer.",
  ]),
  arroz: side("Arroz blanco", scale => [
    `${150 * scale} g de arroz blanco de grano largo`, `${300 * scale} ml de agua`, tsp(scale, "aceite"), "Sal al gusto",
  ], [
    "Enjuaga y escurre el arroz. Ponlo en una olla con el agua, el aceite y la sal; lleva a hervor.",
    "Tapa y cocina a fuego bajo de 15 a 18 min, hasta que absorba el agua. Apaga, reposa tapado 5 min y separa los granos con un tenedor.",
  ]),
  verduras: side("Verduras asadas", scale => [
    `${450 * scale} g en total de calabacita, pimiento y cebolla`, tbsp(scale, "aceite"), "Sal o Sazonador Multiuso Lumbre (LMB-F-001), al gusto",
  ], [
    "Corta las verduras en tiras de grosor similar y mezcla con el aceite.",
    "Asa en una plancha o canastilla a fuego medio de 8 a 12 min, moviendo para dorar parejo. Sazona al retirar.",
  ]),
  pure: side("Puré de papa", scale => [
    `${500 * scale} g de papas`, `${80 * scale} ml de leche`, `${25 * scale} g de mantequilla`, "Sal al gusto",
  ], [
    "Pela y corta las papas. Hierve hasta que un tenedor entre con facilidad y escurre bien.",
    "Machaca en la olla. Añade la mantequilla y la leche tibia poco a poco, hasta la consistencia que prefieras; ajusta la sal.",
  ]),
  chorizo: side("Chorizo fresco", (_, grams) => [`${grams} g de chorizo fresco de cerdo`], [
    "Cocina los chorizos enteros en una plancha o sartén a fuego medio, girándolos. Confirma 71 °C en el centro con un termómetro.",
    "Sírvelos en trozos como guarnición para los tacos; no sustituyen el corte principal.",
  ], { title: "FoodSafety.gov · temperatura interna para salchichas de cerdo", url: "https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures" }),
  pan: side("Panes para servir", (_, count) => [measure(count, "pan para sándwich o telera chica", "panes para sándwich o teleras chicas")], [
    "Abre y tuesta solo el lado cortado justo antes de rellenar, para conservar suave el exterior.",
  ]),
};

export function getQuickSideRecipe(id: string, guests?: number): QuickSideRecipe | undefined {
  const item = sides.get(id);
  const servings = guests ?? baseServings;
  if (!item || !Object.hasOwn(recipes, id) || !Number.isInteger(servings) || servings <= 0) return undefined;
  const recipe = recipes[id];
  const amount = item.perPerson * servings;
  const quantity = item.unit === "pzas." ? Math.ceil(amount) : amount;
  // Oil and lime for corn scale with the actual ears, including the last half portion.
  const scale = quantity / (item.perPerson * baseServings);
  return { ...recipe, servings, ingredients: recipe.ingredients(scale, quantity, guests !== undefined) };
}
