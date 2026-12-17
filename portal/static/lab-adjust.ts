import {
  parseLabGrams, sensoryAxes, validAmounts, type LabIngredient, type LabSelection,
} from "./lab-formula.ts";
type Ingredient = LabIngredient & { nombre: string };
type Balance = { next: LabSelection; achieved: number; limited: boolean; reason?: string };
type Move = { change: number[]; gain: number; cost: number; extra: number; groupChange: number };
export type BalanceOptions = {
  locked?: Record<string, number>; onlySelected?: boolean; noSalt?: boolean; noHeat?: boolean; step?: number;
  banned?: string[];
};

const salty = (item: LabIngredient) => item.familia === "Sal" || item.perfil_sensorial.salado! > 0;
export function excludedIngredient(item: LabIngredient, options: BalanceOptions = {}) {
  return Boolean(options.banned?.includes(item.id) ||
    (options.noSalt && salty(item)) || (options.noHeat && item.perfil_sensorial.picante! > 0));
}

// A new ingredient is a deliberate accent, not whichever catalog entry happens
// to have the largest number. To soften a note, prefer mild alternatives.
const accents: Record<string, string[]> = {
  salado: ["sal_kosher"], dulce: ["azucar_morena"], acido: ["sumac", "limon_negro"],
  amargo: ["cacao_puro", "cafe_molido"], umami: ["shiitake_seco", "levadura_nutricional"],
  picante: ["chile_arbol", "chile_morita"], ahumado: ["paprika_ahumada"],
  herbal: ["tomillo", "mejorana"], citrico: ["cascara_limon"], terroso: ["comino", "porcini_seco"],
};
const mild = ["paprika_dulce", "cebolla_granulada", "ajo_granulado", "perejil_seco", "tomillo", "cascara_limon"];
const soften: Record<string, string[]> = {
  amargo: [...mild, "azucar_morena"],
  herbal: [...mild, "paprika_ahumada"],
};

function complete(item: Ingredient) {
  return sensoryAxes.every(key => {
    const n = item.perfil_sensorial[key];
    return typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 5;
  });
}

// Guardrails for a single edit of the dry mix, NOT a dose for food. Never
// force an already larger share down just because the user moved another bar.
function maxPercent(item: Ingredient, added: boolean) {
  if (item.familia === "Sal") return added ? 50 : 80;
  if (item.perfil_sensorial.picante! >= 3 || item.familia === "Especia_calida") return added ? 15 : 25;
  if (["Hierba", "Citrico", "Semilla_aromatica", "Tostado"].includes(item.familia)) return added ? 20 : 35;
  return added ? 35 : 70;
}

function contribution(items: Ingredient[], weights: number[], key: string) {
  let sum = 0;
  for (let i = 0; i < weights.length; i++) sum += weights[i] * items[i].perfil_sensorial[key]!;
  return sum;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

// A plain transfer changes two weights by +1 and -1. To hold another
// trait, combine transfers in the exact integer ratio that cancels its
// change. Each successive elimination preserves mass and all earlier locks.
// Rotate the donor to find alternatives when one ingredient is at a cap.
function transfers(items: Ingredient[], count: number, held: string[]) {
  const result: number[][] = [];
  for (let donor = 0; donor < count; donor++) {
    let basis = items.map((_, i) => {
      const change = Array<number>(items.length).fill(0);
      change[donor]--;
      change[i]++;
      return change;
    });
    for (const key of held) {
      const errors = basis.map(change => contribution(items, change, key));
      let pivot = -1;
      for (let i = 0; i < count; i++) {
        if (errors[i] && (pivot < 0 || Math.abs(errors[i]) < Math.abs(errors[pivot]))) pivot = i;
      }
      // With no compensating ingredient in the tray, only zero-error
      // accents may be added. Never introduce two new ingredients.
      basis = basis.map((change, i) => {
        if (!errors[i]) return change;
        if (pivot < 0 || pivot === i) return Array<number>(items.length).fill(0);
        const combined = change.map((n, j) => n * errors[pivot] - basis[pivot][j] * errors[i]);
        const divisor = combined.reduce((d, n) => gcd(d, Math.abs(n)), 0);
        return divisor > 1 ? combined.map(n => n / divisor) : combined;
      });
    }
    for (let i = 0; i < basis.length; i++) {
      if (i !== donor && (!held.length || basis[i].some(Boolean))) result.push(basis[i]);
    }
  }
  return result;
}

export function balanceLab(catalog: Ingredient[], selection: LabSelection, axis: string, target: number,
  options: BalanceOptions = {}): Balance | null {
  const { ids, amounts, typed } = selection;
  const { locked = {}, step = 1, onlySelected, noSalt, noHeat, banned = [] } = options;
  const held = Object.keys(locked);
  if (!sensoryAxes.includes(axis) || !Number.isFinite(target) || target < 0 || target > 5 ||
      !Array.isArray(banned) || banned.some(id => typeof id !== "string") ||
      ![1, .1, .01].includes(step) || !validAmounts(ids, amounts, "g") ||
      held.some(key => !sensoryAxes.includes(key) || !Number.isFinite(locked[key]) || locked[key] < 0 || locked[key] > 5) ||
      ids.some(id => typed?.[id] !== undefined && parseLabGrams(typed[id]) !== amounts[id])) return null;

  // Use integer scale ticks, never rounded percentages of an arbitrary batch.
  const scale = 1 / step;
  const units = ids.map(id => Math.round(amounts[id] * scale));
  if (units.some((n, i) => n / scale !== amounts[ids[i]]) ||
      units.reduce((sum, n) => sum + n, 0) !== 100 * scale) return null;
  const byId = new Map(catalog.map(item => [item.id, item]));
  const items = ids.map(id => byId.get(id)!);
  if (items.some(item => !item || !complete(item) || excludedIngredient(item, options))) return null;
  const score = (value: number) => Math.round(Number((value / scale).toPrecision(13))) / 100;
  const start = contribution(items, units, axis);
  const current = score(start);
  const goal = Math.round(Number((target * 100).toPrecision(13))) / 100;
  const stop = (reason: string) => ({ next: selection, achieved: current, limited: true, reason });
  if (held.some(key => score(contribution(items, units, key)) !== locked[key])) {
    return stop("La mezcla cambió. Vuelve a fijar los rasgos en sus valores actuales.");
  }
  if (goal === current) return { next: selection, achieved: goal, limited: false };
  if (held.includes(axis)) return stop("Este rasgo está fijo. Libéralo para cambiarlo.");
  if ((axis === "salado" && noSalt) || (axis === "picante" && noHeat)) {
    return stop(axis === "salado" ? "Está activa la opción sin sal." : "Está activa la opción sin picante.");
  }

  const direction = Math.sign(goal - current);
  const extras = direction > 0 ? accents[axis] : soften[axis] ?? mild;
  if (!onlySelected && ids.length < 12) {
    for (const id of extras) {
      const item = byId.get(id);
      if (!item || ids.includes(id) || !complete(item) || excludedIngredient(item, options)) continue;
      if (item.familia === "Sal" && items.some(row => row.familia === "Sal")) continue;
      items.push(item);
      units.push(0);
    }
  }
  const minimum = units.map(n => Math.ceil(n / 2));
  const maximum = items.map((item, i) => {
    if ((salty(item) && !(axis === "salado" && direction > 0)) ||
        (item.perfil_sensorial.picante! >= 3 && !(axis === "picante" && direction > 0))) return units[i];
    return Math.max(units[i], maxPercent(item, i >= ids.length) * scale);
  });

  // Several salts or hot chiles must not bypass the limit by splitting it.
  const group = items.map(item => axis === "salado" ? item.familia === "Sal"
    : axis === "picante" && item.perfil_sensorial.picante! >= 3);
  const groupTotal = (values: number[]) => values.reduce((sum, n, i) => sum + (group[i] ? n : 0), 0);
  let room = (axis === "salado" ? 80 : 25) * scale - groupTotal(units);
  const moves: Move[] = [];
  for (let change of transfers(items, ids.length, held)) {
    let gain = direction * contribution(items, change, axis);
    if (gain < 0 && held.length) {
      change = change.map(n => -n);
      gain = -gain;
    }
    if (gain <= 0 || change.some((n, i) => units[i] + n < minimum[i] || units[i] + n > maximum[i])) continue;
    const extra = change.findIndex((n, i) => i >= ids.length && n > 0);
    // Rank by collateral movement on the other axes, independent of the
    // target so reversing a drag always follows the same path.
    const mass = change.reduce((sum, n) => sum + Math.max(0, n), 0);
    let spill = mass * mass;
    for (const key of sensoryAxes) {
      if (key === axis) continue;
      const delta = contribution(items, change, key);
      spill += delta * delta * (key === "salado" ? 2 : 1);
    }
    moves.push({ change, gain, cost: spill / (gain * gain) + (extra >= 0 ? 8 : 0), extra, groupChange: groupTotal(change) });
  }
  moves.sort((a, b) => a.cost - b.cost);

  let extra = -1;
  let remaining = Math.abs(Math.round(goal * 100) * scale - start);
  let rounded = false;
  const available = (move: Move) => {
    if (move.extra >= 0 && extra >= 0 && move.extra !== extra) return 0;
    let limit = move.groupChange > 0 ? room / move.groupChange : Infinity;
    for (let i = 0; i < units.length; i++) {
      const n = move.change[i];
      if (n > 0) limit = Math.min(limit, (maximum[i] - units[i]) / n);
      if (n < 0) limit = Math.min(limit, (minimum[i] - units[i]) / n);
    }
    return Math.floor(limit);
  };
  const apply = (move: Move, count: number) => {
    for (let i = 0; i < units.length; i++) units[i] += count * move.change[i];
    room -= count * move.groupChange;
    remaining -= count * move.gain;
    if (move.extra >= 0 && count > 0) extra = move.extra;
  };
  for (const move of moves) {
    const limit = available(move);
    if (limit <= 0) continue;
    if (remaining > limit * move.gain) {
      apply(move, limit);
      continue;
    }
    // Keep the full steps on the same path. Only fine-tune the remainder:
    // a 0.01 change on the slider should not replace the whole proposal.
    apply(move, Math.floor(remaining / move.gain));
    let best = move;
    let count = Math.round(remaining / move.gain);
    let error = Math.abs(remaining - count * move.gain);
    if (error) {
      for (const candidate of moves) {
        const n = Math.min(Math.round(remaining / candidate.gain), available(candidate));
        const miss = Math.abs(remaining - n * candidate.gain);
        if (n <= 0 || miss >= error) continue;
        best = candidate;
        count = n;
        error = miss;
        if (!error) break;
      }
    }
    apply(best, count);
    rounded = true;
    break;
  }

  const achieved = score(contribution(items, units, axis));
  const unchanged = Math.abs(achieved - goal) >= Math.abs(current - goal) - 1e-9;
  const limited = achieved !== goal;
  const nextIds = extra >= 0 ? [...ids, items[extra].id] : ids.slice();
  const proposed = Object.fromEntries(nextIds.map((id, i) => [id, units[i < ids.length ? i : extra] / scale]));
  const next: LabSelection = unchanged ? selection : {
    ids: nextIds, amounts: proposed,
    ...(typed && { typed: Object.fromEntries(Object.entries(typed).filter(([id]) => proposed[id] === amounts[id])) }),
  };
  const reason = rounded ? `Con pasos de ${step} g no se alcanza el valor exacto.`
    : held.length ? "Para llegar más lejos, libera algún rasgo fijo."
    : ids.length === 12 ? "Con 12 ingredientes solo se pueden redistribuir los gramos de la mezcla."
    : onlySelected ? "Llegaste al límite con estos ingredientes. Permite añadir otro para explorar más opciones."
    : noSalt || noHeat || banned.length ? "Las exclusiones y los límites de cada ingrediente acotan este ajuste."
    : "El ajuste conserva al menos la mitad de cada ingrediente y limita cuánto puede aumentar cada uno.";
  return { next, achieved: unchanged ? current : achieved, limited, ...(limited && { reason }) };
}
