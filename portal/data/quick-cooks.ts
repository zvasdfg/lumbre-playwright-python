import type { Goal, Method, Surface } from "../static/fire-plan-model.ts";

export type QuickCookSide = { id: string; label: string; perPerson: number; unit: "g" | "pzas."; optional?: true };
type QuickCookGroup = "Res" | "Cerdo" | "Pollo y pavo" | "Pescados y mariscos";
type ProductCode = "LMB-F-001" | "LMB-F-002" | "LMB-F-003" | "LMB-F-004";
type MeatSource = { title: string; url: string };
export type MeatYield = { percent: number; basis: string; source: MeatSource };
type WholePiece = { singular: string; plural: string; referenceGrams: number; maxGrams?: number; minGrams?: number; source?: MeatSource };

export type QuickCook = {
  id: string;
  label: string;
  group: QuickCookGroup;
  recipeId: number;
  recipeBatch: { rawGrams: number; servings: number; oilGrams?: number; burgerBun?: true };
  purchaseCut?: string;
  description: string;
  productCode: ProductCode;
  cookedGramsWithSides: number;
  cookedGramsWithoutSides?: number;
  yield: MeatYield;
  ovenYield?: MeatYield;
  trimmedYield?: MeatYield;
  boneIn?: true;
  wholePiece?: WholePiece;
  note?: string;
  sides: readonly QuickCookSide[];
  fire: { goal: Goal; method: Method; tempC: number; hours: number; surface?: Surface };
};

const side = (id: string, label: string, perPerson: number, unit: QuickCookSide["unit"], optional?: true): QuickCookSide =>
  ({ id, label, perPerson, unit, optional });

const tortillas = side("tortillas", "Tortillas de maíz", 3, "pzas.");
const cebollitas = side("cebollitas", "Cebollitas cambray", 3, "pzas.");
const nopales = side("nopales", "Nopales asados", 90, "g");
const salsa = side("salsa", "Salsa tatemada", 35, "g");
const frijoles = side("frijoles", "Frijoles cocidos", 90, "g");
const elotes = side("elotes", "Elotes", 0.5, "pzas.");
const col = side("col", "Ensalada de col", 80, "g");
const papas = side("papas", "Papas", 120, "g");
const limon = side("limon", "Limones", 0.5, "pzas.");
const arroz = side("arroz", "Arroz cocido", 100, "g");
const verduras = side("verduras", "Verduras asadas", 100, "g");
const puré = side("pure", "Puré de papa", 120, "g");

const asar = (method: Method, tempC: number, minutes: number, surface?: Surface): QuickCook["fire"] =>
  ({ goal: "asar", method, tempC, hours: minutes / 60, surface });
const ahumar = (hours: number): QuickCook["fire"] => ({ goal: "ahumar", method: "indirecto", tempC: 125, hours });
const hornear = (tempC: number, hours: number): QuickCook["fire"] =>
  ({ goal: "hornear", method: "indirecto", tempC, hours, surface: "bandeja" });

const foodBuyingGuide = {
  title: "USDA Food Buying Guide · peso comprado y porción comestible",
  url: "https://foodbuyingguide.fns.usda.gov/files/Reports/USDA_FBG_Section1_MeatsAndMeatAlternatesYieldTable.pdf",
};
const cookingYields = {
  title: "USDA ARS · tablas de rendimiento al cocinar",
  url: "https://www.ars.usda.gov/ARSUserFiles/80400525/Data/retn/USDA_CookingYields_MeatPoultry.pdf",
};
const porkRibs = {
  title: "Weber · costillares de lomo para 8–10 personas",
  url: "https://www.weber.com/US/en/blog/grilling-inspiration/best-on-the-block-baby-back-ribs/weber-29701.html",
};
const yieldFrom = (percent: number, source: MeatSource, basis: string): MeatYield => ({ percent, source, basis });

// The recipe and the shopping list share the required ingredients. Oil is for
// the full raw batch; a hamburger uses one bun per serving, even for a double.
const beefPlateBatch = { rawGrams: 2500, servings: 6 };
const brisketBatch = { rawGrams: 5000, servings: 16 };
const porkRackBatch = { rawGrams: 1350, servings: 2 };
const porkShoulderBatch = { rawGrams: 2400, servings: 8 };
const wholeChickenBatch = { rawGrams: 1500, servings: 4, oilGrams: 12 };
const wholeTurkeyBatch = { rawGrams: 4000, servings: 10, oilGrams: 18 };

// One shared preparation per choice. Portions are Lumbre planning assumptions, not USDA serving sizes.
// Yield is edible cooked weight / raw weight purchased; BBQ approximations are explicitly marked.
// Side amounts are a Lumbre menu suggestion, not mandatory ingredients or universal portions.
export const QUICK_COOKS: readonly QuickCook[] = [
  { id: "res-sin-hueso", label: "Carne asada · arrachera o bistec", group: "Res", recipeId: 103, recipeBatch: { rawGrams: 900, servings: 4, oilGrams: 10 }, productCode: "LMB-F-002",
    description: "Carne asada directa para rebanar y compartir con tortillas, nopales y salsa.", cookedGramsWithSides: 150,
    yield: yieldFrom(68, cookingYields, "Usamos la arrachera exterior limpia a la parrilla como referencia. El bistec y la arrachera interior pueden rendir distinto."),
    sides: [tortillas, nopales, salsa, side("chorizo", "Chorizo fresco", 50, "g", true)], fire: asar("directo", 220, 20) },
  { id: "ribeye", label: "Ribeye sin hueso", group: "Res", recipeId: 104, recipeBatch: { rawGrams: 800, servings: 4, oilGrams: 10 }, productCode: "LMB-F-002",
    description: "Dora el ribeye en directo y termina lejos de las brasas. Sirve con cebollitas, nopales y tortillas.", cookedGramsWithSides: 160,
    yield: yieldFrom(82, cookingYields, "Promedio para ribeye sin hueso y sin grasa exterior a la parrilla. El punto de cocción y la grasa que dejes en el plato cambian el resultado."),
    sides: [tortillas, cebollitas, nopales], fire: asar("dos_zonas", 220, 20) },
  { id: "res-molida", label: "Hamburguesas", group: "Res", recipeId: 105, recipeBatch: { rawGrams: 600, servings: 4, oilGrams: 8, burgerBun: true }, productCode: "LMB-F-002",
    purchaseCut: "carne molida de res",
    description: "Hamburguesas de res a la parrilla, con papas o ensalada de col.", cookedGramsWithSides: 100, cookedGramsWithoutSides: 200,
    yield: yieldFrom(69, cookingYields, "Carne molida de res con 12–22 % de grasa a la parrilla. Calculamos unos 100 g cocidos por hamburguesa y una doble sin guarniciones."),
    note: "El peso se refiere a carne molida cruda, sin incluir pan ni rellenos.", sides: [papas, col], fire: asar("directo", 220, 20) },
  { id: "costilla-res", label: "Costillar de res", group: "Res", recipeId: 106, recipeBatch: beefPlateBatch, productCode: "LMB-F-002",
    description: "Costillas de res ahumadas en placa. Usa la sonda para confirmar la ternura.", cookedGramsWithSides: 150, boneIn: true,
    yield: yieldFrom(38, {
      title: "National Beef · placa de tres huesos, 123A",
      url: "https://www.nationalbeef.com/wp-content/uploads/2025/10/Project-BBQ_OpportunityGuide_ShortRibs.pdf#page=4",
    }, "En una prueba de ahumado la placa cocida pesó el 67 % del peso crudo con el hueso y el 38 % ya deshuesada. Usamos directamente el segundo valor."),
    wholePiece: { singular: "placa", plural: "placas", referenceGrams: beefPlateBatch.rawGrams, source: {
      title: "Traeger · peso de referencia para costillas de res de tres huesos", url: "https://www.traeger.com/recipes/bbq-beef-ribs",
    } },
    note: "El peso de compra incluye el hueso.", sides: [frijoles, elotes], fire: ahumar(9) },
  { id: "brisket", label: "Brisket", group: "Res", recipeId: 107, recipeBatch: brisketBatch, productCode: "LMB-F-002",
    description: "Pecho de res ahumado, rebanado contra la fibra, con frijoles y ensalada de col.", cookedGramsWithSides: 150,
    yield: yieldFrom(50, {
      title: "Texas A&M · brisket entero para BBQ",
      url: "https://meat.tamu.edu/texas-bbq/meat-selection/",
    }, "Partimos del peso antes de limpiar. La referencia incluye el recorte y el ahumado; una pieza con más grasa puede rendir menos."),
    trimmedYield: yieldFrom(60, {
      title: "Johnston y colaboradores · brisket ya recortado, tabla 4",
      url: "https://www.iastatedigitalpress.com/mmb/article/18281/galley/16328/view/#page=7",
    }, "Peso después de recortar la grasa exterior, antes de ahumar. Estimación sobre la pieza limpia con unos 6 mm de grasa. No descontamos otra vez el recorte."),
    wholePiece: { singular: "brisket entero", plural: "briskets enteros", referenceGrams: brisketBatch.rawGrams, minGrams: 4500, maxGrams: 5500, source: {
      title: "Weber · brisket entero con flat y point", url: "https://www.weber.com/GB/en/recipes/beef/beginner-brisket/weber-175674.html",
    } },
    note: "Los tiempos de la receta corresponden al pecho entero, con plano y punta. Una pieza parcial necesita otra referencia de cocción.", sides: [frijoles, col], fire: ahumar(12) },
  { id: "costilla-cerdo", label: "Costillar de cerdo", group: "Cerdo", recipeId: 108, recipeBatch: porkRackBatch, productCode: "LMB-F-003",
    description: "Costillas tiernas a fuego indirecto, con elote y ensalada de col. El glaseado BBQ es opcional.", cookedGramsWithSides: 180, boneIn: true,
    yield: yieldFrom(35, porkRibs, "Estimación conservadora de Lumbre para ahumado prolongado. Weber usa cuatro costillares para 8–10 personas, no mide este porcentaje."),
    ovenYield: yieldFrom(39, foodBuyingGuide, "Estimación de Lumbre para horno. Tomamos como referencia el magro cocido de costillas de cerdo (spareribs), no una medición de costillar de lomo al horno."),
    wholePiece: { singular: "costillar", plural: "costillares", referenceGrams: porkRackBatch.rawGrams, source: porkRibs },
    note: "El grosor de la carne entre los huesos varía de un costillar a otro.", sides: [elotes, col], fire: ahumar(5) },
  { id: "cerdo-sin-hueso", label: "Cerdo asado · lomo o bistec", group: "Cerdo", recipeId: 109, recipeBatch: { rawGrams: 800, servings: 4, oilGrams: 10 }, productCode: "LMB-F-003",
    description: "Bisteces de lomo a fuego directo para servir con nopales y salsa.", cookedGramsWithSides: 150,
    yield: yieldFrom(79, cookingYields, "Promedio para bisteces de lomo deshuesado a la parrilla, no para una pieza entera."),
    note: "La referencia de cocción es para bisteces, no para un lomo entero.", sides: [tortillas, nopales, salsa], fire: asar("directo", 200, 30) },
  { id: "espaldilla-cerdo", label: "Pulled pork", group: "Cerdo", recipeId: 110, recipeBatch: porkShoulderBatch, productCode: "LMB-F-003",
    purchaseCut: "espaldilla de cerdo sin hueso",
    description: "Espaldilla ahumada hasta que se pueda deshebrar. Sirve con pan, col y frijoles.", cookedGramsWithSides: 180,
    yield: yieldFrom(60, foodBuyingGuide, "Referencia de espaldilla alta (Boston butt) sin hueso con unos 6 mm de grasa. Es magro cocido, no una medición de este ahumado."),
    wholePiece: { singular: "pieza de espaldilla", plural: "piezas de espaldilla", referenceGrams: porkShoulderBatch.rawGrams, source: {
      title: "Big Green Egg · peso de referencia para pulled pork", url: "https://biggreenegg.com/blogs/archived-recipes/virginia-willis-pulled-pork",
    } },
    note: "Compra espaldilla sin hueso. La receta de referencia se prepara en una pieza; una porción más pequeña no conserva el mismo tiempo.", sides: [side("pan", "Panes para servir", 1, "pzas."), col, frijoles], fire: ahumar(9) },
  { id: "pollo-entero", label: "Pollo entero asado", group: "Pollo y pavo", recipeId: 111, recipeBatch: wholeChickenBatch, productCode: "LMB-F-004",
    description: "Pollo entero asado con tapa, con cebollitas, tortillas y salsa.", cookedGramsWithSides: 150, boneIn: true,
    yield: yieldFrom(44, foodBuyingGuide, "USDA: pollo entero sin cuello ni menudencias; rendimiento cocido sin huesos y contando la piel comestible."),
    wholePiece: { singular: "pollo entero", plural: "pollos enteros", referenceGrams: wholeChickenBatch.rawGrams },
    note: "El peso incluye el hueso. Compra una o más piezas que cubran el total.", sides: [cebollitas, tortillas, salsa], fire: hornear(185, 1.5) },
  { id: "pollo-hueso", label: "Pollo en piezas", group: "Pollo y pavo", recipeId: 112, recipeBatch: { rawGrams: 1250, servings: 4, oilGrams: 12 }, productCode: "LMB-F-004",
    purchaseCut: "muslos o piernas de pollo",
    description: "Muslos o piernas asados con tapa; arroz y verduras para acompañar.", cookedGramsWithSides: 150, boneIn: true,
    yield: yieldFrom(49, foodBuyingGuide, "Piernas o muslos con hueso, contando la piel comestible. Usamos la referencia menor de los dos cortes; sin piel rinden menos."),
    note: "La estimación corresponde a piernas o muslos con hueso.", sides: [arroz, verduras], fire: hornear(190, 1) },
  { id: "pollo-sin-hueso", label: "Pechuga de pollo", group: "Pollo y pavo", recipeId: 113, recipeBatch: { rawGrams: 850, servings: 4, oilGrams: 10 }, productCode: "LMB-F-004",
    purchaseCut: "pechuga de pollo sin hueso",
    description: "Filetes sin hueso, marcados en directo y terminados con tapa.", cookedGramsWithSides: 150,
    yield: yieldFrom(73, foodBuyingGuide, "Aproximación para filetes limpios a partir del solomillo de pechuga de pollo sin piel ni hueso."),
    sides: [arroz, verduras], fire: asar("dos_zonas", 190, 30) },
  { id: "pavo-entero", label: "Pavo entero asado", group: "Pollo y pavo", recipeId: 114, recipeBatch: wholeTurkeyBatch, productCode: "LMB-F-004",
    description: "Pavo sin relleno a fuego indirecto, con puré y verduras.", cookedGramsWithSides: 180, boneIn: true,
    yield: yieldFrom(47, foodBuyingGuide, "USDA: pavo entero sin cuello ni menudencias; carne cocida comestible sin contar la piel."),
    wholePiece: { singular: "pavo entero", plural: "pavos enteros", referenceGrams: wholeTurkeyBatch.rawGrams },
    note: "El peso incluye el hueso. La duración de referencia es para un pavo de 4 kg.", sides: [puré, verduras], fire: hornear(175, 3.5) },
  { id: "filete-pescado", label: "Filete de pescado", group: "Pescados y mariscos", recipeId: 115, recipeBatch: { rawGrams: 900, servings: 4, oilGrams: 10 }, productCode: "LMB-F-001",
    description: "Filetes firmes a la parrilla, con arroz, verduras y limón.", cookedGramsWithSides: 150,
    yield: yieldFrom(70, foodBuyingGuide, "Referencia USDA para filete de pescado fresco o congelado; no aplica a pescado entero."),
    sides: [arroz, verduras, limon], fire: asar("directo", 195, 20) },
  { id: "camaron-limpio", label: "Camarones a la parrilla", group: "Pescados y mariscos", recipeId: 116, recipeBatch: { rawGrams: 1000, servings: 4, oilGrams: 10 }, productCode: "LMB-F-001",
    purchaseCut: "camarón pelado y desvenado",
    description: "Camarones limpios al fuego directo. Acompaña con arroz, limón y tortillas.", cookedGramsWithSides: 150,
    yield: yieldFrom(62, foodBuyingGuide, "Referencia para camarón crudo pelado y desvenado, fresco o congelado. No es una medición específica de parrilla."),
    note: "Peso de compra sin cabeza, cáscara ni glaseado de hielo.", sides: [arroz, tortillas, limon], fire: asar("directo", 205, 15) },
];

export const QUICK_COOK_GROUPS = [...new Set(QUICK_COOKS.map(cook => cook.group))];
export const DEFAULT_QUICK_COOK_ID = QUICK_COOKS[0].id;
export const getQuickCook = (id: string) => QUICK_COOKS.find(cook => cook.id === id);
