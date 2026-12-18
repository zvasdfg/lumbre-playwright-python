import { excludedIngredient, type BalanceOptions } from "./lab-adjust.ts";
import { culinaryReview } from "./lab-culinary.ts";
import { designMix, minSuggestionGrams, withinBlendLimits, type Goals } from "./lab-design.ts";
import { validAmounts, type LabIngredient, type LabSelection } from "./lab-formula.ts";
import { toBatch } from "./lab-scale.ts";
import { sensoryProfile } from "./lab-sensory.ts";
import { reformulate } from "./lab-alternatives.ts";

type Item = LabIngredient & { nombre: string; compatibilidad?: Record<string, number | null> };
type Context = BalanceOptions & { food: string; priorities: string[] };
export type ExclusionPreview = { detail: string; apply: () => void; compare?: () => void; comparisonDetail?: string };
export type SourceFilter = "noSalt" | "noHeat";

export function exclusionGaps(catalog: Item[], batch: LabSelection, goals: Goals, priorities: string[]) {
  return sensoryProfile(catalog.filter(item => batch.ids.includes(item.id)), batch.amounts)
    .filter(r => priorities.includes(r.axis) && r.score !== null)
    .map(r => ({ axis: r.axis, label: r.label, score: r.score!, error: Math.abs(r.score! - goals[r.axis]) }))
    .filter(r => r.error > (goals[r.axis] === 0 ? 0 : .100001));
}

// A comparison is not acceptance. A goal of zero alone is not
// a veto: every new component must also respect the proposed source filter.
export function compareExclusion(catalog: Item[], selection: LabSelection, goals: Goals,
  options: Parameters<typeof reformulate>[3], key: SourceFilter) {
  const axis = key === "noSalt" ? "salado" : "picante";
  if (!options.priorities.includes(axis) || goals[axis] !== 0) return;
  // After activation the excluded axis is a restriction, not a slider.
  // Search with those exact limits so the preview survives acceptance.
  const priorities = options.priorities.filter(k => k !== axis);
  const next = { ...options, [key]: true, priorities };
  // Compare to the ordinary removal too: a recipe change is not justified
  // just because it drops the same source that the basic action removes.
  const direct = recoverExclusion(catalog, selection, goals, next);
  const kept = selection.ids.filter(id => catalog.some(i => i.id === id && !excludedIngredient(i, next)));
  const simple = direct === undefined ? toBatch({ ids: kept, amounts: selection.amounts }, options.step) : direct;
  const other = reformulate(catalog, simple ?? selection, goals, next);
  if (!other || other.scores[axis] !== 0) return;
  // The preview still lists the user's zero alongside the other goals.
  const choice = { ...other, hits: other.hits + 1,
    errors: options.priorities.map(k => Math.abs(other.scores[k] - goals[k])) };
  if (!simple) return choice;
  const before = exclusionGaps(catalog, simple, goals, priorities);
  const after = exclusionGaps(catalog, choice.next, goals, priorities);
  if (!before.length || after.some(a => !before.some(b => a.axis === b.axis))) return;
  const total = (gaps: typeof before) => gaps.reduce((sum, r) => sum + r.error, 0);
  if (!after.length || total(after) <= total(before) - .1 + 1e-8) return choice;
}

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
  const fit = (batch: LabSelection) => designMix(catalog, batch, goals,
    { ...options, onlySelected: true }, options.food).mix;
  if (scaled) {
    if (acceptable(scaled)) {
      const before = exclusionGaps(catalog, scaled, goals, options.priorities);
      if (!before.length) return;
      const fitted = fit(scaled);
      const after = exclusionGaps(catalog, fitted, goals, options.priorities);
      // Prefer proportional redistribution for ties; never trade an
      // already-satisfied target for a different one or invent smoke.
      if (acceptable(fitted) && after.length < before.length &&
          after.every(a => before.some(b => a.axis === b.axis && a.error <= b.error))) return fitted;
      return;
    }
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
