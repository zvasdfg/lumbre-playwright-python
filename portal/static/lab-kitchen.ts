import {
  LAB_BATCH_MAX_GRAMS, parseLabGrams, validAmounts, type LabIngredient, type LabSelection,
} from "./lab-formula.ts";
import { labPreset } from "./lab-presets.ts";
import type { BalanceOptions } from "./lab-adjust.ts";
import { potency } from "./lab-intensity.ts";

export type WeightField = "blend" | "food" | "target";
export type JarField = "jarBefore" | "jarAfter";
export type KitchenTrial = Record<WeightField, string> & {
  jar?: Record<JarField, string>;
  repeat?: boolean;
  dish?: string;
  salted?: boolean;
  shellfish?: "" | "camaron" | "otro";
  cut?: string;
};
export const emptyTrial: KitchenTrial = { blend: "", food: "", target: "" };

// Measurements belong to a specific formula and cut, even when the repeat
// fields are hidden. The target and the food's condition are independent.
export function clearTrialMeasurements(trial: KitchenTrial): KitchenTrial {
  const { jar, ...rest } = trial;
  return { ...rest, blend: "", food: "" };
}

export const smallDoseWarning = "La cantidad calculada es menor que la división de tu báscula. No redondees hacia arriba: usa una más precisa o calcula para una porción mayor.";
export function repeatScaleWarning(required: number | null, step: number) {
  if (required === null || (required >= step && Math.round(required * 100) % Math.round(step * 100) === 0)) return;
  return `Tu báscula mide de ${step} g en ${step} g. Para repetir esa proporción, usa una más precisa.`;
}

// USDA SR28 (May 2016), FOOD_DES.txt: 100 minus Refuse_Pct on RAW rows.
// https://fdc.nal.usda.gov/fdc-datasets/SR-Legacy-Archive/sr28asc.zip
// Use neither the cooked yields from quick-cooks nor an average across species.
// Short ribs are a proxy, not an assay of a 123A plate. Backribs are NOT
// spareribs. For a mixed chicken tray take the lower of drumstick (58%) and
// thigh (60%; Health Canada CNF 2015, food code 853, total raw refuse 40%).
export const kitchenCuts = [
  { id: "costilla-res", recipeId: 106, food: "res", label: "Costillar de res con hueso",
    percent: 41, ndb: "13149",
    note: "Tomamos solo el magro de costillas cortas de res (short ribs). Es una aproximación para la placa, no una medición de tu corte." },
  { id: "costilla-cerdo", recipeId: 108, food: "cerdo", label: "Baby back con hueso",
    percent: 63, ndb: "10192",
    note: "Para el costillar de lomo contamos carne y grasa sin hueso ni tejido conectivo. No aplica a costillas de vientre (spareribs)." },
  { id: "pollo-entero", recipeId: 111, food: "pollo", label: "Pollo entero con hueso",
    percent: 48, ndb: "05011",
    note: "Contamos solo la carne del pollo, sin hueso, piel ni grasa separable." },
  { id: "pollo-hueso", recipeId: 112, food: "pollo", label: "Pierna o muslo con hueso",
    percent: 58, ndb: "05071",
    note: "Usamos la referencia menor de carne sin piel: 58 % para pierna y 60 % para muslo." },
  { id: "pavo-entero", recipeId: 114, food: "pollo", label: "Pavo entero con hueso",
    percent: 59, ndb: "05167",
    note: "Contamos solo la carne del pavo sin relleno, sin hueso, piel ni grasa separable." },
] as const;

// At 100 kg per input even the largest product of two centigram weights
// is an exact integer. This is an input limit, not a culinary guideline.
const maxTrialGrams = 100_000;

function completeBatch({ ids, amounts, typed }: LabSelection) {
  return validAmounts(ids, amounts, "g") &&
    ids.every(id => typed?.[id] === undefined || parseLabGrams(typed[id]) === amounts[id]);
}

export function kitchenEstimate(selection: LabSelection, trial: KitchenTrial) {
  const errors: Partial<Record<WeightField | JarField, string>> = {};
  function read(key: WeightField | JarField) {
    const raw = (key === "jarBefore" || key === "jarAfter" ? trial.jar?.[key] : trial[key])?.trim();
    if (!raw) return null;
    const grams = parseLabGrams(raw);
    if (!Number.isFinite(grams) || grams <= 0) {
      errors[key] = "Usa un peso mayor que cero con hasta dos decimales.";
    } else if (grams > maxTrialGrams) {
      errors[key] = "El máximo por campo es 100 000 g.";
    } else {
      return Math.round(grams * 100);
    }
    return null;
  }

  // Derive consumption from both readings, never from a previous manual value.
  // Subtract in centigrams before scaling to the target.
  function jarDifference() {
    const before = read("jarBefore"), after = read("jarAfter");
    if (before === null || after === null) return null;
    if (after === before) {
      errors.jarAfter = "No se detectó consumo. No añadas más mezcla para medirla. Usa una báscula más precisa o pesa varias porciones juntas.";
    } else if (after > before) {
      errors.jarAfter = "El frasco debe pesar menos después de sazonar. Revisa los dos pesos.";
    } else if (before - after > LAB_BATCH_MAX_GRAMS * 100) {
      errors.jarAfter = `La diferencia supera el lote de ${LAB_BATCH_MAX_GRAMS} g. Revisa los dos pesos.`;
    } else {
      return before - after;
    }
    return null;
  }
  const blend = trial.jar ? jarDifference() : read("blend"), food = read("food"), target = read("target");
  const batch = completeBatch(selection) ? LAB_BATCH_MAX_GRAMS : null;
  // Divide once, rounding only the final estimate. A sub-centigram result
  // is shown as "less than 0.01 g" rather than a measurable zero.
  const coverage = batch && food && blend ? Math.round(Math.round(batch * 100) * food / blend) / 100 : null;
  const required = batch && food && blend && target ? Math.round(blend * target / food) / 100 : null;
  return { batch, errors, coverage, required, consumedGrams: blend === null ? null : blend / 100,
    targetGrams: target === null ? null : target / 100 };
}

// Meathead's 1/2 tsp of Morton Coarse Kosher per trimmed pound (no bone)
// is ~5.3 g/kg. Round down to the 0.5% ChefSteps uses for chicken.
// https://amazingribs.com/tested-recipes/spice-rubs-and-pastes/poultry-seasoning-recipe/
// https://www.mortonsalt.com/shop/kosher-salt/morton-coarse-kosher-salt/
// https://www.chefsteps.com/guides-tools/brining-guide
// Kikkoman uses 1% dry salt on fresh salmon. Start at half of that.
// https://www.kikkoman.co.jp/homecook/tsushin/tips0071/
// Bon Appétit, step 1: 1/4 tsp Morton (1.2 g) per lb of peeled shrimp,
// ~2.65 g/kg for the initial seasoning, not including the sauce. Round down.
// https://www.bonappetit.com/recipe/shrimp-stir-fry-with-garlic-chives-and-chiles
// These are Lumbre's starting limits, not validated doses for a finished rub.
export function firstUseLimits(dish: string, shellfish?: KitchenTrial["shellfish"]) {
  if (dish === "mariscos" && shellfish === "camaron") return { saltPerKg: 2.5, blendPerKg: 5 };
  if (["res", "pollo", "cerdo", "cordero", "pescado"].includes(dish)) return { saltPerKg: 5, blendPerKg: 10 };
  return null;
}

type KitchenIngredient = LabIngredient & { nombre?: string; dosificacion?: { maximo?: string } };

// A numeric estimate still requires the food weight and, for seafood, confirmation
// that this is raw peeled shrimp. Only use this to label the entry to the guide.
export function hasFirstUseDose(selection: LabSelection, catalog: readonly KitchenIngredient[], dish: string) {
  return firstUse(selection, catalog, dish, null, false, 1, "camaron").reason === "weight";
}

export function firstUse(
  selection: LabSelection, catalog: readonly KitchenIngredient[], dish: string, targetGrams: number | null,
  salted: boolean, step = 1, shellfish?: KitchenTrial["shellfish"],
) {
  if (!completeBatch(selection)) return { reason: "incomplete" } as const;
  if (salted) return { reason: "salted" } as const;
  const limits = firstUseLimits(dish, shellfish);
  if (!limits) return { reason: dish === "mariscos" ? "shellfish" : "other" } as const;

  // Compare the maximum centigrams per kg with the centigrams in this lot.
  // The editorial ranges may only reduce an otherwise applicable estimate.
  const caps = [{ name: "mezcla total", maximum: limits.blendPerKg * 100, mass: LAB_BATCH_MAX_GRAMS * 100 }];
  let salt = 0, pungent = 0;
  for (const id of selection.ids) {
    const item = catalog.find(row => row.id === id);
    if (!item) return { reason: "unknown" } as const;
    const { salado, picante } = item.perfil_sensorial;
    const mass = Math.round(selection.amounts[id] * 100);
    if (item.familia === "Sal") salt += mass;
    else if (salado !== 0 || typeof picante !== "number" || !Number.isFinite(picante) || picante < 0 || picante > 5) {
      return { reason: "unknown" } as const;
    } else if (item.familia === "Especia_calida" || (item.familia === "Chile" && picante >= 4)) {
      return { reason: "strong" } as const;
    } else if (picante >= 3) pungent += mass;

    if (typeof item.dosificacion?.maximo !== "string") return { reason: "unknown" } as const;
    const raw = item.dosificacion.maximo.trim();
    if (raw.endsWith(" de acabado")) return { reason: "finish" } as const;
    const maximum = Math.round(parseLabGrams(raw.match(/^([\d.,]+) g\/kg$/)?.[1] ?? "") * 100);
    if (!Number.isSafeInteger(maximum) || maximum <= 0) return { reason: "unknown" } as const;
    caps.push({ name: item.nombre ?? item.id, maximum, mass });
  }
  if (!salt) return { reason: "unsalted" } as const;
  if (pungent > LAB_BATCH_MAX_GRAMS * 100 / 4) return { reason: "strong" } as const;
  if (!targetGrams || !Number.isFinite(targetGrams) || targetGrams <= 0 || targetGrams > maxTrialGrams) {
    return { reason: "weight" } as const;
  }
  // Centigrams avoid losing a whole scale division at an exact boundary.
  // A low salt share must never inflate the spice portion indefinitely.
  const target = Math.round(targetGrams * 100);
  const tick = step === 0.1 ? 10 : step === 0.01 ? 1 : 100;
  caps.push({ name: "sal total", maximum: limits.saltPerKg * 100, mass: salt });
  const cap = caps.reduce((a, b) => b.maximum * a.mass < a.maximum * b.mass ? b : a);
  const ticks = Math.floor(target * LAB_BATCH_MAX_GRAMS * cap.maximum / (1000 * cap.mass * tick));
  const grams = ticks * tick / 100;
  if (!grams) return { reason: "scale" } as const;
  return { reason: "estimate", grams, saltGrams: grams * salt / (LAB_BATCH_MAX_GRAMS * 100),
    limit: { name: cap.name, gramsPerKg: cap.maximum / 100 } } as const;
}

// Single source for the panel, recipe handoff and print. An explicit option
// (including a cleared shellfish selection) takes precedence over a recipe.
export function kitchenDose(
  selection: LabSelection, catalog: readonly KitchenIngredient[], trial: KitchenTrial = emptyTrial,
  food = "", step = 1, recipeId?: number,
) {
  const weights = kitchenEstimate(selection, trial);
  const { targetGrams } = weights;
  const preset = labPreset(recipeId);
  const dish = trial.dish ?? (food || preset?.food || "");
  const seafood = dish === "pescado" || dish === "mariscos";
  // This checkbox also covers cooked seafood. A raw-weight calculation is
  // not comparable, even if both measurements were entered before checking it.
  const seafoodCaution = seafood && !!trial.salted;
  const required = seafoodCaution ? null : weights.required;
  const coverage = seafoodCaution ? null : weights.coverage;
  const shellfish = dish === "mariscos" ? trial.shellfish ?? (recipeId === 116 ? "camaron" : undefined) : undefined;
  const cuts = kitchenCuts.filter(row => row.food === dish);
  const recipeCut = cuts.find(row => row.recipeId === recipeId);
  const meat = cuts.length > 0 || dish === "cordero";
  const cut = meat ? trial.cut ?? recipeCut?.id ?? "neto" : "neto";
  const boneIn = cut !== "neto";
  const reference = cuts.find(row => row.id === cut);
  const cutLabel = reference?.label ?? (boneIn ? "Otro corte con hueso" : null);
  const matchesRecipe = preset?.food === dish && cut === (recipeCut?.id ?? "neto") &&
    (dish !== "mariscos" || shellfish === "camaron");

  // A personal trial compares like-for-like raw weights. Its ratio already
  // accounts for the bone, so never subtract it again or invent a net weight.
  const edibleGrams = !boneIn ? targetGrams : trial.repeat || !reference || targetGrams === null ? null
    : Math.floor(Math.round(targetGrams * 100) * reference.percent / 100) / 100;
  const initial = firstUse(selection, catalog, dish, edibleGrams, Boolean(trial.salted), step, shellfish);
  const guide = initial.reason !== "weight" ? initial
    : boneIn && !reference ? { reason: "cut" } as const
    : edibleGrams === 0 ? { reason: "scale" } as const : initial;
  const grams = trial.salted ? null : trial.repeat ? (required || null) : guide.reason === "estimate" ? guide.grams : null;
  return { ...weights, required, coverage, dish, seafood, seafoodCaution, shellfish, cut, cuts, meat, reference,
    boneIn, cutLabel, matchesRecipe, edibleGrams, guide, grams };
}

type DoseImpact = { penalty: number; warning?: string };
const gramsLabel = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });

// Rank the amount that lands on the food, not just the dry percentage.
// Never turn this comparison into a new dose or a prediction of tasted heat.
export function doseImpact(catalog: readonly KitchenIngredient[], current: LabSelection, next: LabSelection,
  options: BalanceOptions, trial?: KitchenTrial): DoseImpact {
  if (trial?.repeat || trial?.salted) return { penalty: 0 };
  const reference = !trial?.target.trim();
  const sample = reference ? { ...emptyTrial, ...trial, target: "1000" } : trial;
  const estimate = (mix: LabSelection) =>
    kitchenDose(mix, catalog, sample, options.food, options.step, options.recipeId);
  const before = estimate(current);
  if (before.guide.reason !== "estimate") return { penalty: 0 };
  const change = compareApplication(catalog, current, next, options, before.guide, estimate(next).guide);
  if (!change) return { penalty: 0 };
  const weight = reference ? "1 kg" : before.targetGrams!.toLocaleString("es-MX") + " g";
  const basis = before.boneIn ? " con hueso" : reference ? " neto" : " netos";
  return { penalty: 1, warning: (reference ? "Referencia para " : "Sobre ") + weight + basis + " · " + change };
}

type Guide = ReturnType<typeof kitchenDose>["guide"];
function compareApplication(catalog: readonly KitchenIngredient[], current: LabSelection, next: LabSelection,
  options: BalanceOptions, a: Guide, b: Guide) {
  if (a.reason !== "estimate" || b.reason !== "estimate") return;
  const changes: string[] = [];
  const compare = (label: string, from: number, to: number) =>
    label + ": " + gramsLabel.format(from) + " → " + gramsLabel.format(to) + " g.";
  if (!options.priorities?.includes("salado") && !options.noSalt &&
      (b.saltGrams * 2 <= a.saltGrams || b.saltGrams >= 2 * a.saltGrams)) {
    changes.push(compare("Sal", a.saltGrams, b.saltGrams));
  }
  if (options.priorities?.includes("picante") && a.grams !== b.grams) {
    // The same pepper or chile can decrease in the jar yet increase on
    // the food, or vice versa. Compare like ingredients, not grams of
    // different chiles. Ignore changes smaller than the displayed unit.
    let strongest = 0;
    let reversal = "";
    for (const id of current.ids) {
      if (!next.ids.includes(id)) continue;
      const item = catalog.find(i => i.id === id);
      if (!item || (item.perfil_sensorial.picante ?? 0) < 2) continue;
      const x = current.amounts[id], y = next.amounts[id];
      const from = a.grams * x / 100, to = b.grams * y / 100;
      if ((y - x) * (to - from) >= 0 || Math.abs(to - from) < .01 - 1e-8) continue;
      const weight = potency(item, "picante") * Math.abs(to - from);
      if (weight > strongest) {
        strongest = weight;
        reversal = compare(item.nombre ?? id, from, to) +
          (y < x ? " Baja en el lote, pero sube en el alimento." : " Sube en el lote, pero baja en el alimento.");
      }
    }
    if (reversal) changes.push(reversal);
  }
  return changes.join(" ");
}

// Applying a suggestion changes the formula. Preview the same transition as
// the editor: retain the target/cut but never reuse a measured blend ratio.
export function suggestionDose(
  current: LabSelection, next: LabSelection, catalog: readonly KitchenIngredient[],
  trial: KitchenTrial | undefined, food: string, step: number, recipeId?: number,
  priorities: string[] = [],
) {
  if (!completeBatch(current) || !completeBatch(next) || trial?.salted) return;
  if (trial?.repeat) {
    if (trial.blend || trial.food) return {
      caution: true, text: "La dosis de tu prueba anterior no aplica a esta mezcla. Vuelve a medirla.",
    };
    return;
  }
  const dish = trial?.dish ?? food;
  if (!trial?.target.trim()) {
    if (hasFirstUseDose(current, catalog, dish) && !hasFirstUseDose(next, catalog, dish)) return {
      caution: true, text: "Con este cambio no hay dosis automática. Prueba primero en una porción pequeña.",
    };
    const { warning } = doseImpact(catalog, current, next, { food, recipeId, step, priorities }, trial);
    return warning ? { caution: true, text: warning } : undefined;
  }
  const before = kitchenDose(current, catalog, trial, food, step, recipeId);
  const after = kitchenDose(next, catalog, clearTrialMeasurements(trial), food, step, recipeId);
  if (!before.targetGrams) return;
  const warning = compareApplication(catalog, current, next, { priorities }, before.guide, after.guide);
  const weight = before.targetGrams.toLocaleString("es-MX") + " g" + (before.boneIn ? " con hueso" : " netos");
  const label = (recipeId && !before.matchesRecipe ? "Solo en la calculadora. " : "") + "Dosis para " + weight + ": ";
  if (before.grams === after.grams) return warning ? { caution: true, text: label + warning } : undefined;
  if (after.grams === null) return {
    caution: true, text: label + (after.guide.reason === "scale"
      ? "por debajo de la precisión de tu báscula. No redondees hacia arriba."
      : "ya no hay dosis automática. Prueba primero en una porción pequeña."),
  };
  const was = before.grams === null ? "sin estimación" : before.grams.toLocaleString("es-MX") + " g";
  return { caution: !!warning, text: label + was + " → " + after.grams.toLocaleString("es-MX") + " g." +
    (warning ? " " + warning : "") };
}

// Snapshot only the trial for this cut. Re-evaluate the original ratio or
// first-use limits, never multiply a rounded dose when a plan changes.
export function recipeSeasoning(
  selection: LabSelection, catalog: readonly KitchenIngredient[], trial: KitchenTrial | undefined,
  food: string, step: number, recipeId: number,
) {
  if (!trial) return;
  const initial = kitchenDose(selection, catalog, trial, food, step, recipeId);
  if (!initial.matchesRecipe) return;
  const salted = !!trial.salted;
  const describe = (result: typeof initial) => {
    const { targetGrams, grams, guide, boneIn, batch, required } = result;
    const warnings: string[] = [];
    const scale = trial.repeat && !salted ? repeatScaleWarning(required, step) : guide.reason === "scale" ? smallDoseWarning : undefined;
    if (scale) warnings.push(scale);
    if (batch && grams && grams > batch) warnings.push(`No alcanza un solo lote de ${batch} g para todo el alimento.`);
    if (result.errors.target) warnings.push(`Sin dosis para este peso. ${result.errors.target}`);
    const dose = grams && targetGrams
      ? (trial.repeat ? "Según tu prueba: " : "Dosis inicial: ") + grams.toLocaleString("es-MX") +
        " g de mezcla para " + targetGrams.toLocaleString("es-MX") + " g" +
        (boneIn ? (trial.repeat ? " con hueso." : " con hueso (estimación).") : " de alimento neto.")
      : undefined;
    return { dose, rawGrams: targetGrams ?? undefined, salted, warnings };
  };
  const current = describe(initial);
  return { ...current, forWeight: (grams: number | null) => {
    if (!initial.targetGrams || initial.targetGrams === grams) return current;
    if (grams === null) return { salted, dose: undefined, rawGrams: undefined,
      warnings: salted ? [] : [recipeId === 107
        ? "Para calcular la dosis, indica el peso neto después de recortar el brisket."
        : "Completa el peso y la porción en el calculador antes de usar una dosis."] };
    return describe(kitchenDose(selection, catalog, { ...trial, target: String(grams) }, food, step, recipeId));
  } };
}
