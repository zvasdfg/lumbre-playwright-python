import { excludedIngredient, type BalanceOptions } from "./lab-adjust.ts";
import { labGramTotal, sensoryAxes, type LabIngredient, type LabSelection } from "./lab-formula.ts";
import { labSteps, toBatch } from "./lab-scale.ts";
import { sensoryProfile } from "./lab-sensory.ts";
import { labPreset } from "./lab-presets.ts";

type Item = LabIngredient & { nombre: string; compatibilidad?: Record<string, number | null> };
export type Goals = Record<string, number>;
export type Suggestion = { id: string; next: LabSelection; reason: string; kind: "target" | "balance" };
type Design = { mix: LabSelection; suggestions: Suggestion[]; note?: string };

const empty = (): LabSelection => ({ ids: [], amounts: {} });
const one = (id: string): LabSelection => ({ ids: [id], amounts: { [id]: 100 } });
const byId = (catalog: Item[]) => new Map(catalog.map(item => [item.id, item]));
const usable = (item: Item) => sensoryAxes.every(key => {
  const value = item.perfil_sensorial[key];
  return typeof value === "number" && value >= 0 && value <= 5;
});
const hot = (item: Item) => item.perfil_sensorial.picante! >= 3;
const salt = (item: Item) => item.familia === "Sal";
// An explicit high heat preference can give black pepper more space. This
// never raises the allowance for árbol, other chiles or pungent spices.
// The upper 50 g corresponds to the catalog's 5 g/kg at 10 g of blend/kg.
const black = (item: Item) => item.id === "pimienta_negra";
function bounds(goals: Goals, options: BalanceOptions) {
  const pepper = options.priorities?.includes("picante") && !options.noHeat
    ? Math.max(25, Math.min(50, Math.round(10 * (goals.picante || 0)))) : 25;
  return {
    max: (item: Item) => black(item) ? pepper : cap(item),
    limits: [{ test: salt, grams: 80 }, { test: hot, grams: pepper },
      { test: (item: Item) => hot(item) && !black(item), grams: 25 }],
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

// The groups form a nested/disjoint family (salt, hot, hot except black pepper).
// Fill the best available scores first, keeping the same minima and scale ticks
// as the mixer. This is the reachable interval for ONE axis, not a promise
// that several maxima can be reached at once.
export function goalRange(catalog: Item[], mix: LabSelection, key: string, goals: Goals, options: BalanceOptions) {
  if (mix.ids.length < 2 || !sensoryAxes.includes(key)) return;
  const items = catalog.filter(item => mix.ids.includes(item.id));
  if (items.length !== mix.ids.length || !items.every(usable)) return;
  const step = gramStep(options.step);
  const { max, limits } = bounds(goals, options);
  function extreme(order: number) {
    const sorted = [...items].sort((a, b) => order * (a.perfil_sensorial[key]! - b.perfil_sensorial[key]!));
    const rows = sorted.map(item => ({ item, ticks: Math.round(Math.min(1, mix.amounts[item.id]) / step) }));
    let left = 100 / step - rows.reduce((n, r) => n + r.ticks, 0);
    for (const row of rows) {
      let room = Math.min(left, max(row.item) / step - row.ticks);
      for (const group of limits) if (group.test(row.item)) {
        const used = rows.reduce((sum, r) => sum + (group.test(r.item) ? r.ticks : 0), 0);
        room = Math.min(room, group.grams / step - used);
      }
      if (room < 0) return;
      row.ticks += room;
      left -= room;
    }
    if (left) return;
    return Math.round(rows.reduce((n, r) => n + r.ticks * r.item.perfil_sensorial[key]!, 0) * step + 1e-8) / 100;
  }
  const min = extreme(1), high = extreme(-1);
  if (min !== undefined && high !== undefined) return { min, max: high };
}

function batch(ids: string[], amounts: LabSelection["amounts"], step: number): LabSelection {
  if (!ids.length) return empty();
  return ids.length === 1 ? one(ids[0]) : toBatch({ ids, amounts }, step) ?? empty();
}

export function removeFromMix(base: LabSelection, id: string, step = 1): LabSelection | null {
  if (!base.ids.includes(id)) return null;
  return batch(base.ids.filter(key => key !== id), base.amounts, gramStep(step));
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
function fit(items: Item[], base: LabSelection, goals: Goals, step: number, rules: Bounds, axes: string[], previous?: LabSelection, enforce = false, inertia = 4): LabSelection {
  if (items.length < 2 || !items.every(usable)) return base;
  const ticks = 100 / step;
  const weights = items.map(item => Math.round(base.amounts[item.id] / step));
  const { limits } = rules;
  const vectors = items.map(item => axes.map(key => item.perfil_sensorial[key]!));
  const gap = axes.map((key, k) => goals[key] * ticks -
    weights.reduce((sum, w, i) => sum + w * vectors[i][k], 0));
  // A stored or manually composed mix already matching the displayed values
  // must survive reopening, despite the sliders' one-decimal resolution.
  if (!previous && (!enforce || !concentrated(items, base, rules)) && gap.every(d => Math.abs(d) <= ticks * .05 + 1e-8)) return base;
  // The prior tiebreaks similar proposals and keeps recipe variations close
  // to the reference, without setting hidden goals on the ten taste axes.
  const prior = previous && previous.ids.length >= 2
    ? items.map(item => Math.round((previous.amounts[item.id] ?? 0) / step)) : null;
  const groups = limits.map(({ test, grams }) => ({
    member: items.map(test), limit: grams / step,
    total: weights.reduce((sum, w, j) => sum + (test(items[j]) ? w : 0), 0),
  }));
  const min = weights.map(w => Math.min(w, 1 / step));
  const max = items.map(item => rules.max(item) / step);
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
  for (let i = 0; i < items.length; i++) for (let j = 0; j < items.length; j++) {
    if (i === j) continue;
    let excess = weights[i] - max[i];
    for (const group of groups) {
      if (group.member[i] && !group.member[j]) excess = Math.max(excess, group.total - group.limit);
    }
    const n = Math.min(excess, available(i, j));
    if (n > 0) transfer(i, j, n);
  }
  for (let pass = 0; pass < 32; pass++) {
    let best = 0, from = -1, to = -1, amount = 0;
    for (let i = 0; i < items.length; i++) for (let j = 0; j < items.length; j++) {
      if (i === j) continue;
      const room = available(i, j);
      if (room <= 0) continue;
      let dot = 0, norm = 0;
      for (let k = 0; k < gap.length; k++) {
        const d = vectors[j][k] - vectors[i][k];
        dot += gap[k] * d;
        norm += d * d;
      }
      if (prior) {
        dot += inertia * ((weights[i] - prior[i]) - (weights[j] - prior[j]));
        norm += 2 * inertia;
      }
      if (dot <= 0) continue;
      const n = Math.min(room, Math.round(dot / norm));
      const gain = n * (2 * dot - n * norm);
      if (gain > best + 1e-7) {
        best = gain; from = i; to = j; amount = n;
      }
    }
    if (best === 0) break;
    transfer(from, to, amount);
  }
  return { ids: base.ids, amounts: Object.fromEntries(items.map(({ id }, i) => [id, weights[i] / (1 / step)])) };
}

// A culinary shortlist avoids recommending e.g. coffee as the first source of
// smoke or clove as the main source of sweetness. Rank within it for the food.
const targets: Record<string, [string, string[]]> = {
  salado: ["la nota salada", ["sal_kosher", "sal_mar_gruesa", "sal_colima"]],
  dulce: ["el dulzor", ["azucar_morena", "cebolla_tostada", "paprika_dulce"]],
  acido: ["la acidez", ["sumac", "limon_negro", "cascara_limon"]],
  amargo: ["el amargor", ["cacao_puro", "cafe_molido"]],
  umami: ["el umami", ["levadura_nutricional", "shiitake_seco", "porcini_seco", "ajo_negro"]],
  picante: ["el picor", ["chile_arbol", "pimienta_negra", "chile_morita", "chile_guajillo", "chile_ancho", "pimienta_rosa"]],
  ahumado: ["el ahumado", ["paprika_ahumada", "chile_morita", "chipotle_seco"]],
  herbal: ["la nota herbal", ["tomillo", "perejil_seco", "eneldo_seco", "mejorana", "romero"]],
  citrico: ["el aroma cítrico", ["cascara_limon", "cascara_naranja", "cascara_mandarina"]],
  terroso: ["la nota terrosa", ["comino", "porcini_seco", "chile_pasilla"]],
};

export function designMix(catalog: Item[], base: LabSelection, goals: Goals,
  options: BalanceOptions = {}, food?: string): Design {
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
  const axes = options.priorities ?? sensoryAxes;
  const rules = bounds(wanted, options);
  // A recipe is a starting point, not a blank canvas. Penalize displacement
  // from the original proportions instead of spending nearly all the salt
  // chasing an unreachable aroma. Never choose new ingredients or change a
  // target. Explicit salt tuning and avoidance still have full travel.
  const preset = labPreset(options.recipeId);
  const tune = preset && axes.length && !axes.includes("salado") && axes.every(key => wanted[key] > 0);
  const reference = tune ? batch(ids, Object.fromEntries(ids.map(id =>
    [id, preset.amounts[id] ?? accepted.amounts[id]])), step) : undefined;
  // Fixed across gestures: increasing the penalty when another axis
  // becomes active can make BOTH flavors retreat. Normalize by the
  // squared 0–5 scale and give preservation of the recipe double weight.
  const inertia = reference ? 2 * 5 ** 2 : 4;
  const mix = options.keepWeights ? accepted : fit(items, accepted, wanted, step, rules, axes, reference, !!options.priorities, inertia);
  const actual = readings(items, mix);
  const suggestions: Suggestion[] = [];
  const notes: string[] = [];
  if (wanted.ahumado > 0 && options.noHeat) {
    notes.push("Sin picante descarta la paprika ahumada y los chiles. Para dar humo, puedes ahumar durante la cocción.");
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
  if ((wanted.salado && options.noSalt) || (wanted.picante && options.noHeat)) {
    notes.push("Una restricción impide alcanzar parte del perfil que elegiste.");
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
    const accent = hot(item) && key !== "picante" && !(wanted.picante > 0 && axes.includes("picante"));
    const proposed = accent ? { ...rules, max: (candidate: Item) =>
      candidate.id === id ? Math.min(10, rules.max(candidate)) : rules.max(candidate) } : rules;
    const next = fit(combined, added, wanted, step, proposed, axes, reference ?? mix, false, inertia);
    // The accepted formula may be impossible to balance with a single new
    // ingredient. Never suggest another out-of-bounds batch as the solution.
    if (concentrated(combined, next, proposed)) return false;
    if (key && items.length >= 2) {
      const projected = readings(combined, next);
      if (Math.abs(projected[key] - wanted[key]) >= Math.abs(actual[key] - wanted[key])) return false;
    }
    suggestions.push({ id, next, reason, kind });
    return true;
  }

  if (!options.onlySelected && items.length < 12) {
    if (needsBase) {
      ["cebolla_granulada", "paprika_dulce", "ajo_granulado", "cebolla_tostada", "perejil_seco", "azucar_morena"]
        .some(id => offer(id, "Una base suave para diluir la mezcla sin quitar ingredientes.", "balance"));
    }
    const needs = axes.filter(k => wanted[k] > actual[k] + .05 && wanted[k] > original[k])
      .sort((a, b) => (wanted[b] - actual[b]) - (wanted[a] - actual[a]));
    // Offer one candidate per deficit before showing alternatives for the same note.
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
        return fit * .25 + (item.perfil_sensorial[key] ?? 0) - overlap * .25 - smoke + direct + pantry;
      };
      return { key, label, choices: [...candidates].sort((a, b) => rank(b) - rank(a)) };
    });
    for (let round = 0; round < 2 && suggestions.length < 2; round++) {
      for (const { key, label, choices } of pools) {
        if (suggestions.length === 2) break;
        choices.some(id => offer(id, "Para reforzar " + label + ".", "target", key));
      }
    }
    const intense = wanted.salado >= 3 || wanted.picante >= 3 || actual.salado >= 3 || actual.picante >= 3;
    const accents = intense ? ["paprika_dulce", "cebolla_granulada", "azucar_morena", "cascara_limon"]
      : ["cebolla_granulada", "paprika_dulce", "ajo_granulado", "perejil_seco"];
    if (!needsBase && (intense || items.length < 2 || !suggestions.length)) {
      accents.some(id => offer(id, intense ? "Un contrapunto dulce para la sal o el picor." :
        "Una base suave para dar cuerpo a la mezcla.", "balance"));
    }
    if (items.length < 2 && !suggestions.length) {
      ["paprika_dulce", "cebolla_granulada", "azucar_morena", "ajo_granulado", "sal_kosher"]
        .some(id => offer(id, "Para completar tu selección inicial.", "balance"));
    }
  }
  if (needsBase) {
    notes.push(suggestions.some(s => s.kind === "balance")
      ? "La mezcla queda concentrada. Los 100 g no caben dentro de los límites recomendados con estas proporciones. Prueba añadir una base suave para diluirla."
      : "La mezcla queda concentrada. Revisa las restricciones o retira un ingrediente intenso para dejar espacio a una base suave.");
  } else if (items.length === 1 && !options.onlySelected && !suggestions.length) {
    notes.push("No basta con un ingrediente más para proponer un lote equilibrado. Elige dos bases suaves o revisa tus restricciones.");
  }
  return { mix, suggestions, ...(notes.length && { note: notes.join(" ") }) };
}
