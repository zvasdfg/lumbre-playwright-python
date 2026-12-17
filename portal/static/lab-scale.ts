import { LAB_BATCH_MAX_GRAMS, hasGramPrecision, type LabSelection } from "./lab-formula.ts";

export const labSteps = [1, 0.1, 0.01] as const;

export function fitsScale(selection: LabSelection, step: number) {
  return selection.ids.every(id => Math.round(selection.amounts[id] * 100) % Math.round(step * 100) === 0);
}

// Apportion integer scale units by largest remainder. Keep every selected
// ingredient; resolve equal remainders in selection order, never by name.
export function toBatch({ ids, amounts }: LabSelection, step = 0.01): LabSelection | null {
  if (!labSteps.some(s => step === s) || ids.length < 2 || ids.length > 12 || new Set(ids).size !== ids.length ||
    !ids.every(id => hasGramPrecision(amounts[id]) && amounts[id] > 0 && amounts[id] <= 200)) return null;
  const units = LAB_BATCH_MAX_GRAMS / step;
  const weights = ids.map(id => Math.round(amounts[id] * 100));
  const base = weights.reduce((sum, weight) => sum + weight, 0);
  const rows = weights.map(weight => {
    const count = Math.max(1, Math.floor(weight * units / base));
    return { count, remainder: weight * units - count * base };
  });
  let remaining = units - rows.reduce((sum, row) => sum + row.count, 0);
  while (remaining) {
    const direction = Math.sign(remaining);
    const candidates = rows.filter(row => direction > 0 || row.count > 1);
    const chosen = candidates.reduce((a, b) => direction * b.remainder > direction * a.remainder ? b : a);
    chosen.count += direction;
    chosen.remainder -= direction * base;
    remaining -= direction;
  }
  const cents = Math.round(step * 100);
  return { ids, amounts: Object.fromEntries(ids.map((id, i) => [id, rows[i].count * cents / 100])) };
}
