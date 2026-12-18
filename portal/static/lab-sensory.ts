import { labGramTotal, sensoryAxes, tasteAxes, validStoredAmounts, type LabIngredient, type LabIntent } from "./lab-formula.ts";
import { intensityProfile, potency } from "./lab-intensity.ts";

// Keep the five mouth tastes separate: the relative radar must never normalize
// against pungency or an aroma. Both groups use the same catalog scale for A/B.
export { sensoryAxes };
const traits: Record<string, [label: string, note: string]> = {
  salado: ["Salado", "lo salado"],
  dulce: ["Dulce", "el dulzor"],
  acido: ["Ácido", "la acidez"],
  amargo: ["Amargo", "el amargor"],
  umami: ["Umami", "el umami (un sabor profundo y persistente)"],
  picante: ["Picante", "el picor"],
  ahumado: ["Ahumado", "la nota ahumada"],
  herbal: ["Herbal", "el aroma a hierbas"],
  citrico: ["Cítrico", "el aroma cítrico"],
  terroso: ["Terroso", "la nota terrosa"],
};

export function sensoryProfile(items: LabIngredient[], amounts: Record<string, number>) {
  return intensityProfile(items, amounts).map(row => ({
    ...row, label: traits[row.axis][0], note: traits[row.axis][1],
    // Remove binary noise at rounding boundaries (e.g. 1.005). The radar
    // still uses the unrounded value; the bars and A/B use the same score.
    score: row.value === null ? null : Math.round(Number((row.value * 100).toPrecision(13))) / 100,
  }));
}

type Profile = ReturnType<typeof sensoryProfile>;
const list = new Intl.ListFormat("es-MX", { type: "conjunction" });
const decimal = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });

export function tastingQuestion(axis?: string) {
  return axis && sensoryAxes.includes(axis) ? `Buscabas ajustar ${traits[axis][1]}. ¿Cómo se notó en el plato?` : "";
}

// Show the requested axis even when a different trait dominates. Compare
// mass fractions, not grams: removing salt can increase the picor indicator
// with exactly the same weight of chile. Scaling alone is not a taste change.
export function describeIntent(catalog: (LabIngredient & { nombre: string })[],
  amounts: Record<string, number>, intent?: LabIntent) {
  if (!intent?.axis || !sensoryAxes.includes(intent.axis)) return;
  const { axis, changedAxis, before = amounts } = intent;
  const mix = compareLabMixes(catalog, before, amounts);
  if (!mix) return;
  const goal = mix.profile.find(row => row.axis === axis)!;
  const adjust = mix.profile.find(row => row.axis === changedAxis) ?? goal;
  const headline = (row: typeof goal) => row.b === null ? `${row.label} · sin dato`
    : `${row.label} · ${row.delta ? decimal.format(row.a!) + " → " : ""}${decimal.format(row.b)}/5`;
  const point = intent.levels?.[adjust.axis];
  const summary = [headline(goal), ...(adjust !== goal ? [headline(adjust)] : [])].join(" · ") +
    (point && point.score === adjust.b ? " por peso · Nivel de ajuste " + decimal.format(point.level) + "/5" : "");
  const changed = mix.weights.some(row => row.delta !== 0);
  if (adjust.b === null || adjust.a === null) return { summary, changed, detail: "Faltan datos para explicar este rasgo." };
  const shares = mix.weights.map(row => {
    const ingredient = catalog.find(item => item.id === row.id)!;
    const score = potency(ingredient, adjust.axis);
    const a = row.a / mix.total.a, b = row.b / mix.total.b;
    return { ...row, a, b, family: ingredient.familia, impact: score * (adjust.delta ? Math.abs(b - a) : b) };
  });
  const primary = shares.reduce((a, b) => b.impact > a.impact ? b : a);
  const percent = (n: number) => decimal.format(n * 100) + " %";
  const name = primary.nombre;
  const salt = shares.filter(row => row.family === "Sal");
  const saltA = salt.reduce((n, row) => n + row.a, 0), saltB = salt.reduce((n, row) => n + row.b, 0);
  const parts = [];
  if (adjust.delta) {
    const change = adjust.delta > 0 ? "sube" : "baja";
    parts.push(`En la mezcla seca, ${adjust.note} ${change}. ${name[0].toUpperCase() + name.slice(1)}: de ${percent(primary.a)} a ${percent(primary.b)}${primary.delta === 0 ? ", sin cambiar sus gramos" : ""}.`);
    if (primary.family !== "Sal" && percent(saltA) !== percent(saltB)) {
      parts.push(`Sal: de ${percent(saltA)} a ${percent(saltB)}.`);
    }
  } else if (primary.impact === 0) {
    parts.push("Ningún ingrediente aporta este rasgo según el catálogo.");
  } else {
    parts.push(`Principal aporte: ${name} (${percent(primary.b)} del lote).`);
    if (changed) parts.push("El indicador se mantiene al redondear.");
  }
  if (goal.b === 0 && (adjust !== goal || adjust.delta)) parts.push(`Ya no se refleja ${goal.note} en el perfil.`);
  return { summary, detail: parts.join(" "), changed };
}

export function tastingGuide(profile: Profile) {
  const notes = [profile.slice(0, tasteAxes.length), profile.slice(tasteAxes.length)].flatMap(group => {
    // A missing value cannot be ranked below a known one.
    if (group.some(row => row.score === null)) return [];
    const maximum = Math.max(...group.map(row => row.score!));
    return group.filter(row => maximum > 0 && row.score === maximum).map(row => row.note);
  });
  return notes.length ? `Al probar el plato, fíjate en ${list.format(notes)}.`
    : "No destaca una nota con los datos disponibles. Anota qué percibes al probar el plato.";
}

export function compareLabMixes(catalog: (LabIngredient & { nombre: string })[],
  a: Record<string, number>, b: Record<string, number>) {
  const items = (amounts: Record<string, number>) => catalog.filter(item => Object.hasOwn(amounts, item.id));
  const left = items(a), right = items(b);
  if (!validStoredAmounts(left.map(item => item.id), a, "g") ||
      !validStoredAmounts(right.map(item => item.id), b, "g")) return null;

  const profileA = sensoryProfile(left, a), profileB = sensoryProfile(right, b);
  const profile = profileA.map(({ axis, label, note, score }, i) => {
    const other = profileB[i].score;
    return {
      axis, label, note, a: score, b: other,
      delta: score === null || other === null ? null : Math.round((other - score) * 100) / 100,
    };
  });
  const weights = catalog.filter(item => Object.hasOwn(a, item.id) || Object.hasOwn(b, item.id))
    .map(({ id, nombre }) => ({
      id, nombre, a: a[id] ?? 0, b: b[id] ?? 0, delta: labGramTotal([b[id] ?? 0, -(a[id] ?? 0)]),
    }));
  const totalA = labGramTotal(Object.values(a)), totalB = labGramTotal(Object.values(b));
  const total = { a: totalA, b: totalB, delta: labGramTotal([totalB, -totalA]) };
  const largest = Math.max(...profile.map(row => Math.abs(row.delta ?? 0)));
  const changes = profile.filter(row => largest > 0 && Math.abs(row.delta ?? 0) === largest);
  const summary = changes.length
    ? `En B, ${changes.map(row => `${row.note} ${row.delta! > 0 ? "sube" : "baja"}`).join("; ")}.`
    : profile.every(row => row.delta === null)
      ? "Faltan datos para comparar los perfiles."
      : "Los rasgos con datos coinciden al redondear a dos decimales.";
  return { profile, weights, total, summary };
}
