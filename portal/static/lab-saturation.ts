import { validAmounts, type LabIngredient, type LabSelection } from "./lab-formula.ts";
import { potency } from "./lab-intensity.ts";
import { emptyTrial, kitchenDose, type KitchenTrial } from "./lab-kitchen.ts";
import { sensoryProfile } from "./lab-sensory.ts";

type Item = LabIngredient & { nombre: string; dosificacion?: { maximo?: string } };
type Context = { food: string; step: number; recipeId?: number; trial?: KitchenTrial };
const grams = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
const quantity = (n: number) => n > 0 && n < .01 ? "<0.01" : grams.format(n);

// Compare like-for-like first-use doses on the same weighed kilo. Measurements
// from a personal trial are specific to its formula and cannot be transferred.
function application(items: Item[], before: LabSelection, after: LabSelection, { food, step, recipeId, trial }: Context) {
  if (trial?.salted || trial?.repeat || (trial?.dish && trial.dish !== food)) return;
  const kg = { ...emptyTrial, target: "1000", shellfish: trial?.shellfish, cut: trial?.cut };
  const a = kitchenDose(before, items, kg, food, step, recipeId);
  const b = kitchenDose(after, items, kg, food, step, recipeId);
  if (a.grams === null || b.grams === null) return;
  const from = a.grams, to = b.grams;
  return (x: number, y: number) => quantity(from * x / 100) + " → " + quantity(to * y / 100) +
    " g por kg " + (a.boneIn ? "con hueso" : "neto");
}

// A capped score is not evidence of an unchanged recipe. Rank the grams that
// moved by their contribution to this axis, without extending the 0–5 scale.
export function batchChanges(items: Item[], before: LabSelection, after: LabSelection, context: Context) {
  if (!validAmounts(before.ids, before.amounts, "g") || !validAmounts(after.ids, after.amounts, "g")) return;
  const changed = items.filter(({ id }) => before.amounts[id] !== after.amounts[id]);
  if (!changed.length) return;
  const perKg = application(items, before, after, context);
  const salt = (mix: LabSelection) => items.reduce((sum, i) =>
    sum + (i.familia === "Sal" ? mix.amounts[i.id] ?? 0 : 0), 0);
  const original = sensoryProfile(items, before.amounts);
  const capped = sensoryProfile(items, after.amounts).flatMap(({ axis, label, score }, index) => {
    if (score !== 5 || original[index].score !== 5) return [];
    const changes = changed.flatMap(item => {
      const x = before.amounts[item.id] ?? 0, y = after.amounts[item.id] ?? 0;
      const impact = Math.abs(x - y) * potency(item, axis);
      if (!impact) return [];
      const dose = perKg?.(x, y);
      return [{ id: item.id, impact, text: item.nombre + ": " + grams.format(x) + " → " + grams.format(y) +
        " g por lote" + (dose ? " · " + dose : "") }];
    }).sort((a, b) => b.impact - a.impact);
    return changes.length ? [{ axis, label, changes }] : [];
  });
  const saltDelta = context.recipeId && perKg
    ? "Sal con la dosis inicial: " + perKg(salt(before), salt(after)) + " (original → actual)." : undefined;
  return { capped, saltDelta };
}
