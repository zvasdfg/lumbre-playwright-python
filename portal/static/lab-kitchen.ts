import {
  LAB_BATCH_MAX_GRAMS, parseLabGrams, validAmounts, type LabIngredient, type LabSelection,
} from "./lab-formula.ts";

export type WeightField = "blend" | "food" | "target";
export type KitchenTrial = Record<WeightField, string> & {
  repeat?: boolean;
  dish?: string;
  salted?: boolean;
  shellfish?: "camaron" | "otro";
};
export const emptyTrial: KitchenTrial = { blend: "", food: "", target: "" };

// At 100 kg per input even the largest product of two centigram weights
// is an exact integer. This is an input limit, not a culinary guideline.
const maxTrialGrams = 100_000;

function completeBatch({ ids, amounts, typed }: LabSelection) {
  return validAmounts(ids, amounts, "g") &&
    ids.every(id => typed?.[id] === undefined || parseLabGrams(typed[id]) === amounts[id]);
}

export function kitchenEstimate(selection: LabSelection, trial: KitchenTrial) {
  const errors: Partial<Record<WeightField, string>> = {};
  function read(key: WeightField) {
    const raw = trial[key].trim();
    if (!raw) return null;
    const grams = parseLabGrams(raw);
    if (!Number.isFinite(grams) || grams <= 0) {
      errors[key] = "Usa un peso mayor que cero con hasta dos decimales.";
    } else if (grams > maxTrialGrams) {
      errors[key] = "El máximo por campo es 100 000 g.";
    } else {
      return Math.round(grams * 100);
    }
    return null;
  }

  const blend = read("blend"), food = read("food"), target = read("target");
  const batch = completeBatch(selection) ? LAB_BATCH_MAX_GRAMS : null;
  // Divide once, rounding only the final estimate. A sub-centigram result
  // is shown as "less than 0.01 g" rather than a measurable zero.
  const coverage = batch && food && blend ? Math.round(Math.round(batch * 100) * food / blend) / 100 : null;
  const required = batch && food && blend && target ? Math.round(blend * target / food) / 100 : null;
  return { batch, errors, coverage, required, targetGrams: target === null ? null : target / 100 };
}

// Meathead's 1/2 tsp of Morton Coarse Kosher per trimmed pound (no bone)
// is ~5.3 g/kg. Round down to the 0.5% ChefSteps uses for chicken.
// https://amazingribs.com/tested-recipes/spice-rubs-and-pastes/poultry-seasoning-recipe/
// https://www.mortonsalt.com/shop/kosher-salt/morton-coarse-kosher-salt/
// https://www.chefsteps.com/guides-tools/brining-guide
// Kikkoman uses 1% dry salt on fresh salmon. Start at half of that.
// https://www.kikkoman.co.jp/homecook/tsushin/tips0071/
// Bon Appétit, step 1: 1/4 tsp Morton (1.2 g) per lb of peeled shrimp,
// ~2.65 g/kg for the initial seasoning, not including the sauce. Round down.
// https://www.bonappetit.com/recipe/shrimp-stir-fry-with-garlic-chives-and-chiles
// These are Lumbre's starting limits, not validated doses for a finished rub.
export function firstUseLimits(dish: string, shellfish?: KitchenTrial["shellfish"]) {
  if (dish === "mariscos" && shellfish === "camaron") return { saltPerKg: 2.5, blendPerKg: 5 };
  if (["res", "pollo", "cerdo", "cordero", "pescado"].includes(dish)) return { saltPerKg: 5, blendPerKg: 10 };
  return null;
}

export function firstUse(
  selection: LabSelection, catalog: readonly LabIngredient[], dish: string, targetGrams: number | null,
  salted: boolean, step = 1, shellfish?: KitchenTrial["shellfish"],
) {
  if (!completeBatch(selection)) return { reason: "incomplete" } as const;
  if (salted) return { reason: "salted" } as const;
  const limits = firstUseLimits(dish, shellfish);
  if (!limits) return { reason: dish === "mariscos" ? "shellfish" : "other" } as const;

  let salt = 0, pungent = 0;
  for (const id of selection.ids) {
    const item = catalog.find(row => row.id === id);
    if (!item) return { reason: "unknown" } as const;
    const { salado, picante } = item.perfil_sensorial;
    if (item.familia === "Sal") salt += Math.round(selection.amounts[id] * 100);
    else if (salado !== 0 || typeof picante !== "number" || !Number.isFinite(picante) || picante < 0 || picante > 5) {
      return { reason: "unknown" } as const;
    } else if (item.familia === "Especia_calida" || (item.familia === "Chile" && picante >= 4)) {
      return { reason: "strong" } as const;
    } else if (picante >= 3) pungent += selection.amounts[id];
  }
  if (!salt) return { reason: "unsalted" } as const;
  if (pungent > LAB_BATCH_MAX_GRAMS / 4) return { reason: "strong" } as const;
  if (!targetGrams || !Number.isFinite(targetGrams) || targetGrams <= 0 || targetGrams > maxTrialGrams) {
    return { reason: "weight" } as const;
  }
  // Centigrams avoid losing a whole scale division at an exact boundary.
  // A low salt share must never inflate the spice portion indefinitely.
  const target = Math.round(targetGrams * 100);
  const tick = step === 0.1 ? 10 : step === 0.01 ? 1 : 100;
  const ticksBySalt = Math.floor(target * LAB_BATCH_MAX_GRAMS * 100 * limits.saltPerKg / (1000 * salt * tick));
  const ticksByBlend = Math.floor(target * limits.blendPerKg / (1000 * tick));
  const grams = Math.min(ticksBySalt, ticksByBlend) * tick / 100;
  if (!grams) return { reason: "scale" } as const;
  return { reason: "estimate", grams, saltGrams: grams * salt / (LAB_BATCH_MAX_GRAMS * 100) } as const;
}
