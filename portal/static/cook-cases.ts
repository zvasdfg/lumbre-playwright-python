import type { CaseFireProfile } from "./linked-fire-plan.ts";

export type CookGroup = "Asados y cortes" | "Tacos" | "Hamburguesas" | "Costillas" | "Pollo" | "Pavo" | "Cerdo" | "Pescados y mariscos";
export type CookSide = { id: string; label: string; perPerson: number; unit: "g" | "pzas."; optional?: true };
export type CookCase = {
  id: string;
  label: string;
  group: CookGroup;
  recipeId: number;
  productCode: string;
  meat: {
    label: string;
    recipeGrams: number;
    recipeServings: number;
    purchase?: { kind: "wholeBird" | "patty" | "piece"; singular: string; plural: string; unitsInRecipe: number };
    note?: string;
  };
  sides: readonly CookSide[];
  fire?: CaseFireProfile;
};

export const MAX_GUESTS = 100;
// Extra meat when served without sides, not a yield adjustment or published serving standard.
export const WITHOUT_SIDES_MULTIPLIER = 1.15;
export const PURCHASE_GUIDE = "https://foodbuyingguide.fns.usda.gov/FoodComponents/ResourceMeat";
const side = (id: string, label: string, perPerson: number, unit: CookSide["unit"], optional?: true): CookSide =>
  ({ id, label, perPerson, unit, optional });
const tortillas = side("tortillas", "Tortillas de maíz", 3, "pzas.");
const cebollitas = side("cebollitas", "Cebollitas cambray", 3, "pzas.");
const nopales = side("nopales", "Nopales limpios", 1, "pzas.");
const salsa = side("salsa", "Salsa tatemada", 35, "g");
const frijoles = side("frijoles", "Frijoles cocidos", 90, "g");
const elotes = side("elotes", "Elotes", 0.5, "pzas.");
const col = side("col", "Ensalada de col", 80, "g");
const papas = side("papas", "Papas", 120, "g");
const limes = side("limon", "Limones", 0.5, "pzas.");
const meat = (label: string, recipeGrams: number, recipeServings: number, purchase?: CookCase["meat"]["purchase"], note?: string): CookCase["meat"] =>
  ({ label, recipeGrams, recipeServings, purchase, note });
const part = (kind: NonNullable<CookCase["meat"]["purchase"]>["kind"], singular: string, plural: string, unitsInRecipe = 1) =>
  ({ kind, singular, plural, unitsInRecipe });
const grill = (method: CaseFireProfile["method"], tempC: number, hours: number, surface?: CaseFireProfile["surface"]): CaseFireProfile =>
  ({ goal: "asar", equipment: "kettle", fuel: "briquetas", method, tempC, hours, surface });
const smoke = (tempC: number, hours: number): CaseFireProfile =>
  ({ goal: "ahumar", equipment: "kettle", fuel: "briquetas", method: "indirecto", tempC, hours });
const make = (id: string, label: string, group: CookGroup, recipeId: number, productCode: string, cut: CookCase["meat"], sides: readonly CookSide[], fire?: CaseFireProfile): CookCase =>
  ({ id, label, group, recipeId, productCode, meat: cut, sides, fire });

/**
 * Editorial planning profiles based on each identified recipe's raw ingredient weight
 * and reference yield. Sides are optional menu suggestions, not ingredient substitutions.
 * Fire profiles model one reference batch, with warm-up handled by the fire calculator.
 */
export const COOK_CASES: readonly CookCase[] = [
  make("carne-asada", "Carne asada", "Asados y cortes", 8, "LMB-F-002",
    meat("Arrachera natural", 800, 4), [tortillas, nopales, frijoles, side("chorizo", "Chorizo fresco (acompañamiento)", 50, "g", true)], grill("dos_zonas", 220, 0.34)),
  make("pavo-navideno", "Pavo navideño", "Pavo", 49, "LMB-F-004",
    meat("Pavo entero sin relleno", 4000, 10, undefined, "Incluye el hueso. Compra por peso total; el tiempo de un pavo de otro tamaño no se deduce de esta receta."),
    [side("pure", "Puré de papa", 120, "g"), side("verduras", "Verduras asadas", 100, "g")], smoke(150, 5)),
  make("pollo-asado", "Pollo asado", "Pollo", 4, "LMB-F-004",
    meat("Pollo abierto con hueso", 1500, 4, part("wholeBird", "pollo", "pollos")), [tortillas, cebollitas, salsa], grill("dos_zonas", 190, 1.09, "sarten")),
  make("pollo-ahumado", "Pollo ahumado", "Pollo", 48, "LMB-F-004",
    meat("Pollo entero con hueso", 1600, 4, part("wholeBird", "pollo", "pollos")), [elotes, col], smoke(145, 3)),
  make("costillas-bbq", "Costillas BBQ de cerdo", "Costillas", 101, "LMB-F-003",
    meat("Costillar de cerdo con hueso", 2000, 6, undefined, "Pide el peso total del costillar con hueso; el peso de una pieza varía."),
    [elotes, col], grill("indirecto", 125, 5)),
  make("costillas-res", "Costillas de res", "Costillas", 2, "LMB-F-002",
    meat("Costilla de res en placa, con hueso", 2500, 6, undefined, "Pide el peso total con hueso; confirma cuántas placas caben en tu asador."),
    [elotes, frijoles], smoke(135, 9)),
  make("hamburguesas", "Hamburguesas de res", "Hamburguesas", 14, "LMB-F-002",
    meat("Carne molida de res", 600, 4, part("patty", "hamburguesa", "hamburguesas", 4), "Una hamburguesa por persona. Calcula el pan y el queso como parte de la receta, no como guarnición."),
    [papas, col], grill("directo", 220, 0.34, "plancha")),
  make("tacos-picana", "Tacos de picaña", "Tacos", 27, "LMB-F-002",
    meat("Picaña en bisteces", 800, 4, undefined, "Las tortillas y la cebolla del taco van en la receta; las guarniciones son adicionales."),
    [frijoles, nopales], grill("dos_zonas", 220, 0.5)),
  make("ribeye", "Ribeye", "Asados y cortes", 7, "LMB-F-002",
    meat("Ribeye sin hueso", 800, 4), [cebollitas, papas], grill("dos_zonas", 220, 0.25)),
  make("brochetas-res", "Brochetas de res y poblano", "Asados y cortes", 13, "LMB-F-002",
    meat("Sirloin en cubos", 700, 4), [tortillas, frijoles], grill("directo", 220, 0.25)),
  make("fajitas-res", "Fajitas de res con portobello", "Asados y cortes", 37, "LMB-F-002",
    meat("Sirloin en tiras", 600, 4, undefined, "El portobello forma parte de la receta; este peso es solo de res."),
    [tortillas, salsa], grill("directo", 220, 0.25, "plancha")),
  make("brisket", "Brisket ahumado", "Asados y cortes", 39, "LMB-F-002",
    meat("Brisket crudo ya recortado", 4000, 10, undefined, "Si compras un pecho sin recortar, el peso de la receta no incluye la grasa que quites."),
    [col, frijoles], smoke(135, 14)),
  make("costillas-cafe", "Costillas de cerdo con café y cacao", "Costillas", 47, "LMB-F-003",
    meat("Costillar de cerdo con hueso", 2000, 6), [elotes, col], smoke(140, 5.5)),
  make("pulled-pork", "Pulled pork", "Cerdo", 40, "LMB-F-003",
    meat("Espaldilla de cerdo", 2500, 8), [side("pan", "Panes para servir", 1, "pzas."), frijoles], smoke(140, 9)),
  make("alitas", "Alitas con tamarindo", "Pollo", 21, "LMB-F-001",
    meat("Alitas separadas, con hueso", 1000, 4), [papas, elotes], grill("dos_zonas", 200, 0.84)),
  make("alitas-ahumadas", "Alitas de pollo ahumadas", "Pollo", 102, "LMB-F-004",
    meat("Alitas separadas, con hueso", 1000, 4), [papas, elotes], smoke(140, 1.5)),
  make("muslos-achiote", "Muslos de pollo con achiote", "Pollo", 22, "LMB-F-004",
    meat("Muslos de pollo con hueso", 1200, 4, part("piece", "muslo", "muslos", 8)),
    [frijoles, nopales], grill("dos_zonas", 195, 0.84)),
  make("camarones", "Camarones al ajo y limón", "Pescados y mariscos", 17, "LMB-F-001",
    meat("Camarón grande crudo", 800, 4, undefined, "Compra del mismo tipo indicado en la receta; el rendimiento cambia con cáscara o cabeza."),
    [tortillas, limes], grill("directo", 220, 0.17)),
  make("salmon", "Salmón sobre tabla de cedro", "Pescados y mariscos", 61, "LMB-F-003",
    meat("Salmón con piel", 800, 4), [elotes, papas], grill("indirecto", 190, 0.59)),
  make("birria", "Birria de res", "Tacos", 52, "LMB-F-001",
    meat("Diezmillo de res", 2000, 8), [tortillas, limes]),
  make("tacos-pastor", "Tacos de pastor", "Tacos", 58, "LMB-F-001",
    meat("Cabeza de lomo de cerdo", 1200, 6, undefined, "Tortilla y piña forman parte de los tacos, no de las guarniciones."),
    [nopales, salsa]),
];

export function getCookCase(id: string | null | undefined): CookCase | undefined {
  return COOK_CASES.find(c => c.id === id);
}

// A centigram can require five decimal places in kilograms. Omit trailing zeros.
const decimal = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 5 });
export function formatWeight(grams: number): string {
  return grams < 1000 ? `${decimal.format(grams)} g` : `${decimal.format(grams / 1000)} kg`;
}

export function calculateMeat(c: CookCase, guests: number, withSides: boolean) {
  if (!Number.isInteger(guests) || guests < 1 || guests > MAX_GUESTS) return null;
  const { meat } = c;
  const factor = withSides ? 1 : WITHOUT_SIDES_MULTIPLIER;
  const targetGrams = Math.ceil(meat.recipeGrams * guests * factor / meat.recipeServings);
  const unit = meat.purchase;
  const nominalUnitGrams = unit ? meat.recipeGrams / unit.unitsInRecipe : 0;
  const unitGrams = unit?.kind === "wholeBird"
    ? Math.ceil(nominalUnitGrams * factor / 50) * 50
    : nominalUnitGrams;
  const units = unit?.kind === "patty"
    ? guests
    : unit ? Math.ceil(guests * (unit.kind === "wholeBird" ? 1 : factor) * unit.unitsInRecipe / meat.recipeServings) : null;
  const rawGrams = unit && unit.kind !== "patty" && units !== null
    ? Math.ceil(units * unitGrams)
    : Math.ceil(targetGrams / 50) * 50;
  const pieces = unit && units !== null ? {
    count: units,
    label: units === 1 ? unit.singular : unit.plural,
    gramsEach: unit.kind === "patty" ? Math.ceil(targetGrams / units) : Math.round(unitGrams),
  } : null;
  return { rawGrams, purchaseLabel: formatWeight(rawGrams), targetGrams, pieces };
}

export function calculateSide(item: CookSide, guests: number): string {
  const amount = item.perPerson * guests;
  return item.unit === "g" ? formatWeight(amount) : `${decimal.format(Math.ceil(amount))} pzas.`;
}
