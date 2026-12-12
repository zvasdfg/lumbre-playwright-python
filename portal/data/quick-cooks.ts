import type { Goal, Method, Surface } from "../static/fire-plan-model.ts";

export type QuickCookSide = { id: string; label: string; perPerson: number; unit: "g" | "pzas."; optional?: true };
type QuickCookGroup = "Res" | "Cerdo" | "Pollo y pavo" | "Pescados y mariscos";
type ProductCode = "LMB-F-001" | "LMB-F-002" | "LMB-F-003" | "LMB-F-004";
type MeatSource = { title: string; url: string };
type MeatYield = { percent: number; basis: string; source: MeatSource };
type WholePiece = { singular: string; plural: string; referenceGrams: number; maxGrams?: number; minGrams?: number; source?: MeatSource };

export type QuickCook = {
  id: string;
  label: string;
  group: QuickCookGroup;
  recipeId: number;
  recipeBatch: { rawGrams: number; servings: number };
  description: string;
  productCode: ProductCode;
  cookedGramsWithSides: number;
  yield: MeatYield;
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
const rawMeat = {
  title: "USDA ARS · rendimiento por libra comprada (tabla 3)",
  url: "https://www.ars.usda.gov/is/np/NutritiveValueofFoods/NutritiveValueofFoods.pdf#page=11",
};
const seafoodYield = {
  title: "USDA ARS · camarón pelado y desvenado (tabla 1, 2352–2357)",
  url: "https://www.ars.usda.gov/ARSUserFiles/80400525/Data/Classics/ah102.pdf#page=109",
};
const yieldFrom = (percent: number, source: MeatSource, basis: string): MeatYield => ({ percent, source, basis });

const batch = (rawGrams: number, servings: number) => ({ rawGrams, servings });
const beefPlateBatch = batch(2500, 6);
const brisketBatch = batch(5000, 15);
const porkRackBatch = batch(1350, 3);
const porkShoulderBatch = batch(2400, 8);
const wholeChickenBatch = batch(1500, 4);
const wholeTurkeyBatch = batch(4000, 10);

// One shared preparation per choice. Portions are Lumbre planning assumptions, not USDA serving sizes.
// Yield is edible cooked weight / raw weight purchased; BBQ approximations are explicitly marked.
// Side amounts are a Lumbre menu suggestion, not mandatory ingredients or universal portions.
export const QUICK_COOKS: readonly QuickCook[] = [
  { id: "res-sin-hueso", label: "Carne asada · arrachera o bistec", group: "Res", recipeId: 103, recipeBatch: batch(900, 4), productCode: "LMB-F-002",
    description: "Carne asada directa para rebanar y compartir con tortillas, nopales y salsa.", cookedGramsWithSides: 150,
    yield: yieldFrom(70, foodBuyingGuide, "Supuesto Lumbre para bistec o arrachera sin hueso y limpia; USDA registra 71 % para arrachera exterior limpia y 64 % para la interior."),
    sides: [tortillas, nopales, salsa, side("chorizo", "Chorizo fresco", 50, "g", true)], fire: asar("directo", 220, 20) },
  { id: "ribeye", label: "Ribeye sin hueso", group: "Res", recipeId: 104, recipeBatch: batch(800, 4), productCode: "LMB-F-002",
    description: "Dora el ribeye en directo y termina lejos de las brasas. Sirve con cebollitas, nopales y tortillas.", cookedGramsWithSides: 150,
    yield: yieldFrom(75, cookingYields, "Estimación conservadora para ribeye limpio sin hueso: 75 % es el extremo bajo observado por USDA al asarlo a la parrilla."),
    sides: [tortillas, cebollitas, nopales], fire: asar("dos_zonas", 220, 20) },
  { id: "res-molida", label: "Hamburguesas", group: "Res", recipeId: 105, recipeBatch: batch(600, 4), productCode: "LMB-F-002",
    description: "Hamburguesas de res a la parrilla, con papas o ensalada de col.", cookedGramsWithSides: 110,
    yield: yieldFrom(75, foodBuyingGuide, "Referencia USDA para carne molida con hasta 15 % de grasa. Una mezcla más grasa puede rendir menos."),
    note: "El peso se refiere a carne molida cruda, sin incluir pan ni rellenos.", sides: [papas, col], fire: asar("directo", 220, 20) },
  { id: "costilla-res", label: "Costillar de res", group: "Res", recipeId: 106, recipeBatch: beefPlateBatch, productCode: "LMB-F-002",
    description: "Costillas de res ahumadas en placa. Usa la sonda para confirmar la ternura.", cookedGramsWithSides: 150, boneIn: true,
    yield: yieldFrom(40, rawMeat, "Supuesto Lumbre para una placa ahumada con hueso; orientado por cortes de res con hueso y grasa de USDA, no por una medición de esta receta."),
    wholePiece: { singular: "placa", plural: "placas", referenceGrams: beefPlateBatch.rawGrams, source: {
      title: "Traeger · peso de referencia para costillas de res de tres huesos", url: "https://www.traeger.com/recipes/bbq-beef-ribs",
    } },
    note: "El peso de compra incluye el hueso.", sides: [frijoles, elotes], fire: ahumar(9) },
  { id: "brisket", label: "Brisket", group: "Res", recipeId: 107, recipeBatch: brisketBatch, productCode: "LMB-F-002",
    description: "Pecho de res ahumado, rebanado contra la fibra, con frijoles y ensalada de col.", cookedGramsWithSides: 150,
    yield: yieldFrom(45, foodBuyingGuide, "Supuesto Lumbre para brisket entero con recorte y ahumado. USDA reporta 46 % de carne cocida magra para pecho deshuesado con ¼ pulgada de grasa; no es una medición de un packer ahumado."),
    wholePiece: { singular: "brisket entero", plural: "briskets enteros", referenceGrams: brisketBatch.rawGrams, minGrams: 4500, maxGrams: 5500, source: {
      title: "Weber · brisket entero con flat y point", url: "https://www.weber.com/GB/en/recipes/beef/beginner-brisket/weber-175674.html",
    } },
    note: "Pecho entero sin recortar, con flat y point. Una media pieza requiere otra referencia de cocción.", sides: [frijoles, col], fire: ahumar(12) },
  { id: "costilla-cerdo", label: "Costillar de cerdo", group: "Cerdo", recipeId: 108, recipeBatch: porkRackBatch, productCode: "LMB-F-003",
    description: "Costillas tiernas a fuego indirecto, con elote y ensalada de col. El glaseado BBQ es opcional.", cookedGramsWithSides: 150, boneIn: true,
    yield: yieldFrom(35, rawMeat, "Supuesto Lumbre para costillar con hueso y grasa, tomando como orientación la tabla de cortes con hueso de USDA. Cambia mucho con el corte y lo carnoso del costillar."),
    wholePiece: { singular: "costillar", plural: "costillares", referenceGrams: porkRackBatch.rawGrams, source: {
      title: "Weber · peso de referencia para baby back ribs", url: "https://www.weber.com/US/en/blog/grilling-inspiration/best-on-the-block-baby-back-ribs/weber-29701.html",
    } },
    note: "Un costillar de 1.35 kg se pesa con hueso: calcula 2 porciones generosas o unas 3 con guarniciones, según lo carnoso que sea.", sides: [elotes, col], fire: ahumar(5) },
  { id: "cerdo-sin-hueso", label: "Cerdo asado · lomo o bistec", group: "Cerdo", recipeId: 109, recipeBatch: batch(800, 4), productCode: "LMB-F-003",
    description: "Bisteces de lomo a fuego directo para servir con nopales y salsa.", cookedGramsWithSides: 150,
    yield: yieldFrom(75, cookingYields, "Estimación Lumbre a partir del lomo deshuesado a parrilla de USDA (79 % promedio, 73–83 % observado)."),
    note: "La referencia de cocción es para bisteces, no para un lomo entero.", sides: [tortillas, nopales, salsa], fire: asar("directo", 200, 30) },
  { id: "espaldilla-cerdo", label: "Pulled pork", group: "Cerdo", recipeId: 110, recipeBatch: porkShoulderBatch, productCode: "LMB-F-003",
    description: "Espaldilla ahumada hasta que se pueda deshebrar. Sirve con pan, col y frijoles.", cookedGramsWithSides: 150,
    yield: yieldFrom(55, foodBuyingGuide, "Supuesto Lumbre para espaldilla deshuesada ahumada. USDA reporta 57 % para espaldilla picnic deshuesada con ¼ pulgada de grasa, cocida y recortada."),
    wholePiece: { singular: "pieza de espaldilla", plural: "piezas de espaldilla", referenceGrams: porkShoulderBatch.rawGrams, source: {
      title: "Big Green Egg · peso de referencia para pulled pork", url: "https://biggreenegg.com/blogs/archived-recipes/virginia-willis-pulled-pork",
    } },
    note: "Compra espaldilla sin hueso. La receta de referencia se prepara en una pieza; una porción más pequeña no conserva el mismo tiempo.", sides: [side("pan", "Panes para servir", 1, "pzas."), col, frijoles], fire: ahumar(9) },
  { id: "pollo-entero", label: "Pollo entero asado", group: "Pollo y pavo", recipeId: 111, recipeBatch: wholeChickenBatch, productCode: "LMB-F-004",
    description: "Pollo entero asado con tapa, con cebollitas, tortillas y salsa.", cookedGramsWithSides: 150, boneIn: true,
    yield: yieldFrom(44, foodBuyingGuide, "USDA: pollo entero sin cuello ni menudencias; rendimiento cocido sin huesos y contando la piel comestible."),
    wholePiece: { singular: "pollo entero", plural: "pollos enteros", referenceGrams: wholeChickenBatch.rawGrams },
    note: "El peso incluye el hueso. Compra una o más piezas que cubran el total.", sides: [cebollitas, tortillas, salsa], fire: hornear(185, 1.5) },
  { id: "pollo-hueso", label: "Pollo en piezas", group: "Pollo y pavo", recipeId: 112, recipeBatch: batch(1350, 4), productCode: "LMB-F-004",
    description: "Muslos o piernas asados con tapa; arroz y verduras para acompañar.", cookedGramsWithSides: 150, boneIn: true,
    yield: yieldFrom(45, foodBuyingGuide, "Supuesto Lumbre para piernas o muslos con hueso; USDA reporta alrededor de 41–43 % sin contar piel y 49–52 % si se sirve con piel."),
    note: "La estimación corresponde a piernas o muslos con hueso.", sides: [arroz, verduras], fire: hornear(190, 1) },
  { id: "pollo-sin-hueso", label: "Pechuga de pollo", group: "Pollo y pavo", recipeId: 113, recipeBatch: batch(800, 4), productCode: "LMB-F-004",
    description: "Filetes sin hueso, marcados en directo y terminados con tapa.", cookedGramsWithSides: 150,
    yield: yieldFrom(75, cookingYields, "Estimación Lumbre para filetes de pechuga sin hueso y sin piel, a partir de tablas USDA para pechuga cocida."),
    sides: [arroz, verduras], fire: asar("dos_zonas", 190, 30) },
  { id: "pavo-entero", label: "Pavo entero asado", group: "Pollo y pavo", recipeId: 114, recipeBatch: wholeTurkeyBatch, productCode: "LMB-F-004",
    description: "Pavo sin relleno a fuego indirecto, con puré y verduras.", cookedGramsWithSides: 150, boneIn: true,
    yield: yieldFrom(47, foodBuyingGuide, "USDA: pavo entero sin cuello ni menudencias; carne cocida comestible sin contar la piel."),
    wholePiece: { singular: "pavo entero", plural: "pavos enteros", referenceGrams: wholeTurkeyBatch.rawGrams },
    note: "El peso incluye el hueso. La duración de referencia es para un pavo de 4 kg.", sides: [puré, verduras], fire: hornear(175, 3.5) },
  { id: "filete-pescado", label: "Filete de pescado", group: "Pescados y mariscos", recipeId: 115, recipeBatch: batch(900, 4), productCode: "LMB-F-001",
    description: "Filetes firmes a la parrilla, con arroz, verduras y limón.", cookedGramsWithSides: 150,
    yield: yieldFrom(70, foodBuyingGuide, "Referencia USDA para filete de pescado fresco o congelado; no aplica a pescado entero."),
    sides: [arroz, verduras, limon], fire: asar("directo", 195, 20) },
  { id: "camaron-limpio", label: "Camarones a la parrilla", group: "Pescados y mariscos", recipeId: 116, recipeBatch: batch(800, 4), productCode: "LMB-F-001",
    description: "Camarones limpios al fuego directo. Acompaña con arroz, limón y tortillas.", cookedGramsWithSides: 150,
    yield: yieldFrom(75, seafoodYield, "Supuesto Lumbre para camarón pelado y desvenado a la parrilla. USDA observó 67–78 % al hervir camarón ya pelado y desvenado; no es una medición en parrilla."),
    note: "Peso de compra sin cabeza, cáscara ni glaseado de hielo.", sides: [arroz, tortillas, limon], fire: asar("directo", 205, 15) },
];

export const QUICK_COOK_GROUPS = [...new Set(QUICK_COOKS.map(cook => cook.group))];
export const DEFAULT_QUICK_COOK_ID = QUICK_COOKS[0].id;
export const getQuickCook = (id: string) => QUICK_COOKS.find(cook => cook.id === id);
