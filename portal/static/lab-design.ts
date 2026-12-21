import { excludedIngredient, type BalanceOptions } from "./lab-adjust.ts";
import { labGramTotal, sensoryAxes, validAmounts, type LabIngredient, type LabSelection } from "./lab-formula.ts";
import { labSteps, toBatch } from "./lab-scale.ts";
import { sensoryProfile } from "./lab-sensory.ts";
import { intensity, masking, potency, targetLoad } from "./lab-intensity.ts";
import { labPreset, labPresets } from "./lab-presets.ts";
import { foods } from "./lab-bases.ts";
import { starterBases } from "./lab-starter-bases.ts";
import { hasFirstUseDose } from "./lab-kitchen.ts";
import { culinaryReview } from "./lab-culinary.ts";
import { inGoal } from "./lab-goal-status.ts";

type Item = LabIngredient & { nombre: string; compatibilidad?: Record<string, number | null> };
export type Goals = Record<string, number>;
export type Suggestion = { id: string; next: LabSelection; reason: string; standaloneReason?: string; kind: "target" | "balance" };
type Design = { mix: LabSelection; suggestions: Suggestion[]; note?: string; guidance?: string; minorOnly?: boolean; reached?: boolean };

// Recommendation thresholds for a 100 g batch, not weighing precision or
// a claim about perception. Never round a potent ingredient up to qualify.
export const minSuggestionGrams = 3;
const minGoalGain = .1; // One slider step on the 0–5 scale.

const empty = (): LabSelection => ({ ids: [], amounts: {} });
const one = (id: string): LabSelection => ({ ids: [id], amounts: { [id]: 100 } });
const byId = (catalog: Item[]) => new Map(catalog.map(item => [item.id, item]));
const usable = (item: Item) => sensoryAxes.every(key => {
  const value = item.perfil_sensorial[key];
  return typeof value === "number" && value >= 0 && value <= 5;
});
const hot = (item: Item) => item.perfil_sensorial.picante! >= 3;
const sourceAlternatives = { chile: ["chile_pasilla"], pimienta: ["pimienta_blanca", "pimienta_verde"] };
// A source preference is not an exclusion. Compare its contribution to the
// picor, not the grams of a mild paprika or a trace of very hot chile.
function preferredHeat(item: Item, source: BalanceOptions["heatSource"]) {
  return !!source && item.familia === (source === "chile" ? "Chile" : "Pimienta") &&
    (item.perfil_sensorial.picante ?? 0) >= 2;
}
function sourceMinimum(item: Item, axis: "picante" | "citrico", goals: Goals, step: number) {
  return Math.max(minSuggestionGrams, Math.ceil(50 * targetLoad(goals[axis]) / potency(item, axis) / step) * step);
}
function contribution(items: Item[], mix: LabSelection, axis: "picante" | "citrico", matches: (item: Item) => boolean) {
  let chosen = 0, total = 0;
  for (const item of items) {
    const signal = potency(item, axis) * (mix.amounts[item.id] ?? 0);
    if (matches(item)) chosen += signal;
    total += signal;
  }
  return total ? chosen / total : 0;
}
export function sourceShare(items: Item[], mix: LabSelection, source: BalanceOptions["heatSource"]) {
  return source ? contribution(items, mix, "picante", item => preferredHeat(item, source)) : 0;
}
export function citrusShare(items: Item[], mix: LabSelection, source: BalanceOptions["citrusSource"]) {
  return source ? contribution(items, mix, "citrico", item => item.id === "cascara_" + source) : 0;
}
const salt = (item: Item) => item.familia === "Sal";
const strongHerb = (item: Item) => ["romero", "tomillo", "salvia_seca", "oregano_mexicano", "laurel"].includes(item.id);
// An explicit high heat preference can give black pepper more space. This
// never raises the allowance for árbol, other chiles or pungent spices.
// The upper 50 g corresponds to the catalog's 5 g/kg at 10 g of blend/kg.
const black = (item: Item) => item.id === "pimienta_negra";
const onion = (item: Item) => item.id === "cebolla_granulada" || item.id === "cebolla_tostada";
function bounds(goals: Goals, options: BalanceOptions, selection: LabSelection) {
  const recipe = labPreset(options.recipeId);
  const food = recipe?.food ?? options.food;
  const seafood = food === "pescado" || food === "mariscos";
  const pepper = options.priorities?.includes("picante") && !options.noHeat && !seafood
    ? Math.max(25, Math.min(50, Math.round(10 * (goals.picante || 0)))) : 25;
  // In a recipe variation, keep even the softer bases (onion, sugar)
  // from becoming most of the batch when two extreme targets compete.
  // Anchor to the recipe, not the preceding gesture: repeated additions
  // cannot halve the salt by compounding small changes. Explicit salt goals,
  // removals and already lower quantities take precedence.
  const protect = recipe && !options.freeBase;
  const preserveSalt = recipe && options.priorities?.length && !options.priorities.includes("salado");
  const startingSalt = recipe?.amounts.sal_kosher ?? 0;
  const saltFloor = Math.max(1, protect ? Math.ceil(.7 * startingSalt) : Math.floor(startingSalt / 2));
  // A second suggestion must not turn a previously accepted smoky accent
  // into a full-strength chile, or stack two of them to bypass the cap.
  const smokeAccent = (item: Item) => !!recipe && options.priorities?.includes("ahumado") === true &&
    !(options.priorities.includes("picante") && goals.picante >= 2) &&
    hot(item) && !recipe.amounts[item.id] && (item.perfil_sensorial.ahumado ?? 0) >= 4;
  function maximum(item: Item) {
    // Lemon peel is an aroma, not the acidifier. Don't increase it just
    // to fill an acidity target; propose sumac or black lime instead.
    if (item.id === "cascara_limon" && options.priorities?.includes("acido") && goals.acido >= 2 &&
        !options.priorities.includes("citrico") && !selection.ids.some(id => id === "sumac" || id === "limon_negro")) {
      return Math.min(cap(item), recipe?.amounts[item.id] ?? selection.amounts[item.id] ?? 15);
    }
    if (black(item)) return seafood ? 15 : pepper;
    if (seafood && item.familia === "Chile") return Math.min(cap(item), hot(item) ? 10 : 20);
    if (salt(item)) {
      if (!preserveSalt || !startingSalt) return cap(item);
      const current = selection.amounts[item.id];
      return current && current < saltFloor ? current : Math.min(60, Math.floor((protect ? 1.2 : 1.5) * startingSalt));
    }
    if (selection.ids.length >= 3 && item.id === "comino") return 10;
    if (selection.ids.length >= 3 && item.id === "pimienta_rosa") return 15;
    if (!recipe) {
      // A hand-picked pair can be a concentrate. A complete design has
      // room for supports, so do not fill it with a single aromatic.
      if (selection.ids.length < 3) return cap(item);
      if (item.id === "paprika_dulce") return 40;
      return Math.min(cap(item), 35);
    }
    // An accent shouldn't fill the jar just because another flavor is
    // being reduced. Use the same limits across the full slider, including
    // zero. A salt adjustment needs room to redistribute the rest.
    const start = recipe.amounts[item.id];
    // Removing sweetness from a BBQ base should primarily trim its sugar,
    // not turn the support chiles or garlic into a replacement filler.
    if (start && protect && recipe.amounts.azucar_morena && options.priorities?.includes("dulce") &&
        goals.dulce < 1 && item.familia !== "Endulzante" && item.id !== "paprika_ahumada" &&
        !options.priorities.some(k => k !== "dulce" && item.perfil_sensorial[k]! >= 3)) {
      return Math.min(cap(item), Math.ceil(2 * start));
    }
    if (start && options.priorities?.length && !options.priorities.includes("salado") &&
        options.priorities.every(axis => item.perfil_sensorial[axis]! < 3) &&
        selection.ids.length >= Object.keys(recipe.amounts).length) {
      return Math.min(40, cap(item), Math.ceil(1.5 * start));
    }
    // Pepper-led rubs can take a chile accent, not a new chile base.
    if (item.familia === "Chile" && !start && recipe.amounts.pimienta_negra &&
        !recipe.amounts.paprika_ahumada && !options.priorities?.includes("ahumado")) {
      // Sweet paprika has zero heat in this catalog. It can carry 5 g more
      // than a chile accent when explicitly replacing part of the salt.
      if (item.id === "paprika_dulce" && options.priorities?.includes("salado") && goals.salado < 4) return 20;
      return Math.min(cap(item), 15);
    }
    // Toastiness is support, not a main smoke source.
    if (item.id === "cebolla_tostada" && !recipe.amounts[item.id] && options.priorities?.includes("ahumado")) return 25;
    return Math.min(40, cap(item));
  }
  function minimum(item: Item, grams: number) {
    if (preserveSalt && salt(item) && recipe?.amounts[item.id]) return Math.min(grams, saltFloor);
    // Preserve accepted ingredients without turning them into traces. Never
    // raise an existing pinch (or the cap on a potent spice) to meet a floor.
    if (!options.priorities?.length) return Math.min(grams, 1);
    const original = recipe?.amounts[item.id] ?? 0;
    if (protect && recipe.amounts.azucar_morena && options.priorities?.includes("dulce") &&
        goals.dulce < 1 && item.familia === "Chile" && !options.priorities.some(k =>
          k !== "dulce" && item.perfil_sensorial[k]! >= 3 && goals[k] < 1)) {
      return Math.min(grams, maximum(item), original || minSuggestionGrams);
    }
    const adjustable = options.priorities.some(k => item.perfil_sensorial[k]! >= 3);
    const signature = sensoryAxes.some(k => item.perfil_sensorial[k]! >= 4);
    const reducing = options.priorities.some(k => item.perfil_sensorial[k]! >= 3 && goals[k] < 1);
    const support = protect && !reducing && !salt(item)
      ? Math.ceil(original * (signature && item.familia !== "Endulzante" ? .5 : .4))
      : !adjustable && signature && !salt(item) ? Math.floor(original / 3) : 0;
    return Math.min(grams, maximum(item), Math.max(minSuggestionGrams, support));
  }
  return {
    min: minimum,
    max: maximum,
    limits: [{ test: salt, grams: 80 }, { test: hot, grams: pepper },
      { test: (item: Item) => hot(item) && !black(item), grams: 25 },
      { test: smokeAccent, grams: 10 },
      // Combining two assertive herbs or several peels must not multiply
      // the space reserved for that note in the dry batch.
      { test: strongHerb, grams: 25 },
      ...(selection.ids.length >= 3 ? [
        { test: onion, grams: 35 },
        { test: (item: Item) => item.familia === "Allium", grams: 45 },
        // Keep salt-free three-part herb rubs feasible (35 g peel + two
        // mild herbs). Starters have stricter family limits below.
        { test: (item: Item) => item.familia === "Hierba", grams: selection.ids.length === 3 ? 65 : 40 },
        { test: (item: Item) => item.familia === "Umami", grams: 40 },
      ] : []),
      { test: (item: Item) => item.familia === "Citrico", grams: 45 }],
  };
}
type Bounds = ReturnType<typeof bounds>;
const gramStep = (step = 1) => labSteps.find(s => s === step) ?? 1;

export function initialGoals(catalog: Item[], base: LabSelection): Goals {
  const items = catalog.filter(item => base.ids.includes(item.id));
  // Native sliders have 0.1 steps. Round their initial position only, never
  // the ingredient-weighted readings shown in the comparison or used below.
  return Object.fromEntries(sensoryProfile(items, base.amounts).map(({ axis, value }) =>
    [axis, value === null ? 0 : Math.round(Number((value * 10).toPrecision(13))) / 10]));
}

function readings(items: Item[], base: LabSelection): Goals {
  return Object.fromEntries(sensoryProfile(items, base.amounts).map(row => [row.axis, row.score ?? 0]));
}

// These are proposal guardrails in the dry batch, not doses per kg of food.
// A singleton is an unfinished selection, never a recommendation to use neat.
function cap(item: Item) {
  if (salt(item)) return 80;
  if (item.id === "clavo_olor") return 1;
  if (strongHerb(item)) return 15;
  if (item.id === "paprika_ahumada") return 35;
  // Keep garlic as an accent rather than using it as the bulk of a
  // salt/pepper/garlic rub when only the heat axis is specified.
  if (item.id === "ajo_granulado") return 30;
  if (item.familia === "Especia_calida" || item.id === "chile_arbol") return 8;
  if (hot(item)) return 25;
  if (item.familia === "Umami") return 35;
  if (["Hierba", "Citrico", "Semilla_aromatica", "Tostado"].includes(item.familia)) return 35;
  return 70;
}

function concentrated(items: Item[], mix: LabSelection, { max, limits }: Bounds) {
  return items.length > 1 && (items.some(item => mix.amounts[item.id] > max(item)) ||
    limits.some(({ test, grams }) => labGramTotal(items.filter(test).map(item => mix.amounts[item.id])) > grams));
}

// Validate in the context the editor will actually keep after accepting a
// preview. A free recipe variant still has a food, recipe and family limits.
export function withinBlendLimits(catalog: Item[], mix: LabSelection, goals: Goals, options: BalanceOptions) {
  if (!validAmounts(mix.ids, mix.amounts, "g")) return false;
  const items = catalog.filter(item => mix.ids.includes(item.id));
  return items.length === mix.ids.length && items.every(item => usable(item) && !excludedIngredient(item, options))
    && !concentrated(items, mix, bounds(goals, options, mix));
}

// The groups are disjoint or nested (e.g. hot, hot except black pepper).
// Fill the best available scores first, keeping the same minima and scale ticks
// as the mixer. This is the reachable interval for ONE axis, not a promise
// that several maxima can be reached at once.
export function goalRange(catalog: Item[], mix: LabSelection, key: string, goals: Goals, options: BalanceOptions) {
  if (mix.ids.length < 2 || !sensoryAxes.includes(key)) return;
  const items = catalog.filter(item => mix.ids.includes(item.id));
  if (items.length !== mix.ids.length || !items.every(usable)) return;
  const step = gramStep(options.step);
  const { min: minimum, max, limits } = bounds(goals, options, mix);
  function extreme(order: number, ratio = 0, pass = 0): number | undefined {
    // For a masked note, optimize signal / (1 + mask) by iteratively
    // ordering on signal - ratio * mask. Other axes need only one pass.
    const merit = (item: Item) => potency(item, key) - ratio * masking(item, key);
    const sorted = [...items].sort((a, b) => order * (merit(a) - merit(b)));
    const rows = sorted.map(item => ({ item, ticks: Math.round(minimum(item, mix.amounts[item.id]) / step) }));
    let left = 100 / step - rows.reduce((n, r) => n + r.ticks, 0);
    for (const row of rows) {
      let room = Math.min(left, Math.round(max(row.item) / step) - row.ticks);
      for (const group of limits) if (group.test(row.item)) {
        const used = rows.reduce((sum, r) => sum + (group.test(r.item) ? r.ticks : 0), 0);
        room = Math.min(room, group.grams / step - used);
      }
      if (room < 0) return;
      row.ticks += room;
      left -= room;
    }
    if (left) return;
    const signal = rows.reduce((n, r) => n + r.ticks * potency(r.item, key), 0);
    const mask = rows.reduce((n, r) => n + r.ticks * masking(r.item, key), 0);
    const load = signal / (100 / step + mask);
    if (key === "amargo" && Math.abs(load - ratio) > 1e-10 && pass < items.length + 1) {
      return extreme(order, load, pass + 1);
    }
    return Math.round(Number((intensity(load) * 100).toPrecision(13))) / 100;
  }
  const min = extreme(1), high = extreme(-1);
  if (min !== undefined && high !== undefined) return { min, max: high };
}

// A free axis can unlock different limits when it is explicitly adjusted
// (notably pepper and the salt floor of a recipe). Preview the extremes of
// that gesture, not the bounds of a slider the user has not yet moved.
export function sliderRange(catalog: Item[], mix: LabSelection, key: string, goals: Goals, options: BalanceOptions) {
  if ((key === "picante" && options.noHeat) || (key === "salado" && options.noSalt)) return;
  const priorities = [...new Set([...(options.priorities ?? []), key])];
  const high = goalRange(catalog, mix, key, { ...goals, [key]: 5 }, { ...options, priorities });
  if (!high || key !== "picante") return high;
  const low = goalRange(catalog, mix, key, { ...goals, [key]: 0 }, { ...options, priorities });
  return { min: low?.min ?? high.min, max: high.max };
}

function batch(ids: string[], amounts: LabSelection["amounts"], step: number): LabSelection {
  if (!ids.length) return empty();
  return ids.length === 1 ? one(ids[0]) : toBatch({ ids, amounts }, step) ?? empty();
}

export function removeFromMix(base: LabSelection, id: string, step = 1): LabSelection | null {
  if (!base.ids.includes(id)) return null;
  return batch(base.ids.filter(key => key !== id), base.amounts, gramStep(step));
}

// Optional, one removal at a time. A small quantity is not by itself a
// reason to discard a potent spice. No automatic edits to the accepted tray.
export function simplifyMix(catalog: Item[], mix: LabSelection, goals: Goals, options: BalanceOptions) {
  if (mix.ids.length < 3) return;
  const items = catalog.filter(item => mix.ids.includes(item.id));
  if (items.length !== mix.ids.length || !items.every(usable)) return;
  const axes = options.priorities ?? [];
  const step = gramStep(options.step);
  const rules = bounds(goals, options, mix);
  const actual = readings(items, mix);
  for (const item of items) {
    const grams = mix.amounts[item.id];
    if (grams > minSuggestionGrams || salt(item) || strongHerb(item) || hot(item) || cap(item) < 15) continue;
    const avoided = axes.filter(k => goals[k] === 0 && item.perfil_sensorial[k]! >= 3);
    if (!avoided.length && grams >= minSuggestionGrams) continue;
    const remaining = items.filter(i => i !== item);
    const smaller = removeFromMix(mix, item.id, step);
    if (!smaller) continue;
    // Redistribute only the removed grams. Do not re-optimize the rest of
    // the recipe or relax budgets just because it now has fewer components.
    const next = fit(remaining, smaller, goals, step, rules, [], { enforce: true });
    if (concentrated(remaining, next, rules) ||
        next.ids.some(id => next.amounts[id] < mix.amounts[id])) continue;
    const after = readings(remaining, next);
    if (axes.some(k => Math.abs(goals[k] - after[k]) > Math.abs(goals[k] - actual[k]) + 1e-8)) continue;
    if (avoided.some(k => after[k] >= actual[k])) continue;
    if (sensoryAxes.some(k => !avoided.includes(k) && Math.abs(after[k] - actual[k]) > .1 + 1e-8)) continue;
    return { item, next };
  }
}

export function addToMix(catalog: Item[], base: LabSelection, id: string, options: BalanceOptions = {}): LabSelection | null {
  const index = byId(catalog);
  const item = index.get(id);
  if (!item || !usable(item) || excludedIngredient(item, options) || base.ids.includes(id) || base.ids.length >= 12) return null;
  if (!base.ids.length) return one(id);
  if (base.ids.some(key => !index.has(key) || excludedIngredient(index.get(key)!, options))) return null;
  const size = cap(item);
  const first = index.get(base.ids[0])!;
  // When both choices are concentrated, retain a proportional preview and
  // flag it below instead of quietly adding a third ingredient to dilute it.
  const grams = base.ids.length === 1 ? (cap(first) < 35 && size >= 35 ? 100 - cap(first)
    : size < 35 && cap(first) >= 35 ? size : Math.round(100 * size / (size + cap(first))))
    : Math.min(size, salt(item) ? 30 : size >= 35 ? 10 : 5);
  const weights = Object.fromEntries(base.ids.map(key => [key, Math.max(.01, Math.round(base.amounts[key] * (100 - grams)) / 100)]));
  return toBatch({ ids: [...base.ids, id], amounts: { ...weights, [id]: grams } }, gramStep(options.step));
}

// Descend the squared distance to explicit targets only. Each move
// transfers whole scale ticks between two *accepted* ingredients. Compute the
// nearest improving transfer analytically instead of looping over 10,000 ticks.
type FitOptions = { previous?: LabSelection; enforce?: boolean; recipe?: boolean; beforeAddition?: LabSelection; character?: boolean;
  emphasis?: { axes: string[]; weight: number } };
function fit(items: Item[], base: LabSelection, goals: Goals, step: number, rules: Bounds, axes: string[],
  { previous, enforce, recipe, beforeAddition, emphasis, character }: FitOptions): LabSelection {
  if (items.length < 2 || !items.every(usable)) return base;
  const ticks = 100 / step;
  const weights = items.map(item => Math.round(base.amounts[item.id] / step));
  const { limits } = rules;
  // Invert the response at each goal. For bitterness the corresponding
  // hyperplane is signal - target * mask = target. Below the minimum,
  // optimize the actual attainable ratio, not just its numerator at zero.
  const loads = axes.map(key => targetLoad(goals[key]));
  const slopes = loads.map(load => 15 / (2 + load));
  const vectors = items.map(item => axes.map((key, k) =>
    (potency(item, key) - loads[k] * masking(item, key)) * slopes[k]));
  const importance = emphasis && axes.map(key => emphasis.axes.includes(key) ? emphasis.weight : 1);
  const gap = axes.map((_, k) => loads[k] * slopes[k] * ticks -
    weights.reduce((sum, w, i) => sum + w * vectors[i][k], 0));
  // A stored or manually composed mix already matching the displayed values
  // must survive reopening, despite the sliders' one-decimal resolution.
  if (!previous && (!enforce || !concentrated(items, base, rules))) {
    const start = initialGoals(items, base);
    if (axes.every(key => start[key] === goals[key])) return base;
  }
  // The prior tiebreaks similar proposals and keeps recipe variations close
  // to the reference, without setting hidden goals on the ten taste axes.
  const prior = previous && previous.ids.length >= 2
    ? items.map(item => Math.round((previous.amounts[item.id] ?? 0) / step)) : null;
  const groups = limits.map(({ test, grams }) => ({
    member: items.map(test), limit: grams / step,
    total: weights.reduce((sum, w, j) => sum + (test(items[j]) ? w : 0), 0),
  }));
  const min = items.map(item => Math.round(rules.min(item, beforeAddition?.amounts[item.id] ?? base.amounts[item.id]) / step));
  const max = items.map(item => Math.round(rules.max(item) / step));
  // A removal, veto or second chile can put the starting proportions above a
  // guardrail. Release that excess to an accepted base before fitting targets.
  function transfer(from: number, to: number, amount: number) {
    weights[from] -= amount;
    weights[to] += amount;
    for (const group of groups) group.total += amount * (+group.member[to] - +group.member[from]);
    for (let k = 0; k < gap.length; k++) gap[k] -= amount * (vectors[to][k] - vectors[from][k]);
  }
  function available(i: number, j: number) {
    let room = Math.min(weights[i] - min[i], max[j] - weights[j]);
    for (const group of groups) {
      if (group.member[j] && !group.member[i]) room = Math.min(room, group.limit - group.total);
    }
    return room;
  }
  // addToMix scales every existing weight. Restore the pre-addition floor
  // before optimizing, so repeated proposals cannot dilute it cumulatively.
  for (let j = 0; j < items.length; j++) {
    for (let i = items.length - 1; weights[j] < min[j] && i >= 0; i--) {
      const n = Math.min(min[j] - weights[j], available(i, j));
      if (n > 0) transfer(i, j, n);
    }
  }
  for (let i = 0; i < items.length; i++) for (let j = 0; j < items.length; j++) {
    if (i === j) continue;
    let excess = weights[i] - max[i];
    for (const group of groups) {
      if (group.member[i] && !group.member[j]) excess = Math.max(excess, group.total - group.limit);
    }
    const n = Math.min(excess, available(i, j));
    if (n > 0) transfer(i, j, n);
  }
  // First optimize the requested flavors. Once settled, trade only between
  // ingredients with identical scores on the chosen axis to keep the other
  // nine notes as close as possible to the recipe. No target can move here.
  let inertia = recipe ? .4 : 4;
  let preserve = false;
  for (let pass = 0; pass < 48; pass++) {
    let best = 0, from = -1, to = -1, amount = 0;
    for (let i = 0; i < items.length; i++) for (let j = 0; j < items.length; j++) {
      if (i === j) continue;
      const room = available(i, j);
      if (room <= 0) continue;
      if (preserve && vectors[i][0] !== vectors[j][0]) continue;
      let dot = 0, norm = 0, crossing = false;
      for (let k = 0; k < gap.length; k++) {
        const d = vectors[j][k] - vectors[i][k];
        const weight = importance?.[k] ?? 1;
        if (loads[k] === 1) {
          if ((gap[k] > 0) !== (gap[k] > room * d)) crossing = true;
          if (gap[k] <= 0) continue;
        }
        dot += gap[k] * d * weight;
        norm += d * d * weight;
      }
      if (prior) {
        dot += inertia * ((weights[i] - prior[i]) - (weights[j] - prior[j]));
        norm += 2 * inertia;
      }
      if (dot <= 0) continue;
      let n = Math.min(room, Math.round(dot / norm));
      let gain = n * (2 * dot - n * norm);
      if (crossing) {
        // A 5 is a lower bound on load, not a request to remove a gram
        // from an already intense recipe. At the knee use the exact
        // piecewise quadratic on whole ticks (at most 14 comparisons).
        const benefit = (move: number) => {
          let value = prior ? 2 * inertia * move * (weights[i] - prior[i] - weights[j] + prior[j] - move) : 0;
          for (let k = 0; k < gap.length; k++) {
            const after = gap[k] - move * (vectors[j][k] - vectors[i][k]);
            const a = loads[k] === 1 ? Math.max(0, gap[k]) : gap[k];
            const b = loads[k] === 1 ? Math.max(0, after) : after;
            value += (a * a - b * b) * (importance?.[k] ?? 1);
          }
          return value;
        };
        let lo = 0, hi = room;
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (benefit(mid + 1) > benefit(mid)) lo = mid + 1;
          else hi = mid;
        }
        n = lo;
        gain = benefit(n);
      }
      if (gain > best + 1e-7) {
        best = gain; from = i; to = j; amount = n;
      }
    }
    // Once the recipe prior stalls, close any residual larger than half
    // a slider step using the same bounded transfers. Never trade one
    // chosen axis for another, or oscillate back toward the prior.
    if (!best && recipe && prior && !preserve && inertia && gap.some((g, k) =>
        (loads[k] === 1 ? g : Math.abs(g)) > ticks * .05 + 1e-8)) {
      inertia = 0;
      continue;
    }
    if (!best && recipe && prior && axes.length === 1 && !preserve) {
      preserve = true;
      // Tie-breaking must also preserve the ingredients that define the rub.
      inertia = 4;
      for (const axis of sensoryAxes) if (axis !== axes[0]) {
        let residual = 0;
        for (let i = 0; i < items.length; i++) {
          const value = intensity(potency(items[i], axis));
          vectors[i].push(value);
          residual += (prior[i] - weights[i]) * value;
        }
        gap.push(residual);
      }
      continue;
    }
    if (!best) break;
    transfer(from, to, amount);
  }
  // A target below 5 can also hit the ceiling. Beyond it, extra potency
  // is invisible: the linear fit may needlessly keep salt just to push an
  // already saturated umami from e.g. 1.6 to 1.2 reference loads. Check
  // whole transfers in *display* space at each target, knee and limit.
  if (axes.length > 1) {
    const signal = items.map(item => axes.map(key => potency(item, key)));
    const mask = items.map(item => axes.map(key => masking(item, key)));
    const total = (table: number[][], k: number) => weights.reduce((sum, w, i) => sum + w * table[i][k], 0);
    for (let pass = 0; pass < items.length; pass++) {
      const num = axes.map((_, k) => total(signal, k));
      const den = axes.map((_, k) => ticks + total(mask, k));
      const errors = axes.map((key, k) => Math.abs(intensity(num[k] / den[k]) - goals[key]));
      if (!errors.some(e => e > .1) || !axes.some((_, k) =>
          loads[k] < 1 && num[k] / den[k] > targetLoad(4.9))) break;
      let best = .005, from = -1, to = -1, amount = 0;
      for (let i = 0; i < items.length; i++) for (let j = 0; j < items.length; j++) {
        if (i === j) continue;
        const room = available(i, j);
        if (room < 1) continue;
        const ds = signal[j].map((v, k) => v - signal[i][k]);
        const dm = mask[j].map((v, k) => v - mask[i][k]);
        const candidates = new Set([room]);
        for (let k = 0; k < axes.length; k++) for (const level of [loads[k], 1]) {
          const n = (level * den[k] - num[k]) / (ds[k] - level * dm[k]);
          if (n > 0 && n < room) { candidates.add(Math.floor(n)); candidates.add(Math.ceil(n)); }
        }
        for (const n of candidates) {
          let gain = 0;
          for (let k = 0; k < axes.length; k++) {
            const value = intensity((num[k] + n * ds[k]) / (den[k] + n * dm[k]));
            const error = Math.abs(value - goals[axes[k]]);
            // Never spend an achieved or avoided note to exploit a plateau.
            const allowance = loads[k] === 0 || errors[k] <= .1 ? 0 : .05;
            if (error > errors[k] + allowance + 1e-9) { gain = -Infinity; break; }
            gain += (errors[k] - error) * (importance?.[k] ?? 1);
          }
          if (gain > best) { best = gain; from = i; to = j; amount = n; }
        }
      }
      if (from < 0) break;
      transfer(from, to, amount);
    }
  }
  // Among feasible multi-axis fits, keep the recipe's unrequested notes.
  // Work in actual displayed intensities (including saturation and masking),
  // never by normalizing the chart. Try bounded transfers towards the recipe,
  // not every tick of a 0.01 g scale. No new ingredients or changed targets.
  if (character && axes.length > 1 && axes.length < sensoryAxes.length && prior) {
    const free = sensoryAxes.filter(k => !axes.includes(k));
    const keys = [...axes, ...free];
    const spice = items.map(i => keys.map(k => potency(i, k)));
    const masks = items.map(i => masking(i, "amargo"));
    const level = (w: number[], k: number) => {
      let signal = 0, divisor = ticks;
      for (let i = 0; i < w.length; i++) {
        signal += w[i] * spice[i][k];
        if (keys[k] === "amargo") divisor += w[i] * masks[i];
      }
      return intensity(signal / divisor);
    };
    const baseline = keys.map((_, k) => level(prior, k));
    const starting = axes.map((_, k) => Math.abs(level(weights, k) - goals[axes[k]]));
    const cost = () => {
      let value = 0;
      for (let k = 0; k < keys.length; k++) {
        const score = level(weights, k);
        if (k < axes.length) {
          const gap = Math.abs(score - goals[keys[k]]);
          const hit = inGoal(Math.round(Number((score * 100).toPrecision(13))) / 100, goals[keys[k]]);
          if (!hit && gap > starting[k] + 1e-9) return Infinity;
          // Prefer a simultaneous hit over gaining hundredths on one axis.
          value += 20 * gap ** 2 + (hit ? 0 : 2);
          // At an explicit ceiling the last tick is visible on the radar.
          // Prefer a real 5 over a near hit when preserving the rest of
          // the recipe costs little. Never round the displayed score up.
          if (hit && goals[keys[k]] === 5 && score < 4.995) value += .35;
        } else {
          const drift = Math.abs(score - baseline[k]);
          value += drift ** 2 + 3 * Math.max(0, drift - 1) ** 2;
        }
      }
      return value;
    };
    let current = cost();
    for (let pass = 0; pass < 6; pass++) {
      let best = current, from = -1, to = -1, amount = 0;
      for (let i = 0; i < items.length; i++) for (let j = 0; j < items.length; j++) {
        if (i === j) continue;
        const room = available(i, j);
        if (room < 1) continue;
        const moves = new Set([1, Math.round(1 / step), Math.round(3 / step),
          weights[i] - prior[i], prior[j] - weights[j], room]);
        for (const n of moves) {
          if (n <= 0 || n > room) continue;
          weights[i] -= n; weights[j] += n;
          const next = cost();
          weights[i] += n; weights[j] -= n;
          if (next < best - 1e-8) { best = next; from = i; to = j; amount = n; }
        }
      }
      if (from < 0) break;
      transfer(from, to, amount);
      current = best;
    }
  }
  return { ids: base.ids, amounts: Object.fromEntries(items.map(({ id }, i) => [id, weights[i] / (1 / step)])) };
}

// A culinary shortlist avoids recommending e.g. coffee as the first source of
// smoke or clove as the main source of sweetness. Rank within it for the food.
const targets: Record<string, [string, string[]]> = {
  salado: ["la nota salada", ["sal_kosher", "sal_mar_gruesa", "sal_colima"]],
  dulce: ["el dulzor", ["azucar_morena", "cebolla_tostada", "paprika_dulce"]],
  acido: ["la acidez", ["sumac", "limon_negro"]],
  amargo: ["el amargor", ["cacao_puro", "cafe_molido"]],
  umami: ["el umami", ["levadura_nutricional", "shiitake_seco", "porcini_seco", "ajo_negro"]],
  picante: ["el picor", ["chile_arbol", "pimienta_negra", "chile_morita", "chile_guajillo", "chile_ancho", "pimienta_rosa"]],
  ahumado: ["el ahumado", ["paprika_ahumada", "chile_morita", "chipotle_seco"]],
  herbal: ["la nota herbal", ["tomillo", "perejil_seco", "eneldo_seco", "mejorana", "romero"]],
  citrico: ["el aroma cítrico", ["cascara_limon", "cascara_naranja", "cascara_mandarina", "semilla_cilantro"]],
  terroso: ["la nota terrosa", ["comino", "porcini_seco", "chile_pasilla"]],
};

// A spice that helps a joint brief may look unhelpful on its own, so it
// can disappear before the two single-ingredient cards are shortlisted.
// Fit a small set of complementary changes together, under the same caps
// and scale limits. The only lower floor is for a source the cook
// explicitly wants to reduce; even then, keep a measurable accent.
export function jointRecipeChanges(catalog: Item[], mix: LabSelection, goals: Goals,
  options: BalanceOptions, supports: string[]): Suggestion[] {
  const axes = options.priorities ?? [];
  if (options.onlySelected || !labPreset(options.recipeId) || options.freeBase ||
      axes.length < 2 || axes.length > 3 || axes.some(k => !goals[k] || !targets[k])) return [];
  const current = readings(catalog.filter(i => mix.ids.includes(i.id)), mix);
  const index = byId(catalog);
  const step = gramStep(options.step);
  const deficits = axes.filter(k => goals[k] > current[k] + .100001);
  const lower = axes.filter(k => goals[k] < current[k] - .100001);
  const eligible = (id: string) => {
    const i = index.get(id);
    return i && !mix.ids.includes(id) && usable(i) && !excludedIngredient(i, options) &&
      (i.compatibilidad?.[options.food ?? ""] ?? 3) >= 3 &&
      !(salt(i) && mix.ids.some(key => salt(index.get(key)!))) &&
      !(id === "azucar_morena" && options.heat === "directo") &&
      !(hot(i) && !axes.includes("picante"));
  };
  // One culinary lead per missing trait. If a note is too high, try
  // dilution first, then replacing a concentrated source with a milder one.
  const heatSource = deficits.includes("picante") ? options.heatSource : undefined;
  const groups = deficits.map(k => {
    const candidates = k === "picante" && heatSource ? [...targets[k][1], ...sourceAlternatives[heatSource]] : targets[k][1];
    return candidates.filter(id => eligible(id) &&
      (k !== "picante" || !heatSource || preferredHeat(index.get(id)!, heatSource)));
  });
  if (lower.length) groups.push(supports.filter(eligible));
  const results: Suggestion[] = [];
  const sources = mix.ids.filter(id => {
    const item = index.get(id)!;
    return !salt(item) && lower.some(k => potency(item, k) > targetLoad(goals[k]));
  });
  for (const out of [undefined, ...sources]) {
    const retained = mix.ids.filter(id => id !== out);
    const choices = [...groups];
    if (out) choices.push(lower.filter(k => potency(index.get(out)!, k) > targetLoad(goals[k]))
      .flatMap(k => targets[k][1]).filter(eligible));
    const sets = new Map<string, string[]>([["", []]]);
    for (const group of choices) {
      for (const previous of [...sets.values()]) for (const id of group) {
        if (previous.includes(id) || previous.length >= (out ? 2 : 3)) continue;
        const added = [...previous, id];
        sets.set([...added].sort().join(","), added);
      }
    }
    // A mild chile alone can fall short at the seafood cap. Try a supporting
    // pepper, not more chile or a hotter one that loses the guided dose.
    // The final batch must still get at least half its heat from chile.
    if (heatSource === "chile" && eligible("pimienta_negra")) {
      for (const id of groups[deficits.indexOf("picante")]) {
        const added = [id, "pimienta_negra"];
        sets.set(added.join(","), added);
      }
    }
    for (const added of sets.values()) {
      if (!added.length || retained.length + added.length > 12) continue;
      const ids = [...retained, ...added];
      const combined = ids.map(id => index.get(id)!);
      if (combined.filter(onion).length > 1) continue;
      const seed = batch(ids, { ...mix.amounts, ...Object.fromEntries(added.map(id => [id, 8])) }, step);
      const rules = bounds(goals, options, { ids, amounts: mix.amounts });
      // A preset's signature floor can itself overshoot a requested
      // reduction. Prefer keeping a measurable accent over removing it.
      const adjusted = { ...rules, min: (item: Item, grams: number) => {
        if (heatSource === "chile" && added.includes("pimienta_negra") && added.includes(item.id) && preferredHeat(item, heatSource)) {
          return sourceMinimum(item, "picante", goals, step);
        }
        return sources.includes(item.id) ? Math.min(grams, minSuggestionGrams) : rules.min(item, grams);
      } };
      if (combined.some(item => adjusted.min(item, mix.amounts[item.id] ?? seed.amounts[item.id]) > rules.max(item))) continue;
      const next = fit(combined, seed, goals, step, adjusted, axes,
        { previous: mix, recipe: true, beforeAddition: mix, enforce: true });
      if (added.some(id => next.amounts[id] < minSuggestionGrams) || concentrated(combined, next, rules) ||
          (added.includes("perejil_seco") && !axes.includes("herbal") && next.amounts.perejil_seco > 12) ||
          (added.includes("shiitake_seco") && !axes.includes("umami") && next.amounts.shiitake_seco > 15)) continue;
      const after = readings(combined, next);
      if (!axes.every(k => inGoal(after[k], goals[k])) || (heatSource && sourceShare(combined, next, heatSource) < .5)) continue;
      const also = added.slice(1).map(id => index.get(id)!.nombre + " (" + next.amounts[id] + " g)");
      const change = out ? "Sustituye " + index.get(out)!.nombre + " por " + index.get(added[0])!.nombre + "."
        : "Ajusta los gramos sin quitar ingredientes.";
      results.push({ id: added[0], next, kind: "target",
        reason: change + (also.length ? " Añade también " + also.join(" y ") + "." : "") });
    }
  }
  return results;
}

// Score complete, uncommitted batches, not the first two individually
// compatible ingredients. A starter is a practice blend, never a food dose.
export function designStarter(catalog: Item[], goals: Goals, options: BalanceOptions, food: string,
  candidateCost?: (mix: LabSelection) => number) {
  const active = options.priorities ?? [];
  if (!active.some(k => goals[k] > 0) || options.onlySelected) return;
  // Without heat there is no primary smoke source in this catalog.
  // Design a mild companion rub; do not maximize incidental toastiness.
  const smokeInCook = options.noHeat && active.includes("ahumado") && goals.ahumado > 0;
  const axes = active.filter(k => !(smokeInCook && k === "ahumado"));
  const requested = axes.filter(k => goals[k] > 0);
  const source = requested.includes("picante") && !options.noHeat ? options.heatSource : undefined;
  const citrus = requested.includes("citrico") ? options.citrusSource : undefined;
  const index = byId(catalog);
  const step = gramStep(options.step);
  const canUse = (id: string) => {
    const item = index.get(id);
    return item && usable(item) && !excludedIngredient(item, options) &&
      (item.compatibilidad?.[food] ?? 3) >= 3 &&
      !(id === "azucar_morena" && options.heat === "directo") &&
      !(salt(item) && axes.includes("salado") && goals.salado === 0) &&
      !(item.familia === "Chile" && item.perfil_sensorial.picante! >= 4);
  };
  const saltId = targets.salado[1].find(canUse);
  const peel = citrus && canUse("cascara_" + citrus) ? "cascara_" + citrus : undefined;
  const specific = starterBases(food, options.heat, !saltId || axes.includes("salado") && goals.salado === 0);
  const seeds = [...specific, ...foods.filter(f => f.value === food).map(f => f.amounts),
    ...labPresets.filter(p => p.food === food).map(p => p.amounts)];
  // A neutral alternative also gives a salt-free or heat-free brief enough
  // headroom when the normal bases have lost several vetoed ingredients.
  seeds.push({ sal_kosher: 35, paprika_dulce: 25, cebolla_granulada: 20, ajo_granulado: 20 });
  // Give low-intensity briefs an alternative to filling the jar with the
  // preset's signature peel, smoke or mushroom. Vetoes apply to every seed.
  seeds.push({ sal_kosher: 47, paprika_dulce: 22, cebolla_tostada: 18, perejil_seco: 13 });
  if (requested.includes("picante")) {
    seeds.push({ sal_kosher: 45, ajo_granulado: 18, chile_guajillo: 15, cebolla_granulada: 12, perejil_seco: 10 });
    if (source) seeds.push({ sal_kosher: 45, ajo_granulado: 14, cebolla_granulada: 13, perejil_seco: 10,
      ...(source === "chile" ? { chile_ancho: 18 } : { pimienta_negra: 18 }) });
  }
  if (!saltId || axes.includes("salado") && goals.salado < 3) {
    seeds.push({ ajo_granulado: 20, paprika_dulce: 26, cebolla_granulada: 21, perejil_seco: 15 });
    // A salt-free seafood blend can run out of room under the combined
    // allium and chile caps. Coriander gives the acidifier a mild carrier
    // without relying on a large dose of lemon peel or another hot chile.
    if (food === "pescado" || food === "mariscos") {
      seeds.push({ paprika_dulce: 20, cebolla_granulada: 24, ajo_granulado: 16, perejil_seco: 15, semilla_cilantro: 17 });
    }
  }
  if (options.noHeat || options.noSalt || options.banned?.length || (axes.includes("salado") && goals.salado === 0)) {
    seeds.push({ sal_kosher: 30, paprika_dulce: 22, cebolla_tostada: 20, cascara_limon: 14, perejil_seco: 14 });
  }
  const accents = requested.map(k => {
    const choices = targets[k][1].filter(canUse);
    if (k === "citrico" && peel) return [peel, ...choices.filter(id => id !== peel)];
    if (k !== "picante" || !source) return choices;
    return choices.concat(sourceAlternatives[source].filter(canUse)).sort((a, b) =>
      +preferredHeat(index.get(b)!, source) - +preferredHeat(index.get(a)!, source));
  });
  if (smokeInCook) {
    seeds.push({ sal_kosher: 42, paprika_dulce: 25, cebolla_tostada: 13, perejil_seco: 12, cascara_limon: 8 });
    seeds.push({ sal_kosher: 45, paprika_dulce: 22, cebolla_tostada: 18, shiitake_seco: 15 });
    seeds.push({ paprika_dulce: 35, cebolla_tostada: 18, perejil_seco: 17, sumac: 12, shiitake_seco: 18 });
  }
  const lead = accents.map(a => a[0]).filter(Boolean);
  const variants = [[], ...[...new Set(accents.flat())].map(id => [id])];
  if (lead.length > 1) variants.push(lead.slice(0, 6));
  let best: { batch: LabSelection; cost: number; reached: boolean } | undefined;
  for (const seed of seeds) for (const variant of variants) {
    const weights = new Map<string, number>();
    for (const [id, grams] of Object.entries(seed)) {
      const key = id === "sal_kosher" ? saltId : peel && id.startsWith("cascara_") ? peel : id;
      if (key && canUse(key)) weights.set(key, grams);
    }
    for (const id of variant) if (!weights.has(id)) weights.set(id, 12);
    const ids = [...weights.keys()];
    if (ids.length < 3 || ids.length > 6) continue;
    const items = ids.map(id => index.get(id)!);
    if (new Set(items.map(item => item.familia)).size < 3 || items.filter(onion).length > 1 || items.filter(salt).length > 1) continue;
    const seedBatch = batch(ids, Object.fromEntries(weights), step);
    const rules = bounds(goals, { ...options, food }, seedBatch);
    // Leave a recognizable role for each support, not a list of 0.01 g
    // traces. Salt can be reduced or removed by an explicit preference.
    const limits = {
      ...rules,
      limits: [...rules.limits, { test: (item: Item) => item.familia === "Hierba", grams: 40 }],
      min: (item: Item) => salt(item) ? (axes.includes("salado") ? 1 : 20) : Math.min(minSuggestionGrams, rules.max(item)),
      max: (item: Item) => salt(item) ? Math.min(rules.max(item), axes.includes("salado") ? 60 : 50)
        : smokeInCook && onion(item) ? 20
        : smokeInCook && item.familia === "Citrico" && !requested.includes("citrico") && !requested.includes("acido") ? 15
        : item.familia === "Hierba" ? Math.min(20, rules.max(item)) : rules.max(item),
    };
    if (items.reduce((s, item) => s + limits.max(item), 0) < 100) continue;
    const mix = fit(items, seedBatch, goals, step, limits, axes, { previous: seedBatch, recipe: true });
    if (concentrated(items, mix, limits) || items.some(item => mix.amounts[item.id] < limits.min(item))) continue;
    const after = readings(items, mix);
    const reached = axes.every(k => inGoal(after[k], goals[k]));
    if (best?.reached && !reached) continue;
    const review = culinaryReview(items, mix, goals, axes, food, options.heat);
    if (review.weak) continue;
    const error = axes.reduce((sum, k) => sum + (after[k] - goals[k]) ** 2, 0);
    // Prefer the food's starting proportions when two solutions taste
    // similar on paper; favor compatible ingredients over extra complexity.
    const drift = items.reduce((sum, item) => sum + ((mix.amounts[item.id] - seedBatch.amounts[item.id]) / 100) ** 2, 0);
    const affinity = items.reduce((sum, item) => sum + (5 - (item.compatibilidad?.[food] ?? 3)) * mix.amounts[item.id] / 100, 0);
    // Only prefer the food's support when it meets the brief. Do not buy
    // variety with a lost dose, a dominant side note or a relaxed veto.
    const matched = reached && specific.includes(seed) && !review.dominant &&
      (!saltId || food === "vegetales" || hasFirstUseDose(mix, items, food));
    // Salt-free batches are all aromatics. Among on-target alternatives
    // discourage dominant side notes, especially unsolicited heat. Bound
    // this tie-breaker so it cannot outweigh an explicit source preference.
    const background = !saltId && reached ? sensoryAxes.reduce((sum, k) =>
      axes.includes(k) ? sum : sum + Math.max(0, after[k] - (k === "picante" ? 2 : 2.75)) ** 2, 0) : 0;
    const cost = error + .12 * drift + .025 * affinity + .004 * ids.length + (reached ? .08 : .012) * review.penalty
      + Math.min(.09, .14 * background)
      - (matched ? .06 : 0) - .2 * sourceShare(items, mix, source) - .25 * citrusShare(items, mix, citrus)
      + (candidateCost?.(mix) ?? 0);
    if (!Number.isFinite(cost)) continue;
    if (!best || (reached && !best.reached) || cost < best.cost) best = { batch: mix, cost, reached };
  }
  return best?.batch;
}

export function designMix(catalog: Item[], base: LabSelection, goals: Goals,
  options: BalanceOptions = {}, food = options.food ?? labPreset(options.recipeId)?.food): Design {
  if (food !== options.food) options = { ...options, food };
  const index = byId(catalog);
  const step = gramStep(options.step);
  const ids = base.ids.filter(id => index.has(id) && !excludedIngredient(index.get(id)!, options));
  const accepted = batch(ids, base.amounts, step);
  const items = accepted.ids.map(id => index.get(id)!);
  const original = readings(items, accepted);
  const wanted = { ...original };
  for (const key of sensoryAxes) {
    if (Number.isFinite(goals[key])) wanted[key] = Math.min(5, Math.max(0, goals[key]));
  }
  if (!items.every(usable)) {
    return { mix: accepted, suggestions: [], note: "Faltan datos del perfil. Se mantienen los pesos originales." };
  }
  const axes = options.priorities ?? sensoryAxes.filter(k =>
    Number.isFinite(goals[k]) && Math.abs(goals[k] - original[k]) > .050001);
  const rules = bounds(wanted, options, accepted);
  // A recipe is a starting point, not a blank canvas. Penalize displacement
  // from the original proportions instead of spending nearly all the salt
  // chasing an unreachable aroma. Never choose new ingredients or change a
  // target. The limits above apply even if one goal is set to zero.
  const preset = labPreset(options.recipeId);
  const reference = preset && axes.length ? batch(ids, Object.fromEntries(ids.map(id =>
    [id, preset.amounts[id] ?? accepted.amounts[id]])), step) : undefined;
  // Keep the same light tie-breaker across gestures: changing its strength
  // when a second slider activates can make both flavors move backwards.
  const fittingAxes = axes.filter(k => !(options.noHeat && k === "ahumado" && wanted.ahumado > 0));
  const bitter = fittingAxes.length === 1 && fittingAxes[0] === "amargo" &&
    goalRange(items, accepted, "amargo", wanted, options);
  const fitGoals = bitter && wanted.amargo < bitter.min ? { ...wanted, amargo: bitter.min } : wanted;
  const mix = options.keepWeights ? accepted : fit(items, accepted, fitGoals, step, rules, fittingAxes,
    { previous: reference, recipe: !!reference, enforce: !!options.priorities, character: !options.freeBase });
  const actual = readings(items, mix);
  const suggestions: Suggestion[] = [];
  let skippedMinor = false;
  let conflicts = false;
  const notes: string[] = [];
  let fallback = "";
  if (axes.includes("ahumado") && wanted.ahumado > 0 && options.noHeat) {
    notes.push("«Sin picante» excluye la paprika ahumada y los chiles. La gráfica solo mide la mezcla seca. " +
      "Puedes ahumar durante la cocción" + (options.heat === "directo"
        ? " en una zona indirecta con tapa, si tu equipo lo permite." : " si tu equipo admite madera para ahumar."));
  } else if (wanted.ahumado > 0 && wanted.terroso === 0 && axes.includes("terroso")) {
    notes.push("Todos los ingredientes ahumados del catálogo aportan algo terroso. " +
      "Para evitar ese matiz, puedes ahumar durante la cocción.");
  }
  if (options.heat === "directo" && ((wanted.dulce > original.dulce + .05 && axes.includes("dulce")) || ids.includes("azucar_morena"))) {
    notes.push(ids.includes("azucar_morena")
      ? "Fuego directo: vigila el dorado del azúcar. Para una cocción larga, pasa a calor indirecto."
      : "Fuego directo: priorizamos dulzor sin azúcar morena para evitar que se queme.");
  }
  const needsBase = concentrated(items, accepted, rules) || concentrated(items, mix, rules);
  const needsAroma = items.length >= 2 && culinaryReview(items, mix, wanted, axes, food ?? "", options.heat).weak;
  const reached = !!options.priorities?.length && !needsBase && !needsAroma && items.length >= 2 &&
    axes.every(k => inGoal(actual[k], wanted[k]));
  // A free slider is not an instruction to minimize a flavor. Only protect
  // explicit reductions, comparing the entire proposed batch with the tray.
  // Legacy calls supply a rounded baseline rather than a list of active
  // sliders. Infer their reductions before fitting changes the comparison.
  const reductions = axes.filter(key => options.priorities
    ? wanted[key] < actual[key] || wanted[key] === 0
    : wanted[key] < original[key] - .05);
  if ((wanted.salado && options.noSalt) || (wanted.picante && options.noHeat)) {
    notes.push("Una restricción impide alcanzar parte del perfil que elegiste.");
  }
  if (axes.includes("salado") && wanted.salado === 0 && actual.salado > 0 && !options.noSalt) {
    notes.push("Para retirar todas las fuentes de sabor salado, activa «Sin sal» en Restricciones.");
  }

  function offer(id: string, reason: string, kind: Suggestion["kind"], key?: string) {
    const item = index.get(id);
    if (id === "azucar_morena" && options.heat === "directo") return false;
    if (!item || suggestions.some(s => s.id === id) || (food && (item.compatibilidad?.[food] ?? 3) < 3)) return false;
    if (salt(item) && (items.some(salt) || suggestions.some(s => salt(index.get(s.id)!)))) return false;
    // Start with something that can form a viable pair. A hot accent at 8 g
    // needs two bases, and a 25 g accent would force a first batch of 75 g salt.
    if (!items.length && cap(item) < (wanted.salado > 0 && !options.noSalt ? 20 : 30)) return false;
    const added = addToMix(catalog, mix, id, options);
    if (!added) return false;
    const combined = [...items, item];
    if (items.length === 1 && rules.max(items[0]) + rules.max(item) < 100) return false;
    // Do not turn a smoke request into a full-strength chile blend. This
    // restraint only applies to an unsolicited source of heat, never a veto.
    const accent = hot(item) && key !== "picante" && !(wanted.picante >= 2 && axes.includes("picante"));
    const nextRules = items.length <= 3 ? bounds(wanted, options, { ids: added.ids, amounts: mix.amounts }) : rules;
    const proposed = accent ? { ...nextRules, max: (candidate: Item) =>
      candidate.id === id ? Math.min(10, nextRules.max(candidate)) : nextRules.max(candidate) } : nextRules;
    // When several targets compete, the optimizer otherwise squeezes an
    // optional mild counterpoint down to a trace. Give it a real role,
    // subject to the same caps, vetoes and protected reductions as before.
    const contrast = id === "cascara_limon" ? "citrico" : "dulce";
    const counterpoint = kind === "balance" && !needsBase && !needsAroma && items.length >= 2 && intense &&
      (options.priorities ? axes.length > 1 && !axes.includes(contrast) : wanted[contrast] >= actual[contrast] - .05);
    const proposalRules = { ...proposed, min: (candidate: Item, grams: number) => {
      if (candidate.id === id) {
        // Let the solver reject a token addition rather than inflating it to 3 g.
        return Math.min(counterpoint ? 5 : 1, grams, proposed.max(candidate));
      }
      const floor = proposed.min(candidate, grams);
      // A second herb, chile, etc. should extend an existing lead, not
      // quietly replace it while improving the same numeric attribute.
      if (!preset || !key || candidate.familia !== item.familia || !preset.amounts[candidate.id] ||
          !axes.some(k => wanted[k] > actual[k] && candidate.perfil_sensorial[k]! >= 4 && item.perfil_sensorial[k]! >= 3)) return floor;
      return Math.max(floor, Math.min(proposed.max(candidate), Math.ceil(.6 * grams), grams));
    } };
    const solve = (emphasis?: FitOptions["emphasis"]) => fit(combined, added, wanted, step, proposalRules, fittingAxes,
      { previous: reference ?? mix, recipe: !!reference, beforeAddition: mix, emphasis, character: !!reference && !options.freeBase });
    let next = solve();
    if (options.priorities && fittingAxes.length > 1 && key && !needsBase && items.length >= 2) {
      // A least-squares optimum can spend an already achieved note to improve
      // a distant one. Retry with that note weighted, then compare the whole
      // batches. No ingredient or food limit is relaxed on the second pass.
      const loss = (p: Goals, k: string) => Math.abs(p[k] - wanted[k]) - Math.abs(actual[k] - wanted[k]);
      const profile = readings(combined, next);
      const atRisk = fittingAxes.filter(k => k !== key && loss(profile, k) > 1e-8);
      if (atRisk.length) {
        const cost = (p: Goals) => fittingAxes.reduce((sum, k) => sum + loss(p, k) + 3 * Math.max(0, loss(p, k)), 0);
        for (const weight of [5, 17]) {
          const alternative = solve({ axes: atRisk, weight });
          const alt = readings(combined, alternative);
          if (alternative.amounts[id] >= minSuggestionGrams && loss(alt, key) <= -minGoalGain + 1e-8 &&
              !concentrated(combined, alternative, proposed) && cost(alt) < cost(readings(combined, next))) next = alternative;
        }
        // If a full addition would sacrifice another goal by a whole step,
        // preview a smaller, weighable change along the same path instead.
        const trade = readings(combined, next);
        if (atRisk.some(k => loss(trade, k) >= minGoalGain - 1e-8)) {
          for (const fraction of [.75, .5, .25]) {
            const parts = next.ids.map(i => [i, Math.round(100 * ((mix.amounts[i] ?? 0) * (1 - fraction) +
              next.amounts[i] * fraction)) / 100]);
            const smaller = toBatch({ ids: next.ids, amounts: Object.fromEntries(parts) }, step);
            if (!smaller || smaller.amounts[id] < minSuggestionGrams || concentrated(combined, smaller, proposed) ||
                items.some(i => smaller.amounts[i.id] < proposalRules.min(i, mix.amounts[i.id]))) continue;
            const after = readings(combined, smaller);
            if (loss(after, key) > -minGoalGain + 1e-8 || fittingAxes.some(k => loss(after, k) >= minGoalGain - 1e-8) ||
                reductions.some(k => loss(after, k) > 1e-8)) continue;
            next = smaller;
            break;
          }
        }
      }
    }
    // The accepted formula may be impossible to balance with a single new
    // ingredient. Never suggest another out-of-bounds batch as the solution.
    if (concentrated(combined, next, proposed)) return false;
    if (items.length && culinaryReview(combined, next, wanted, axes, food ?? "", options.heat).weak) return false;
    if (items.length >= 2) {
      const projected = readings(combined, next);
      const progress = (k: string) => Math.abs(actual[k] - wanted[k]) - Math.abs(projected[k] - wanted[k]);
      if (key && progress(key) <= 0) return false;
      if (options.priorities && axes.length > 1 && !needsBase && axes.some(k =>
        Math.abs(actual[k] - wanted[k]) <= .100001 && Math.abs(projected[k] - wanted[k]) > .100001)) {
        if (key && progress(key) >= minGoalGain) conflicts = true;
        return false;
      }
      if ((!needsBase || options.priorities) && reductions.some(k => progress(k) < -1e-8)) return false;
      if (key && options.priorities && axes.reduce((sum, k) => sum + progress(k), 0) <= 1e-8) return false;
      if (kind === "balance" && !needsBase && !needsAroma) {
        // A sweet addition is not a way to cut sweetness, even when a
        // simultaneous reduction of the sugar masks it in the final score.
        if (reductions.some(k => potency(item, k) > targetLoad(actual[k]))) return false;
        if (counterpoint && projected[contrast] - actual[contrast] + 1e-8 < minGoalGain) return false;
      }
      const goal = key ?? (options.priorities?.length === 1 ? axes[0] : undefined);
      if (next.amounts[id] < minSuggestionGrams ||
          (!needsBase && !needsAroma && goal && progress(goal) + 1e-8 < minGoalGain)) {
        skippedMinor = true;
        return false;
      }
    }
    suggestions.push({ id, next, reason, kind });
    return true;
  }

  const intense = wanted.salado >= 3 || wanted.picante >= 3 || actual.salado >= 3 || actual.picante >= 3;
  if (!options.onlySelected && items.length < 12) {
    if (needsAroma) {
      // Excluding every source of heat from a BBQ rub can leave just salt
      // and sugar. Offer a real aromatic even when the target is unchanged.
      const mild = food === "pescado" || food === "mariscos"
        ? ["perejil_seco", "paprika_dulce", "cebolla_tostada"]
        : ["paprika_dulce", "cebolla_tostada", "perejil_seco"];
      mild.some(id => offer(id, "Da aroma a la base sin retirar ingredientes.", "balance"));
    } else if (needsBase) {
      ["cebolla_granulada", "paprika_dulce", "ajo_granulado", "cebolla_tostada", "perejil_seco", "azucar_morena"]
        .some(id => offer(id, "Una base suave para diluir la mezcla sin quitar ingredientes.", "balance"));
    }
    const needs = fittingAxes.filter(k => wanted[k] > actual[k] + .05 && wanted[k] > original[k])
      .sort((a, b) => (wanted[b] - actual[b]) - (wanted[a] - actual[a]));
    // Preview every compatible candidate on complete batches. A first
    // ingredient on an empty tray still needs to form a viable pair.
    const compareBatches = items.length >= 2 && !!options.priorities?.length && !needsBase;
    const preferred = !options.noHeat && needs.includes("picante") ? options.heatSource : undefined;
    const peel = needs.includes("citrico") && options.citrusSource ? "cascara_" + options.citrusSource : undefined;
    const pools = needs.map(key => {
      const [label, candidates] = targets[key];
      const rank = (id: string) => {
        const item = index.get(id);
        if (!item) return -Infinity;
        const fit = food ? item.compatibilidad?.[food] ?? 3 : 3;
        const overlap = axes.reduce((n, k) => n + (wanted[k] === 0 ? item.perfil_sensorial[k] ?? 0 : 0), 0);
        const smoke = key === "ahumado" && axes.includes("terroso") && wanted.terroso === 0 ? (item.perfil_sensorial.terroso ?? 0) : 0;
        const direct = options.heat === "directo" && key === "dulce" && id === "paprika_dulce" ? 1 : 0;
        const pantry = key === "picante" && black(item) ? 1
          : key === "ahumado" && hot(item) && !wanted.picante ? -1.5 : 0;
        const bonus = (key === "picante" && preferredHeat(item, preferred)) || (key === "citrico" && id === peel) ? 5 : 0;
        return fit * .25 + (item.perfil_sensorial[key] ?? 0) - overlap * .25 - smoke + direct + pantry + bonus;
      };
      const choices = [...candidates];
      if (key === "picante" && preferred) choices.push(...sourceAlternatives[preferred]);
      // Toasted onion can support smoke that's already present, but isn't
      // a substitute for a source of smoke in an otherwise unsmoked rub.
      if (compareBatches && key === "ahumado" && items.some(i => (i.perfil_sensorial.ahumado ?? 0) >= 4)) {
        choices.push("cebolla_tostada");
      }
      return { key, label, choices: choices.sort((a, b) => rank(b) - rank(a)) };
    });
    for (let round = 0; round < (compareBatches ? 1 : 2) && suggestions.length < 2; round++) {
      for (const { key, label, choices } of pools) {
        if (!compareBatches && suggestions.length === 2) break;
        const suggest = (id: string) => offer(id, "Para reforzar " + label + ".", "target", key);
        if (compareBatches) choices.forEach(suggest);
        else choices.some(suggest);
      }
    }
    const accents = intense ? ["paprika_dulce", "cebolla_granulada", "azucar_morena", "cascara_limon"]
      : ["cebolla_granulada", "paprika_dulce", "ajo_granulado", "perejil_seco"];
    // When the only request is less of a note, identify its source instead
    // of filling the jar with an unrelated herb, sugar or sweet paprika.
    const reduceOnly = compareBatches && !needs.length && reductions.length > 0;
    if (reduceOnly && !suggestions.length) {
      const axis = reductions.find(k => !inGoal(actual[k], wanted[k]));
      if (axis) {
        const share = (item: Item) => potency(item, axis) * mix.amounts[item.id];
        const source = [...items].sort((a, b) => share(b) - share(a))[0];
        fallback = axis === "picante" && wanted[axis] === 0
          ? "Para eliminar el picor, activa «Sin picante» en Restricciones. Se retirarán los ingredientes que lo aportan."
          : "El ingrediente que más influye en " + targets[axis][0] + " es " + source.nombre +
            ". Los gramos se reparten automáticamente al mover las barras.";
      }
    }
    if (!needsBase && !reduceOnly && (intense || items.length < 2 || !suggestions.length)) {
      const balance = (id: string) => offer(id, !intense ? "Una base suave para dar cuerpo a la mezcla."
        : id === "cascara_limon" ? "Contraste cítrico opcional para la sal o el picor."
        : "Contraste dulce opcional para la sal o el picor.", "balance");
      if (compareBatches && axes.length === 1) [...accents, "cebolla_tostada"].forEach(balance);
      else if (!compareBatches || (axes.includes("salado") && axes.includes("picante") &&
          wanted.salado >= 3 && wanted.picante >= 3)) accents.some(balance);
    }
    if (compareBatches && suggestions.length > 1) {
      // Compare whole batches against every active goal. A candidate that
      // loses on one goal and ties or loses on the others cannot rank first.
      const baseline = reference ? readings(items, reference) : actual;
      const preserveDose = food && hasFirstUseDose(mix, items, food);
      const ranked = suggestions.map(s => {
        const item = index.get(s.id)!;
        const after = readings([...items, item], s.next);
        const errors = axes.map(k => Math.round(100 * Math.abs(after[k] - wanted[k])));
        const error = errors.reduce((a, b) => a + b, 0);
        const drift = sensoryAxes.reduce((sum, k) =>
          axes.includes(k) ? sum : sum + (after[k] - baseline[k]) ** 2, 0);
        const affinity = food ? item.compatibilidad?.[food] ?? 3 : 3;
        const direct = options.heat === "directo" && item.familia === "Tostado" ? 1 : 0;
        const travel = mix.ids.reduce((n, id) => n + Math.max(0, mix.amounts[id] - s.next.amounts[id]), 0);
        const contrast = s.kind === "balance" && axes.length > 1;
        const losesGuide = preserveDose && !hasFirstUseDose(s.next, [...items, item], food!);
        return { s, error, errors, contrast, losesGuide: Number(!!losesGuide),
          preference: preferredHeat(item, preferred) || item.id === peel,
          fit: drift + travel / 100 + (5 - affinity) * .5 + direct +
            culinaryReview([...items, item], s.next, wanted, axes, food ?? "", options.heat).penalty };
      });
      // Keep culinary fit as a tiebreaker for near-equal tradeoffs, never
      // as an excuse to put a strictly worse projection before a better one.
      const ordered: Suggestion[] = [];
      while (ranked.length && ordered.length < 2) {
        // If the leading option loses the numerical dose, reserve the other
        // slot for a viable guided alternative, not a near-identical chile.
        const guided = ordered.length && preserveDose && !hasFirstUseDose(ordered[0].next, catalog, food!)
          ? ranked.filter(r => !r.losesGuide && r.s.kind === "target") : [];
        const pool = guided.length ? guided : ranked;
        const front = pool.filter(a => !pool.some(b =>
          b.error < a.error && b.errors.every((v, i) => v <= a.errors[i])));
        const best = Math.min(...front.map(r => r.error));
        // A source chosen by the cook can break a near-tie (half a tick),
        // never bypass the guardrails or put a distant goal first.
        const matching = pool.filter(r => r.preference && r.error <= best + 5);
        const [chosen] = (matching.length ? matching : front.filter(r => r.error <= best + 5))
          .sort((a, b) => a.losesGuide - b.losesGuide || a.fit - b.fit || a.error - b.error || a.s.id.localeCompare(b.s.id));
        ordered.push(chosen.s);
        ranked.splice(ranked.indexOf(chosen), 1);
      }
      const extra = ranked.find(r => r.contrast);
      if (extra) ordered.push(extra.s);
      suggestions.splice(0, suggestions.length, ...ordered);
      // A tie on the chosen axis is not a tie in the kitchen. Compare the
      // other notes of the two *whole* batches, not the spices in isolation.
      const profiles = suggestions.map(({ next }) =>
        sensoryProfile(next.ids.map(id => index.get(id)!), next.amounts));
      const chosen = sensoryAxes.indexOf(axes[0]);
      if (axes.length === 1 && profiles[0][chosen].score === profiles[1][chosen].score) {
        const contrast = profiles[0].map(({ label, score }, i) =>
          ({ i, label, delta: (score ?? 0) - (profiles[1][i].score ?? 0) }))
          .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))[0];
        if (Math.abs(contrast.delta) >= .05) {
          suggestions.forEach((s, i) => {
            s.standaloneReason = s.reason;
            s.reason = "Mismo resultado en " + profiles[i][chosen].label +
              ". " + contrast.label + ": " + profiles[i][contrast.i].score +
              " frente a " + profiles[1 - i][contrast.i].score + " de la otra opción.";
          });
        }
      }
    }
    if (items.length < 2 && !suggestions.length) {
      ["paprika_dulce", "cebolla_granulada", "azucar_morena", "ajo_granulado", "sal_kosher"]
        .some(id => offer(id, "Para completar tu selección inicial.", "balance"));
    }
    if (conflicts && !suggestions.length && !reached) {
      fallback = "Las alternativas que acercan una meta alejan otra que ya lograste. Puedes dejar libre una barra o conservar la mezcla.";
    } else if (compareBatches && axes.length > 1 && !suggestions.length && !notes.length && needs.length &&
        !skippedMinor) {
      fallback = "No encontramos otro ingrediente que acerque la mezcla al conjunto de metas. Prueba dejar libre una de las barras.";
    }
  }
  if (preset && axes.includes("ahumado") && wanted.ahumado > actual.ahumado + .1 &&
      !options.noHeat && !(axes.includes("terroso") && wanted.terroso === 0)) {
    const suggested = suggestions[0]?.next;
    const predicted = suggested && readings(suggested.ids.map(id => index.get(id)!), suggested).ahumado;
    if (wanted.ahumado > (predicted ?? actual.ahumado) + .1) {
      notes.push("Para más ahumado sin subir el picor, puedes aportar humo durante la cocción.");
    }
  }
  if (needsBase) {
    notes.push(suggestions.some(s => s.kind === "balance")
      ? "La mezcla queda concentrada. Los 100 g no caben dentro de los límites recomendados con estas proporciones. Prueba añadir una base suave para diluirla."
      : "La mezcla queda concentrada. Revisa las restricciones o retira un ingrediente intenso para dejar espacio a una base suave.");
  } else if (items.length === 1 && !options.onlySelected && !suggestions.length) {
    notes.push("No basta con un ingrediente más para proponer un lote equilibrado. Elige dos bases suaves o revisa tus restricciones.");
  }
  return { mix, suggestions, reached, minorOnly: !reached && skippedMinor && !suggestions.length && !needsBase,
    guidance: notes.join(" "), note: [...notes, fallback].join(" ").trim() || undefined };
}

// Keep dilution and replacement previews under the same family, recipe and
// scale limits as the sliders. Evaluate the final ingredient set, not a
// transient 13th ingredient or the reduced list before the swap.
export function fitExchange(items: Item[], mix: LabSelection, incoming: Item, outgoing: Item | undefined,
  goals: Goals, options: BalanceOptions, sourceRequest?: "picante" | "citrico") {
  const step = gramStep(options.step);
  const axes = options.priorities ?? [];
  if (options.onlySelected || !axes.length || mix.ids.includes(incoming.id) ||
      (!outgoing && mix.ids.length >= 12) || (outgoing && !mix.ids.includes(outgoing.id))) return;
  const combined = [...items.filter(i => i.id !== outgoing?.id), incoming];
  if (combined.some(i => !usable(i) || excludedIngredient(i, options))) return;
  const seed = outgoing ? batch(combined.map(i => i.id),
    { ...mix.amounts, [incoming.id]: mix.amounts[outgoing.id] }, step)
    : addToMix(combined, mix, incoming.id, options);
  if (!seed) return;
  const rules = bounds(goals, options, { ids: seed.ids, amounts: mix.amounts });
  // A requested source should be the lead, not a token addition. Search
  // above a meaningful minimum, then recheck the actual share and all goals.
  const minimum = sourceRequest ? sourceMinimum(incoming, sourceRequest, goals, step) : 1;
  if (minimum > rules.max(incoming)) return;
  const limits = { ...rules, min: (item: Item, grams: number) => {
    if (item === incoming) return minimum;
    // When explicitly switching heat sources the original lead may now
    // play a supporting role. Keep it measurable, without raising any cap.
    if (sourceRequest === "picante" && item.familia !== incoming.familia && (item.perfil_sensorial.picante ?? 0) >= 2 &&
        (item.familia === "Pimienta" || item.familia === "Chile")) {
      return Math.min(minSuggestionGrams, rules.min(item, grams));
    }
    return rules.min(item, grams);
  } };
  const next = fit(combined, seed, goals, step, limits, axes,
    { previous: mix, recipe: true, beforeAddition: mix, enforce: true });
  if (next.amounts[incoming.id] < minSuggestionGrams || concentrated(combined, next, rules) ||
      combined.some(i => next.amounts[i.id] < limits.min(i, mix.amounts[i.id]))) return;
  return next;
}
