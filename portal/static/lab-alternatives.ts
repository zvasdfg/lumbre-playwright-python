import { excludedIngredient, type BalanceOptions } from "./lab-adjust.ts";
import { citrusShare, designMix, designStarter, fitExchange, jointRecipeChanges, minSuggestionGrams, sourceShare, withinBlendLimits, type Goals, type Suggestion } from "./lab-design.ts";
import { doseImpact, hasFirstUseDose, type KitchenTrial } from "./lab-kitchen.ts";
import { labPreset } from "./lab-presets.ts";
import { sensoryAxes, validAmounts, type LabIngredient, type LabSelection } from "./lab-formula.ts";
import { culinaryReview } from "./lab-culinary.ts";
import { potency } from "./lab-intensity.ts";
import { sensoryProfile } from "./lab-sensory.ts";
import { inGoal } from "./lab-goal-status.ts";

type Item = LabIngredient & { nombre: string; compatibilidad?: Record<string, number | null> };
type Context = BalanceOptions & { priorities: string[]; food: string; trial?: KitchenTrial };

// A sensory score describes intensity, not which family produced it.
// Check the full batch, including the ingredients already in the tray.
export function sourceChecks(catalog: Item[], mix: LabSelection, goals: Goals, options: BalanceOptions) {
  const checks: { matches: boolean; label: string }[] = [];
  const { priorities, heatSource, citrusSource } = options;
  if (heatSource && !options.noHeat && priorities?.includes("picante") && goals.picante > 0) {
    const matches = sourceShare(catalog, mix, heatSource) >= .5;
    checks.push({ matches, label: matches ? "Al menos la mitad del picor proviene de " + heatSource :
      "El picor no proviene principalmente de " + heatSource });
  }
  if (citrusSource && priorities?.includes("citrico") && goals.citrico > 0) {
    const peel = catalog.find(i => i.id === "cascara_" + citrusSource)?.nombre ?? citrusSource;
    const matches = citrusShare(catalog, mix, citrusSource) >= .5;
    checks.push({ matches, label: matches ? "Aroma cítrico de " + peel :
      "El aroma cítrico no proviene principalmente de " + peel });
  }
  return checks;
}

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
  if (!axes.length || cards.length < 2) return {};
  const choices = cards.filter(c => c.kind === "target").map(({ id, next }) => {
    const profile = sensoryProfile(catalog.filter(i => next.ids.includes(i.id)), next.amounts);
    let error = 0, drift = 0;
    for (const [n, row] of profile.entries()) {
      if (axes.includes(row.axis)) error += Math.abs((row.score ?? 0) - goals[row.axis]);
      else if (original) drift += ((row.score ?? 0) - (original[n].score ?? 0)) ** 2;
    }
    const meetsAll = profile.every(row => !axes.includes(row.axis) ||
      (row.score !== null && inGoal(row.score, goals[row.axis])));
    return { id, error: Math.round(error * 100), drift: Math.sqrt(drift), meetsAll, profile };
  });
  if (choices.length < 2) return {};
  // A few hundredths do not make one success better than another. Show
  // the largest difference in an unrequested note that could affect dinner.
  if (choices.length === 2 && choices.every(choice => choice.meetsAll)) {
    const [a, b] = choices;
    const contrast = a.profile.flatMap(({ axis, label, score }, n) => {
      const other = b.profile[n].score;
      if (axes.includes(axis) || score === null || other === null) return [];
      return [{ label, left: score, right: other, delta: Math.abs(score - other) }];
    }).sort((x, y) => y.delta - x.delta)[0];
    if (!contrast || contrast.delta < .1 - 1e-8) return {};
    const targets = a.profile.filter(r => axes.includes(r.axis)).map(r => `${r.label} ${goals[r.axis]}/5`).join(", ");
    const label = `En rango para ${targets}. Otra nota: ${contrast.label} `;
    return { [a.id]: label + contrast.left + "/5", [b.id]: label + contrast.right + "/5" };
  }
  if (!original) return {};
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
  if (before.review.weak) return ordinary;
  const recipe = !options.freeBase && labPreset(options.recipeId);
  const baseline = recipe ? assess(catalog, { ids: Object.keys(recipe.amounts), amounts: recipe.amounts }, goals, options).scores : before.scores;
  const preferred = axes.includes("picante") && goals.picante > 0 && !options.noHeat ? options.heatSource : undefined;
  const currentShare = sourceShare(items, mix, preferred);
  const citrus = axes.includes("citrico") && goals.citrico > 0 ? options.citrusSource : undefined;
  const currentCitrus = citrusShare(items, mix, citrus);
  const needsDilution = !withinBlendLimits(catalog, mix, goals, options);
  // A salt-free formula deliberately requires a portion test. Never
  // retain salt to preserve a dose when the user requested zero.
  const guided = !(axes.includes("salado") && goals.salado === 0) && hasFirstUseDose(mix, catalog, options.food);
  const sources = items.filter(i => lower.some(k => potency(i, k) > 0 &&
    (i.perfil_sensorial[k]! >= 3 || !items.some(j => j.perfil_sensorial[k]! >= 3))) &&
    (i.familia !== "Sal" || (lower.includes("salado") && goals.salado === 0)));
  const pool: { card: Suggestion; cost: number; losesDose: boolean; error: number; hits: number; matches: boolean; largest: number }[] = [];
  function consider(card: Suggestion, exchange = false, sourceSwap?: "picante" | "citrico", joint = false) {
    const { next } = card;
    if (!withinBlendLimits(catalog, next, goals, options)) return;
    const after = assess(catalog, next, goals, options);
    if (after.review.weak) return;
    const gains = before.errors.map((v,i) => v - after.errors[i]);
    const share = sourceShare(catalog, next, preferred);
    const aroma = citrusShare(catalog, next, citrus);
    if ((currentShare >= .5 && share < .5) || (currentCitrus >= .5 && aroma < .5)) return;
    if (sourceSwap === "picante" && (share < .5 || share <= currentShare)) return;
    if (sourceSwap === "citrico" && (aroma < .5 || aroma <= currentCitrus)) return;
    if (sourceSwap && (after.hits < before.hits ||
        (before.hits < axes.length && before.total - after.total < .1 - 1e-8) ||
        after.total > before.total + .05 || gains.some((gain,i) => gain < -1e-8 &&
          (goals[axes[i]] === 0 || (before.errors[i] <= .100001 && after.errors[i] > .100001))))) return;
    if (exchange) {
      // A trade must not break a hit, worsen an avoidance, or cost another
      // slider a whole step. A new, unrelated dominant is not a diluent.
      if (before.total - after.total < .1 - 1e-8 || !lower.some(k => gains[axes.indexOf(k)] >= .1 - 1e-8) ||
          gains.some((v,i) => v <= -.1 + 1e-8 || (v < 0 && (goals[axes[i]] === 0 ||
            (before.errors[i] <= .100001 && after.errors[i] > .100001)))) ||
          (after.review.dominant && after.review.dominant !== before.review.dominant)) return;
    }
    // A barely closer slider doesn't justify introducing a new lead.
    // Compare both to the tray and to the recipe so successive small
    // additions can't hide the accumulated displacement.
    let drift = 0, largest = 0;
    for (const k of sensoryAxes) if (!axes.includes(k)) {
      const change = Math.abs(after.scores[k] - before.scores[k]);
      const displacement = Math.abs(after.scores[k] - baseline[k]);
      largest = Math.max(largest, change);
      drift += .02 * change ** 2 + .18 * Math.max(0, displacement - 1) ** 2;
    }
    const gain = before.total - after.total;
    if (!needsDilution && largest >= 1.5 && gain < .2 * largest && after.hits <= before.hits &&
        (!sourceSwap || after.review.dominant)) return;
    const removed = mix.ids.some(id => !next.ids.includes(id));
    const dose = doseImpact(catalog, mix, next, options, options.trial);
    const losesDose = guided && !hasFirstUseDose(next, catalog, options.food);
    if (joint && (losesDose || dose.penalty || (preferred && share < .5) || (citrus && aroma < .5) ||
        (after.review.dominant && after.review.dominant !== before.review.dominant))) return;
    const additions = next.ids.filter(id => !mix.ids.includes(id)).length;
    pool.push({ card, losesDose, error: after.total, hits: after.hits,
      matches: !!(preferred || citrus) && (!preferred || share >= .5) && (!citrus || aroma >= .5), largest,
      cost: after.total + .32 * (axes.length - after.hits) + drift + (joint ? .12 * (additions - 1) : 0) +
      .06 * after.review.penalty + (removed ? .07 : 0) + dose.penalty + (losesDose ? .35 : 0) -
      (preferred && share >= .5 ? .4 : 0) - (aroma >= .5 ? .4 : 0) });
  }
  ordinary.forEach(card => consider(card));
  // One new spice cannot always supply two missing notes. Look one step
  // ahead, but only offer the combined change if it closes the whole brief.
  // Both additions stay explicit and reversible; the tray is never mutated.
  if (axes.length > 1 && before.hits + 1 < axes.length && mix.ids.length <= 10 &&
      !pool.some(p => p.hits === axes.length) && !needsDilution) {
    for (const first of ordinary) {
      if (first.kind !== "target" || !mix.ids.every(id => first.next.ids.includes(id))) continue;
      const firstFit = assess(catalog, first.next, goals, options);
      if (firstFit.hits <= before.hits) continue;
      const followups = designMix(catalog, first.next, goals, { ...options, keepWeights: true });
      for (const second of followups.suggestions) {
        const { next } = second;
        if (second.kind !== "target" || next.amounts[first.id] < minSuggestionGrams ||
            next.amounts[second.id] < minSuggestionGrams) continue;
        const final = assess(catalog, next, goals, options);
        if (final.hits !== axes.length || final.total >= before.total - .1 ||
            axes.some((k,i) => goals[k] === 0 && final.errors[i] > before.errors[i])) continue;
        const reason = "Para alcanzar las metas juntas, añade también " +
          byId.get(second.id)!.nombre + " (" + next.amounts[second.id] + " g).";
        consider({ id: first.id, kind: "target", next, reason });
      }
    }
  }
  // A pepper-led recipe may hit the numeric heat target before the cook
  // chooses chile. Offer the swap explicitly; never modify on selection.
  if (preferred && currentShare < .5 && !needsDilution) {
    const family = preferred === "chile" ? "Chile" : "Pimienta";
    const leads = items.filter(i => i.familia !== family && (i.perfil_sensorial.picante ?? 0) >= 2);
    const choices = catalog.filter(i => i.familia === family && (i.perfil_sensorial.picante ?? 0) >= 2 &&
      !mix.ids.includes(i.id) && !excludedIngredient(i, options) && (i.compatibilidad?.[options.food] ?? 3) >= 3);
    // If another goal needs a different ingredient, preview the two
    // changes together. The cook accepts both or neither. No hidden edits.
    const additions = axes.length > 1 ? ordinary.filter(c => c.kind === "target" &&
      !choices.some(item => item.id === c.id) && mix.ids.every(id => c.next.ids.includes(id))) : [];
    for (const seed of [mix, ...additions.map(c => c.next)]) {
      const combined = seed.ids.map(id => byId.get(id)!);
      const accent = combined.find(i => !mix.ids.includes(i.id));
      for (const item of choices) for (const out of [undefined, ...leads]) {
        const fitted = fitExchange(combined, seed, item, out, goals, options, "picante");
        if (!fitted || (accent && fitted.amounts[accent.id] < minSuggestionGrams)) continue;
        const next = { ids: [item.id, ...fitted.ids.filter(id => id !== item.id)], amounts: fitted.amounts };
        const swap = out ? "Sustituye " + out.nombre + " por " + item.nombre + "." : "Picor de " + preferred + ".";
        const reason = swap + (accent ? " También añade " + accent.nombre + " (" + fitted.amounts[accent.id] + " g)." : "");
        consider({ id: item.id, next, kind: before.hits === axes.length ? "balance" : "target", reason }, false, "picante");
      }
    }
  }
  // Two peels can give the same number. Let the cook replace the old
  // aroma explicitly even when every intensity is already in range.
  const peel = citrus && byId.get("cascara_" + citrus);
  if (peel && !mix.ids.includes(peel.id) && !needsDilution && !excludedIngredient(peel, options) &&
      (peel.compatibilidad?.[options.food] ?? 3) >= 3) {
    const oldPeels = items.filter(item => item.id.startsWith("cascara_"));
    for (const out of [...oldPeels, undefined]) {
      const next = fitExchange(items, mix, peel, out, goals, options, "citrico");
      if (!next) continue;
      const reason = out ? "Sustituye " + out.nombre + " por " + peel.nombre + "." : "Prioriza el aroma de " + peel.nombre + ".";
      consider({ id: peel.id, next, kind: before.hits === axes.length ? "balance" : "target", reason }, false, "citrico");
    }
  }
  const mild = lower.length ? catalog.filter(i => supports.includes(i.id) && !mix.ids.includes(i.id) &&
    !excludedIngredient(i, options) && (i.compatibilidad?.[options.food] ?? 3) >= 3 &&
    (i.id !== "perejil_seco" || !["res","cerdo","cordero"].includes(options.food) || axes.includes("herbal")) &&
    (!lower.includes("dulce") || (i.perfil_sensorial.dulce ?? 0) < 3) &&
    (!["paprika_ahumada", "sumac", "chile_ancho"].includes(i.id) ||
      axes.some(k => goals[k] > before.scores[k] && i.perfil_sensorial[k]! >= 3))) : [];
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
  // A pair of adjustments can succeed even when neither would be a good
  // first step. Don't promote a numerical hit at the expense of a usable
  // dose, the chosen source or an unsolicited new dominant flavor.
  if (recipe && before.hits < axes.length && !needsDilution && !pool.some(p => p.hits === axes.length && !p.losesDose &&
      (!(preferred || citrus) || p.matches))) {
    const carriers = supports.filter(id => !["paprika_ahumada", "sumac", "chile_ancho"].includes(id));
    for (const card of jointRecipeChanges(catalog, mix, goals, options, carriers)) {
      consider(card, false, undefined, true);
    }
  }
  // Don't trade a usable dose for less than a slider step if an equally
  // suitable source keeps the same number of goals. Stronger alternatives
  // remain available when they offer a meaningful advantage.
  const guidedPool = pool.filter(p => !p.losesDose || !pool.some(q => !q.losesDose &&
    q.hits >= p.hits && q.error <= p.error + .1 && (!p.matches || q.matches)));
  // With the same source and an equally precise hit, avoid introducing
  // a large second flavor just to fill the second slot.
  const ordered = guidedPool.filter(p => !(recipe && p.matches && axes.length === 1 && p.hits === 1 &&
    p.largest >= 1.5 && guidedPool.some(q => q.matches && q.hits === 1 && q.error <= p.error + 1e-8 &&
      q.largest < 1 && q.cost < p.cost && (!q.losesDose || p.losesDose))))
    .sort((a,b) => {
      const complete = (p: typeof a) => recipe && axes.length > 1 && !p.losesDose &&
        p.hits === axes.length && (!(preferred || citrus) || p.matches);
      return Number(complete(b)) - Number(complete(a)) || a.cost - b.cost;
    }).map(p => p.card);
  const shown = ordered.filter((s,i) => ordered.findIndex(t => t.id === s.id) === i).slice(0,2);
  // A comparison is only true for the exact two formulas it described.
  if (shown.length === 2 && shown.every(s => ordinary.includes(s))) return shown;
  return shown.map(s => s.standaloneReason ? { ...s, reason: s.standaloneReason } : s);
}

// Preview only. The recipe link stays in the UI, while the new
// batch is not forced to inherit its ingredients. Never relax a veto or
// silently reinterpret the user's zero, precision, food or cooking method.
export function reformulate(catalog: Item[], mix: LabSelection, goals: Goals, options: Context) {
  if (options.onlySelected || !options.priorities.length || !validAmounts(mix.ids, mix.amounts, "g")) return;
  const free = { ...options, freeBase: true, keepWeights: true };
  const penalty = (next: LabSelection) => doseImpact(catalog, mix, next, options, options.trial).penalty;
  const start = designStarter(catalog, goals, free, options.food, penalty);
  if (!start) return;
  const before = assess(catalog, mix, goals, options);
  const candidates = [start, ...designMix(catalog, start, goals, free).suggestions.map(s => s.next)];
  const fits = (next: LabSelection) => sourceChecks(catalog, next, goals, options).every(c => c.matches);
  const missing = !fits(mix);
  return candidates.map(next => ({ next, ...assess(catalog, next, goals, options) }))
    .filter(p => !p.review.weak && withinBlendLimits(catalog, p.next, goals, free) && fits(p.next) &&
      (p.total <= before.total - .1 + 1e-8 ||
       (p.hits === options.priorities.length && (missing || p.hits > before.hits))) &&
      !p.next.ids.some(id => !mix.ids.includes(id) && p.next.amounts[id] < minSuggestionGrams) &&
      !options.priorities.some((k,i) => goals[k] === 0 && before.errors[i] === 0 && p.errors[i] !== 0))
    .sort((a,b) => b.hits - a.hits ||
      (a.total + .08 * a.review.penalty + penalty(a.next)) - (b.total + .08 * b.review.penalty + penalty(b.next)))[0];
}
