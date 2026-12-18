import { excludedIngredient, type BalanceOptions } from "./lab-adjust.ts";
import { designMix, initialGoals, withinBlendLimits } from "./lab-design.ts";
import { culinaryReview } from "./lab-culinary.ts";
import { sensoryAxes, type LabEditorDraft, type LabIngredient, type LabSelection } from "./lab-formula.ts";
import type { LabPreset } from "./lab-presets.ts";
import { toBatch } from "./lab-scale.ts";

type Catalog = (LabIngredient & { nombre: string })[];
export type PresetResult = { draft: LabEditorDraft; omitted: string[] } | { error: string };

// A saved variant stores its own grams. Only the immutable comparison, or an
// explicit reset, reads the recipe again. Filters always take priority.
export function recipeDraft(preset: LabPreset, catalog: Catalog, options: BalanceOptions,
  selected: string[], heat = preset.heat): PresetResult {
  const { banned, noHeat, noSalt, onlySelected, step = 1 } = options;
  const items = new Map(catalog.map(item => [item.id, item]));
  const omitted: string[] = [];
  const ids = Object.keys(preset.amounts).filter(id => {
    const item = items.get(id);
    if (item && !excludedIngredient(item, options) && (!onlySelected || selected.includes(id))) return true;
    omitted.push(item?.nombre ?? id);
    return false;
  });
  // Keep explicit restrictions, not the previous dish's caps, priorities or
  // free-base mode. Validate with the neutral sliders the editor will load.
  const context = { recipeId: preset.recipeId, food: preset.food, heat, step,
    banned, noHeat, noSalt, onlySelected, priorities: [] };
  const unavailable = (reason: string) => ({
    error: "No se puede formar la base de " + preset.title + " con tus restricciones. " + reason + " " +
      (onlySelected ? "Revisa «Solo mis ingredientes» o elige otra receta." : "Revisa los ingredientes excluidos o elige otra receta.") +
      " Tu mezcla no cambió.",
  });
  const base = toBatch({ ids, amounts: preset.amounts }, step);
  if (!base) return unavailable("Se necesitan al menos dos ingredientes compatibles.");
  const selection = omitted.length ? designMix(catalog, base, initialGoals(catalog, base),
    { ...context, priorities: sensoryAxes, onlySelected: true }, preset.food).mix : base;
  const targets = initialGoals(catalog, selection);
  const review = culinaryReview(catalog, selection, targets, [], preset.food, heat);
  if (review.weak) return unavailable(review.caution ?? "Falta una base aromática compatible.");
  if (!withinBlendLimits(catalog, selection, targets, context)) {
    return unavailable("La base queda demasiado concentrada para completar 100 g dentro de los límites recomendados.");
  }
  return { omitted, draft: {
    selection, heat, title: "Mi mezcla · " + preset.title,
    intent: { recipeId: preset.recipeId, food: preset.food, step, banned, noSalt, noHeat, onlySelected,
      ...(options.heatSource && { heatSource: options.heatSource }),
      ...(options.citrusSource && { citrusSource: options.citrusSource }),
      targets, priorities: [] },
  } };
}

export function matchesBase(selection: LabSelection, base: LabSelection) {
  return selection.ids.length === base.ids.length && base.ids.every(id => selection.amounts[id] === base.amounts[id]);
}
