import { formatWeight, MAX_GUESTS, WITHOUT_SIDES_MULTIPLIER } from "./cook-cases.ts";
import { DEFAULT_QUICK_COOK_ID, QUICK_COOKS, getQuickCook, type QuickCook } from "../data/quick-cooks.ts";

export { formatWeight, MAX_GUESTS, PURCHASE_GUIDE, calculateSide } from "./cook-cases.ts";
export const DEFAULT_MEAT_CUT = DEFAULT_QUICK_COOK_ID;
export const MIN_PORTION_GRAMS = 25;
export const MAX_PORTION_GRAMS = 1500;
export const WITHOUT_SIDES_PERCENT = Math.round((WITHOUT_SIDES_MULTIPLIER - 1) * 100);

export const MEAT_CUTS = QUICK_COOKS;
export const getMeatCut = getQuickCook;

export function validGuestCount(guests: number) {
  return Number.isInteger(guests) && guests >= 1 && guests <= MAX_GUESTS;
}

export function validManualPortion(grams: number) {
  return Number.isInteger(grams) && grams >= MIN_PORTION_GRAMS && grams <= MAX_PORTION_GRAMS;
}

export function suggestedGrams(cut: QuickCook, withSides: boolean) {
  return withSides ? cut.cookedGramsWithSides : Math.ceil(cut.cookedGramsWithSides * (100 + WITHOUT_SIDES_PERCENT) / 100);
}

const roundPurchase = (grams: number) => Math.ceil(grams / 50) * 50;
const cookedLabel = (grams: number) => formatWeight(Math.round(grams / 5) * 5);

/** Start with what the group will eat. Convert to raw purchase weight, then account for packaging. */
export function calculateFreeMeat(cutId: string, guests: number, withSides: boolean, manualGrams?: number) {
  const cut = getMeatCut(cutId);
  if (!cut || !validGuestCount(guests) || (manualGrams !== undefined && !validManualPortion(manualGrams))) return null;
  const cookedGramsPerPerson = manualGrams ?? suggestedGrams(cut, withSides);
  const cookedTargetGrams = guests * cookedGramsPerPerson;
  const minRawGrams = Math.ceil(cookedTargetGrams * 100 / cut.yield.percent);
  const whole = cut.wholePiece;
  const count = whole ? Math.ceil(minRawGrams / (whole.maxGrams ?? whole.referenceGrams)) : 0;
  const rawGrams = whole ? Math.max(count * whole.referenceGrams, roundPurchase(minRawGrams)) : roundPurchase(minRawGrams);
  const estimatedCookedGrams = Math.floor(rawGrams * cut.yield.percent / 100);
  const estimatedSurplusGrams = estimatedCookedGrams - cookedTargetGrams;
  const estimatedPortions = Math.floor(estimatedCookedGrams / cookedGramsPerPerson);
  const pieces = whole ? {
    count,
    label: count === 1 ? whole.singular : whole.plural,
    referenceGrams: whole.referenceGrams,
    minGrams: whole.minGrams ?? whole.referenceGrams,
    maxGrams: whole.maxGrams ?? whole.referenceGrams,
  } : null;
  return {
    cookedGramsPerPerson, cookedTargetGrams, cookedTargetLabel: formatWeight(cookedTargetGrams),
    minRawGrams, rawGrams, purchaseLabel: formatWeight(rawGrams), pieces,
    estimatedCookedGrams, estimatedCookedLabel: cookedLabel(estimatedCookedGrams), estimatedPortions,
    estimatedSurplusGrams, estimatedSurplusLabel: cookedLabel(estimatedSurplusGrams), manual: manualGrams !== undefined,
  };
}
