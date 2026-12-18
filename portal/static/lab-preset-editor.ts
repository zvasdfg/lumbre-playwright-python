import { excludedIngredient, type BalanceOptions } from "./lab-adjust.ts";
import { designMix, goalRange, initialGoals } from "./lab-design.ts";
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
  const base = toBatch({ ids, amounts: preset.amounts }, step);
  if (!base || !goalRange(catalog, base, "salado", {}, options)) return {
    error: "No se puede formar la base de " + preset.title + " con tus restricciones. " +
      (onlySelected ? "Revisa «Solo mis ingredientes» o elige otra receta." : "Revisa los ingredientes excluidos o elige otra receta.") +
      " Tu mezcla no cambió.",
  };
  const selection = omitted.length ? designMix(catalog, base, initialGoals(catalog, base),
    { ...options, priorities: sensoryAxes, onlySelected: true }, preset.food).mix : base;
  return { omitted, draft: {
    selection, heat, title: "Mi mezcla · " + preset.title,
    intent: { recipeId: preset.recipeId, food: preset.food, step, banned, noSalt, noHeat, onlySelected,
      ...(options.heatSource && { heatSource: options.heatSource }),
      targets: initialGoals(catalog, selection), priorities: [] },
  } };
}

export function matchesBase(selection: LabSelection, base: LabSelection) {
  return selection.ids.length === base.ids.length && base.ids.every(id => selection.amounts[id] === base.amounts[id]);
}
