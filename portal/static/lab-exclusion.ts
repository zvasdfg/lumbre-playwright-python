import { excludedIngredient, type BalanceOptions } from "./lab-adjust.ts";
import { culinaryReview } from "./lab-culinary.ts";
import { designMix, minSuggestionGrams, withinBlendLimits, type Goals } from "./lab-design.ts";
import { validAmounts, type LabIngredient, type LabSelection } from "./lab-formula.ts";
import { toBatch } from "./lab-scale.ts";

type Item = LabIngredient & { nombre: string; compatibilidad?: Record<string, number | null> };
type Context = BalanceOptions & { food: string; priorities: string[] };
export type ExclusionPreview = { detail: string; apply: () => void };
export type SourceFilter = "noSalt" | "noHeat";

// A veto is not a new flavor request. Keep all unaffected ingredients and
// try redistributing their grams before asking to introduce any carriers.
export function recoverExclusion(catalog: Item[], selection: LabSelection, goals: Goals, options: Context) {
  if (!validAmounts(selection.ids, selection.amounts, "g")) return;
  const index = new Map(catalog.map(i => [i.id, i]));
  const kept = selection.ids.filter(id => index.has(id) && !excludedIngredient(index.get(id)!, options));
  if (kept.length === selection.ids.length) return;
  const acceptable = (batch: LabSelection) => withinBlendLimits(catalog, batch, goals, options) &&
    !culinaryReview(catalog, batch, goals, options.priorities, options.food, options.heat).weak;
  const scaled = toBatch({ ids: kept, amounts: selection.amounts }, options.step);
  if (scaled && acceptable(scaled)) return; // normal proportional redistribution
  const fit = (batch: LabSelection) => designMix(catalog, batch, goals,
    { ...options, onlySelected: true }, options.food).mix;
  if (scaled) {
    const next = fit(scaled);
    if (acceptable(next)) return next;
  }
  if (options.onlySelected) return null;

  // A compatible mild base, never a new source of salt, heat or sugar.
  // Stop at the first viable combination. Show the exact new ingredients
  // and quantities before accepting the exclusion, not after the fact.
  const seafood = options.food === "pescado" || options.food === "mariscos";
  const supports = ["paprika_dulce", "cebolla_tostada", seafood ? "perejil_seco" : "shiitake_seco",
    seafood ? "shiitake_seco" : "perejil_seco", "porcini_seco"];
  const ids = [...kept], amounts = { ...selection.amounts };
  for (const id of supports) {
    const item = index.get(id);
    if (!item || ids.includes(id) || excludedIngredient(item, options) ||
        (item.compatibilidad?.[options.food] ?? 3) < 3 ||
        (id === "cebolla_tostada" && ids.includes("cebolla_granulada"))) continue;
    ids.push(id);
    amounts[id] = 20;
    if (ids.length < 3) continue;
    const batch = toBatch({ ids, amounts }, options.step);
    if (!batch) break;
    const next = fit(batch);
    if (acceptable(next) && next.ids.every(k => kept.includes(k) || next.amounts[k] >= minSuggestionGrams)) return next;
  }
  return null; // explain the incomplete batch; never override a veto
}
