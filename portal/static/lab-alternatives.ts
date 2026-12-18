import { excludedIngredient, type BalanceOptions } from "./lab-adjust.ts";
import { designMix, designStarter, fitExchange, minSuggestionGrams, type Goals, type Suggestion } from "./lab-design.ts";
import { sensoryAxes, validAmounts, type LabIngredient, type LabSelection } from "./lab-formula.ts";
import { culinaryReview } from "./lab-culinary.ts";
import { potency } from "./lab-intensity.ts";
import { sensoryProfile } from "./lab-sensory.ts";

type Item = LabIngredient & { nombre: string; compatibilidad?: Record<string, number | null> };
type Context = BalanceOptions & { priorities: string[]; food: string };

function assess(catalog: Item[], mix: LabSelection, goals: Goals, options: Context) {
  const items = catalog.filter(i => mix.ids.includes(i.id));
  const rows = sensoryProfile(items, mix.amounts);
  const scores: Goals = Object.fromEntries(rows.map(r => [r.axis, r.score ?? 0]));
  const errors = options.priorities.map(k => Math.abs(scores[k] - goals[k]));
  const total = errors.reduce((a,b) => a + b, 0);
  const hits = errors.filter((v,i) => v <= (goals[options.priorities[i]] === 0 ? 0 : .100001)).length;
  const review = culinaryReview(items, mix, goals, options.priorities, options.food, options.heat);
  return { scores, errors, total, hits, review };
}

// A reduction needs a carrier, not necessarily more of the requested flavor.
// Mild supports only: never fill space with sugar, salt or a potent spice.
const supports = ["cebolla_granulada", "ajo_granulado", "paprika_dulce", "cebolla_tostada",
  "shiitake_seco", "chile_ancho", "perejil_seco", "paprika_ahumada", "sumac"];

// Only label a real trade-off. A numerically worse variation that also
// changes the recipe more is not a "preserve the recipe" alternative.
export function comparePriorities(catalog: Item[], cards: Suggestion[], original: ReturnType<typeof sensoryProfile> | undefined,
  goals: Goals, axes: string[]): Record<string, string> {
  if (!original || !axes.length || cards.length < 2) return {};
  const choices = cards.filter(c => c.kind === "target").map(({ id, next }) => {
    const profile = sensoryProfile(catalog.filter(i => next.ids.includes(i.id)), next.amounts);
    let error = 0, drift = 0;
    for (const [n, row] of profile.entries()) {
      if (axes.includes(row.axis)) error += Math.abs((row.score ?? 0) - goals[row.axis]);
      else drift += ((row.score ?? 0) - (original[n].score ?? 0)) ** 2;
    }
    return { id, error: Math.round(error * 100), drift: Math.sqrt(drift) };
  });
  if (choices.length < 2) return {};
  const nearest = choices.reduce((a,b) => a.error <= b.error ? a : b);
  const closest = choices.reduce((a,b) => a.drift <= b.drift ? a : b);
  if (nearest.error === closest.error || nearest.drift - closest.drift < .1) return {};
  return { [nearest.id]: "Más cerca de tus metas", [closest.id]: "Conserva más el perfil de la receta" };
}

export function alternatives(catalog: Item[], mix: LabSelection, goals: Goals, options: Context, ordinary: Suggestion[]) {
  const axes = options.priorities;
  if (options.onlySelected) return [];
  if (!axes.length || !validAmounts(mix.ids, mix.amounts, "g")) return ordinary;
  const byId = new Map(catalog.map(i => [i.id, i]));
  if (mix.ids.some(id => !byId.has(id))) return ordinary;
  const items = mix.ids.map(id => byId.get(id)!);
  const before = assess(items, mix, goals, options);
  const lower = axes.filter(k => before.scores[k] - goals[k] > .100001);
  if (!lower.length || before.review.weak) return ordinary;
  const sources = items.filter(i => lower.some(k => potency(i, k) > 0 &&
    (i.perfil_sensorial[k]! >= 3 || !items.some(j => j.perfil_sensorial[k]! >= 3))) &&
    (i.familia !== "Sal" || (lower.includes("salado") && goals.salado === 0)));
  const pool: { card: Suggestion; cost: number }[] = [];
  function consider(card: Suggestion, exchange = false) {
    const { next } = card;
    const after = assess(catalog, next, goals, options);
    if (after.review.weak) return;
    const gains = before.errors.map((v,i) => v - after.errors[i]);
    if (exchange) {
      // A trade must not break a hit, worsen an avoidance, or cost another
      // slider a whole step. A new, unrelated dominant is not a diluent.
      if (before.total - after.total < .1 - 1e-8 || !lower.some(k => gains[axes.indexOf(k)] >= .1 - 1e-8) ||
          gains.some((v,i) => v <= -.1 + 1e-8 || (v < 0 && (goals[axes[i]] === 0 ||
            (before.errors[i] <= .100001 && after.errors[i] > .100001)))) ||
          (after.review.dominant && after.review.dominant !== before.review.dominant)) return;
    }
    const drift = sensoryAxes.reduce((s,k) => axes.includes(k) ? s : s + (after.scores[k] - before.scores[k]) ** 2, 0);
    const removed = mix.ids.some(id => !next.ids.includes(id));
    pool.push({ card, cost: after.total + .15 * (axes.length - after.hits) + .012 * drift +
      .06 * after.review.penalty + (removed ? .07 : 0) });
  }
  ordinary.forEach(card => consider(card));
  const mild = catalog.filter(i => supports.includes(i.id) && !mix.ids.includes(i.id) &&
    !excludedIngredient(i, options) && (i.compatibilidad?.[options.food] ?? 3) >= 3 &&
    (i.id !== "perejil_seco" || !["res","cerdo","cordero"].includes(options.food) || axes.includes("herbal")) &&
    (!lower.includes("dulce") || (i.perfil_sensorial.dulce ?? 0) < 3) &&
    (!["paprika_ahumada", "sumac", "chile_ancho"].includes(i.id) ||
      axes.some(k => goals[k] > before.scores[k] && i.perfil_sensorial[k]! >= 3)));
  for (const item of mild) for (const out of [undefined, ...sources]) {
    if (out && (!lower.some(k => potency(out,k) > potency(item,k)) || mix.amounts[out.id] < minSuggestionGrams)) continue;
    if (items.some(i => i !== out && i.id.startsWith("cebolla_") && item.id.startsWith("cebolla_"))) continue;
    const next = fitExchange(items, mix, item, out, goals, options);
    if (!next) continue;
    if ((item.id === "shiitake_seco" && !axes.includes("umami") && next.amounts[item.id] > 15) ||
        (item.id === "perejil_seco" && !axes.includes("herbal") && next.amounts[item.id] > 12)) continue;
    const reduced = items.filter(i => lower.some(k => potency(i,k) > potency(item,k)))
      .sort((a,b) => (mix.amounts[b.id] - next.amounts[b.id]) - (mix.amounts[a.id] - next.amounts[a.id]))[0];
    if (!out && (!reduced || mix.amounts[reduced.id] - next.amounts[reduced.id] < minSuggestionGrams)) continue;
    const reason = out ? "Sustituye " + out.nombre + " por " + item.nombre + "."
      : "Diluye la mezcla: baja " + reduced.nombre + " sin quitar ingredientes.";
    consider({ id: item.id, next, reason, kind: "target" }, true);
  }
  const ordered = pool.sort((a,b) => a.cost - b.cost).map(p => p.card);
  return ordered.filter((s,i) => ordered.findIndex(t => t.id === s.id) === i).slice(0,2);
}

// Explicit comparison only. The recipe link stays in the UI, while the new
// batch is not forced to inherit its ingredients. Never relax a veto or
// silently reinterpret the user's zero, precision, food or cooking method.
export function reformulate(catalog: Item[], mix: LabSelection, goals: Goals, options: Context) {
  if (options.onlySelected || !options.priorities.length || !validAmounts(mix.ids, mix.amounts, "g")) return;
  const free = { ...options, freeBase: true, recipeId: undefined, keepWeights: true };
  const start = designStarter(catalog, goals, free, options.food);
  if (!start) return;
  const before = assess(catalog, mix, goals, options);
  const candidates = [start, ...designMix(catalog, start, goals, free).suggestions.map(s => s.next)];
  return candidates.map(next => ({ next, ...assess(catalog, next, goals, options) }))
    .filter(p => !p.review.weak && p.total <= before.total - .1 + 1e-8 &&
      !p.next.ids.some(id => !mix.ids.includes(id) && p.next.amounts[id] < minSuggestionGrams) &&
      !options.priorities.some((k,i) => goals[k] === 0 && before.errors[i] === 0 && p.errors[i] !== 0))
    .sort((a,b) => (a.total + .08 * a.review.penalty) - (b.total + .08 * b.review.penalty))[0];
}
