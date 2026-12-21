import { calculateSide, formatWeight, MAX_GUESTS } from "./cook-cases.ts";
import { DEFAULT_QUICK_COOK_ID, QUICK_COOKS, getQuickCook, type QuickCook, type QuickCookSide } from "../data/quick-cooks.ts";
import { productionProducts } from "../data/production-products.ts";
import { hasGramPrecision, parseGramWeight } from "../data/kitchen-measures.ts";

export { formatWeight, MAX_GUESTS, PURCHASE_GUIDE, calculateSide } from "./cook-cases.ts";
export const DEFAULT_MEAT_CUT = DEFAULT_QUICK_COOK_ID;
export const MIN_PORTION_GRAMS = 25;
export const MAX_PORTION_GRAMS = 1500;
export const MIN_RAW_GRAMS = 1;
export const MAX_RAW_GRAMS = 500_000;
export const SEAFOOD_SEASONING_CAUTION = "Si ya está cocido, no vuelvas a asarlo. Si está crudo y viene salado, marinado o en salmuera, cocínalo sin añadir más sal ni mezcla.";
export type WeightUnit = "kg" | "g";
export type MeatMode = "buy" | "available";
export type MeatContext = { variant?: "horno"; trimmed?: boolean };
export type WeightDraft = { value: string; unit: WeightUnit; trimmed?: boolean };

export const MEAT_CUTS = QUICK_COOKS;
export const getMeatCut = getQuickCook;

// For these two preparations the salt/marinade control also covers cooked product.
export function needsSeafoodCaution(cut: QuickCook, salted?: boolean) {
  return !!salted && (cut.id === "filete-pescado" || cut.id === "camaron-limpio");
}

export function validGuestCount(guests: number) {
  return Number.isInteger(guests) && guests >= 1 && guests <= MAX_GUESTS;
}

export function validManualPortion(grams: number) {
  return Number.isInteger(grams) && grams >= MIN_PORTION_GRAMS && grams <= MAX_PORTION_GRAMS;
}

export function suggestedGrams(cut: QuickCook, withSides: boolean) {
  return withSides ? cut.cookedGramsWithSides : cut.cookedGramsWithoutSides ?? 225;
}

export function validRawGrams(grams: number) {
  return grams >= MIN_RAW_GRAMS && grams <= MAX_RAW_GRAMS && hasGramPrecision(grams);
}

// Convert only validated weights through integer centigrams. Direct division
// can turn 1350.57 g into an invalid draft such as 1.3505699999999998 kg.
export function rawWeightValue(grams: number, unit: WeightUnit) {
  return String(unit === "kg" ? Math.round(grams * 100) / 100_000 : grams);
}

export function parseRawGrams({ value, unit }: WeightDraft): number | null {
  const text = value.trim().replace(",", ".");
  if (unit === "kg" && !/^(?:\d+|\d*\.\d{1,5})$/.test(text)) return null;
  const grams = unit === "kg" ? Math.round(Number(text) * 100_000) / 100 : parseGramWeight(text);
  return validRawGrams(grams) ? grams : null;
}

export function meatYield(cut: QuickCook, context: MeatContext = {}) {
  if (context.variant === "horno" && cut.ovenYield) return cut.ovenYield;
  if (context.trimmed && cut.trimmedYield) return cut.trimmedYield;
  return cut.yield;
}

export function batchServings(cut: QuickCook, variant?: "horno") {
  if (variant !== "horno" || !cut.ovenYield) return cut.recipeBatch.servings;
  return Math.floor(cut.recipeBatch.rawGrams * cut.ovenYield.percent / (100 * cut.cookedGramsWithSides));
}

const roundPurchase = (grams: number) => Math.ceil(grams / 50) * 50;

// All yields already exclude bones and trim. Never apply a second loss factor.
function estimate(rawGrams: number, percent: number, portion: number, manual: boolean, group?: number) {
  const estimatedCookedGrams = Math.floor(Math.round(rawGrams * 100) * percent / 10_000);
  const estimatedPortions = Math.floor(estimatedCookedGrams / portion);
  const guests = group ?? estimatedPortions;
  const cookedTargetGrams = guests * portion;
  const estimatedSurplusGrams = estimatedCookedGrams - cookedTargetGrams;
  // Display approximate yields in tens of grams, unless that would change the number
  // of full portions. Use the exact input for the shopping list and for every calculation.
  const rounded = Math.round(estimatedCookedGrams / 10) * 10;
  const displayGrams = rounded > 0 && Math.floor(rounded / portion) === estimatedPortions
    ? rounded : estimatedCookedGrams;
  return {
    guests, cookedGramsPerPerson: portion, manual, rawGrams, purchaseLabel: formatWeight(rawGrams),
    cookedTargetGrams, cookedTargetLabel: formatWeight(cookedTargetGrams),
    estimatedCookedGrams, estimatedCookedLabel: formatWeight(displayGrams), estimatedPortions,
    estimatedSurplusGrams, estimatedSurplusLabel: formatWeight(displayGrams - cookedTargetGrams),
  };
}

/** Start with what the group will eat. Convert to raw purchase weight, then account for packaging. */
export function calculateFreeMeat(cutId: string, guests: number, withSides: boolean, manualGrams?: number, variant?: "horno") {
  const cut = getMeatCut(cutId);
  if (!cut || !validGuestCount(guests) || (manualGrams !== undefined && !validManualPortion(manualGrams))) return null;
  const cookedGramsPerPerson = manualGrams ?? suggestedGrams(cut, withSides);
  const { percent } = meatYield(cut, { variant });
  const minRawGrams = Math.ceil(guests * cookedGramsPerPerson * 100 / percent);
  const whole = cut.wholePiece;
  const count = whole ? Math.ceil(minRawGrams / (whole.maxGrams ?? whole.referenceGrams)) : 0;
  const rawGrams = whole ? Math.max(count * whole.referenceGrams, roundPurchase(minRawGrams)) : roundPurchase(minRawGrams);
  const pieces = whole ? {
    count,
    label: count === 1 ? whole.singular : whole.plural,
    referenceGrams: whole.referenceGrams,
    minGrams: whole.minGrams ?? whole.referenceGrams,
    maxGrams: whole.maxGrams ?? whole.referenceGrams,
  } : null;
  return {
    ...estimate(rawGrams, percent, cookedGramsPerPerson, manualGrams !== undefined, guests),
    mode: "buy" as const, minRawGrams, pieces,
  };
}

/** Start with the actual weight on the scale. Never round it up to a whole piece. */
export function calculateAvailableMeat(cutId: string, rawGrams: number, withSides: boolean, manualGrams?: number, context: MeatContext = {}) {
  const cut = getMeatCut(cutId);
  if (!cut || !validRawGrams(rawGrams)
    || (manualGrams !== undefined && !validManualPortion(manualGrams))) return null;
  const portion = manualGrams ?? suggestedGrams(cut, withSides);
  return {
    ...estimate(rawGrams, meatYield(cut, context).percent, portion, manualGrams !== undefined),
    mode: "available" as const, pieces: null, trimmed: !!(context.trimmed && cut.trimmedYield),
  };
}

export type MeatPlan = NonNullable<ReturnType<typeof calculateFreeMeat | typeof calculateAvailableMeat>>;
export type ShoppingList = NonNullable<ReturnType<typeof buildShoppingList>>;

/** A shopper following the per-piece guide must cover the full purchase, even
 * when the required weight exceeds the nominal size of a whole brisket. */
export function purchasePieces({ pieces, rawGrams }: MeatPlan) {
  if (!pieces) return "";
  const label = `${pieces.count} ${pieces.label}`;
  if (pieces.count === 1) return label;
  const average = Math.ceil(rawGrams / (10 * pieces.count)) * 10;
  return `${label} de ${formatWeight(average)} en promedio`;
}

export function portionCount(count: number) {
  return count === 1 ? "1 porción" : `${count} porciones`;
}

export function rawDescription(cut: QuickCook, trimmed = false) {
  if (cut.trimmedYield) return trimmed ? "en crudo, ya recortado" : "en crudo, antes de recortar";
  return cut.boneIn ? "en crudo con hueso" : "en crudo";
}

export function availableSummary(plan: MeatPlan, cut: QuickCook) {
  const raw = rawDescription(cut, plan.mode === "available" && plan.trimmed);
  const serves = plan.guests ? portionCount(plan.guests) : "menos de una porción";
  return `Dispones de ${plan.purchaseLabel} ${raw}: ${serves} de ${plan.cookedGramsPerPerson} g cocidos.`;
}

type ShoppingOptions = {
  withSides: boolean;
  mix?: { title: string; dose?: string; salted?: boolean; warnings?: string[] };
  extras?: Readonly<Record<string, boolean>>;
  variant?: "horno";
};
type ShoppingItem = { id: string; label: string; quantity: string; code?: string };

export function shoppingExtraKey(cut: QuickCook, side: QuickCookSide) {
  return `${cut.id}/${side.id}`;
}

export function isSideIncluded(cut: QuickCook, side: QuickCookSide, { withSides, extras }: ShoppingOptions) {
  return withSides && (!side.optional || !!extras?.[shoppingExtraKey(cut, side)]);
}

// A sample still has ingredients, even though it doesn't feed a full guest
// and therefore has no shopping list. One mini burger uses a single bun.
export function recipeEssentials(cut: QuickCook, plan: MeatPlan) {
  const { recipeBatch } = cut;
  const ingredients: ShoppingItem[] = [];
  if (recipeBatch.burgerBun) {
    ingredients.push({ id: "pan", label: "Pan para hamburguesa", quantity: plan.guests <= 1 ? "1 pza." : `${plan.guests} pzas.` });
  }
  if (recipeBatch.oilGrams) {
    const oil = recipeBatch.oilGrams * plan.rawGrams / recipeBatch.rawGrams;
    ingredients.push({ id: "aceite", label: "Aceite neutro", quantity: oil < 1 ? "menos de 1 g" : formatWeight(Math.round(oil)) });
  }
  return ingredients;
}

/** Use the existing plan as-is: never derive a new purchase from the number of portions. */
export function buildShoppingList(cut: QuickCook, plan: MeatPlan | null, options: ShoppingOptions) {
  if (!plan || !plan.guests) return null;
  const { guests, pieces } = plan;
  const method = cut.ovenYield ? (options.variant === "horno" ? " al horno" : " ahumado") : "";
  const title = `${cut.label}${method} · ${guests} ${guests === 1 ? "persona" : "personas"}`;
  const protein = cut.purchaseCut ? ` de ${cut.purchaseCut}` : "";
  const units = pieces ? ` (${purchasePieces(plan)})` : "";
  const meat = plan.mode === "available" ? availableSummary(plan, cut)
    : `Comprar: ${plan.purchaseLabel}${protein} ${rawDescription(cut)}${units}`;
  const yieldLine = `Rendimiento estimado: ${plan.estimatedCookedLabel} de carne cocida comestible`;
  const target = `Para servir: ${plan.cookedTargetLabel} de carne cocida comestible (${plan.cookedGramsPerPerson} g por persona)`;

  // Serving accompaniments are based on the group, not on the surplus of a whole piece.
  const ingredients = recipeEssentials(cut, plan);
  const seasoning = productionProducts.find(item => item.details.productCode === cut.productCode);
  if (options.mix) {
    const { title, dose, salted, warnings } = options.mix;
    const usage = needsSeafoodCaution(cut, salted) ? SEAFOOD_SEASONING_CAUTION
      : salted ? "Ya tiene sal o marinada. Prueba una porción cocida antes de añadir más."
      : dose ?? "Prueba en una porción pequeña.";
    ingredients.push({ id: "sazonador", label: title, quantity: [usage, ...(warnings ?? [])].join(" ") });
  } else {
    ingredients.push({ id: "sazonador", label: `${seasoning?.name ?? "Sazonador"} Lumbre`, code: cut.productCode, quantity: "al gusto" });
  }
  const sides = cut.sides.filter(side => isSideIncluded(cut, side, options)).map(side => ({
    id: side.id, label: side.label, quantity: calculateSide(side, guests),
  }));
  const line = ({ label, code, quantity }: ShoppingItem) => `${label}${code ? ` (${code})` : ""}: ${quantity}`;
  const text = [
    title, meat, ...ingredients.map(line),
    ...(sides.length ? ["", "Acompañamientos", ...sides.map(line)] : []),
    "", yieldLine, target,
  ].join("\n");
  return { title, meat, yieldLine, target, ingredients, sides, text };
}
