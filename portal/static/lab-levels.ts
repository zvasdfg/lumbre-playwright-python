import { balanceLab, type BalanceOptions } from "./lab-adjust.ts";
import type { LabIngredient, LabPoint, LabSelection } from "./lab-formula.ts";

type Item = LabIngredient & { nombre: string };

// The mixer is a control, not a taste test. Its right edge is the strongest
// proposal the same solver can make in one gesture from this particular tray.
// Keep this limit for the whole gesture, including repeated keystrokes.
export function reachablePeak(catalog: Item[], base: LabSelection, axis: string, options: BalanceOptions) {
  return balanceLab(catalog, base, axis, 5, options)?.achieved ?? null;
}

// Keep the existing thumb position as the pivot. A lock changes the remaining
// travel, never the current reading or another axis's reference trace.
export function balanceLevel(score: number | null, peak: number, pivot: LabPoint) {
  if (score === null) return null;
  if (score === pivot.score) return pivot.level;
  if (pivot.level === 5 && score > pivot.score) return 5;
  if (!score) return 0;
  if (score >= peak) return 5;
  const value = score < pivot.score ? pivot.level * score / pivot.score
    : pivot.level + (5 - pivot.level) * (score - pivot.score) / (peak - pivot.score);
  return Math.max(.01, Math.min(4.99, Math.round(value * 100) / 100));
}

export function atLevel(catalog: Item[], base: LabSelection, axis: string, level: number, peak: number,
  options: BalanceOptions, pivot: LabPoint) {
  if (!Number.isFinite(level) || level < 0 || level > 5 || !(peak > 0)) return null;
  // Replay the exact endpoint rather than re-solving for a rounded score.
  const target = level === pivot.level ? pivot.score
    : level < pivot.level ? pivot.score * level / pivot.level
    : level === 5 ? 5 : pivot.score + (peak - pivot.score) * (level - pivot.level) / (5 - pivot.level);
  const result = balanceLab(catalog, base, axis, target, options);
  if (!result) return null;
  const actual = balanceLevel(result.achieved, peak, pivot)!;
  const limited = Math.abs(actual - level) > .005;
  return { ...result, level: actual, limited,
    reason: limited ? result.reason ?? "El paso de la báscula o los límites del ajuste impiden más precisión." : undefined };
}
