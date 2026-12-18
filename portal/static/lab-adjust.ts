import type { LabIngredient, LabIntent } from "./lab-formula.ts";

export type BalanceOptions = {
  recipeId?: number;
  food?: string;
  onlySelected?: boolean;
  freeBase?: boolean;
  noSalt?: boolean;
  noHeat?: boolean;
  heatSource?: LabIntent["heatSource"];
  citrusSource?: LabIntent["citrusSource"];
  step?: number;
  banned?: string[];
  priorities?: string[];
  heat?: "directo" | "indirecto";
  keepWeights?: boolean;
};

// Both the picker and the design engine must honor the entire profile:
// e.g. celery seed contributes saltiness and granulated garlic adds heat.
export function excludedIngredient(item: LabIngredient, options: BalanceOptions = {}) {
  return Boolean(options.banned?.includes(item.id) ||
    (options.noSalt && (item.familia === "Sal" || (item.perfil_sensorial.salado ?? 0) > 0)) ||
    (options.noHeat && (item.perfil_sensorial.picante ?? 0) > 0));
}
