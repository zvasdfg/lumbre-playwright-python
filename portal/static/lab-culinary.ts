import { validAmounts, type LabIngredient, type LabSelection } from "./lab-formula.ts";
import { sensoryProfile } from "./lab-sensory.ts";

type Review = { penalty: number; weak: boolean; dominant?: string; caution?: string };

// Editorial checks for comparing dry batches, not taste measurements or
// application doses. Never promote a background note to a primary source.
export function culinaryReview(items: LabIngredient[], selection: LabSelection, goals: Record<string, number>,
  axes: string[], food: string, heat?: string, baseline?: ReturnType<typeof sensoryProfile>): Review {
  const { ids, amounts } = selection;
  const batch = items.filter(item => ids.includes(item.id));
  if (!validAmounts(ids, amounts, "g") || batch.length !== ids.length) {
    return { weak: true, penalty: Infinity, caution: "Para evaluar la mezcla, completa 100 g con al menos dos ingredientes." };
  }
  if (batch.every(i => i.familia === "Sal" || i.familia === "Endulzante")) {
    return { weak: true, penalty: Infinity, caution: "Solo hay sal o azúcar. Prueba añadir una especia o hierba compatible para dar aroma." };
  }

  const profile = sensoryProfile(batch, amounts);
  const wants = (key: string) => axes.includes(key) ? goals[key] : 0;
  const high = Math.max(0, ...axes.map(k => goals[k] || 0));
  const review: Review = { weak: false, penalty: 0 };
  const flag = (cost: number, message: string) => {
    review.penalty += cost;
    review.caution ??= message;
  };
  const weight = (predicate: (i: LabIngredient) => boolean) =>
    batch.reduce((sum, i) => sum + (predicate(i) ? amounts[i.id] : 0), 0);
  const seafood = food === "pescado" || food === "mariscos";
  if (heat === "directo" && amounts.azucar_morena) {
    flag(2, "El azúcar se puede quemar a fuego directo. Vigila el dorado y termina en una zona indirecta.");
  }
  if (wants("ahumado") >= 2 && !amounts.paprika_ahumada && !amounts.chile_morita && !amounts.chipotle_seco) {
    // The zero-earth conflict already explains how to add smoke in the cooker.
    flag(3, axes.includes("terroso") && goals.terroso === 0
      ? "El lote no contiene especias ahumadas."
      : "No hay una especia ahumada. Puedes ahumar durante la cocción si tu equipo lo permite.");
  }
  if (wants("acido") >= 2 && !amounts.sumac && !amounts.limon_negro) {
    flag(2, "El aroma cítrico no equivale a acidez. Prueba la mezcla y ajusta la acidez al servir.");
  }
  if (wants("dulce") >= 4 && !amounts.azucar_morena) {
    flag(heat === "directo" ? .25 : 2, "Sin azúcar morena, el dulzor estimado puede sentirse más suave en la parrilla.");
  }
  // A moderate chile can bring flavor alongside the bite of pepper. A
  // preference between comparable proposals, never a mandate or a veto.
  if (wants("picante") >= 2 && !batch.some(i => i.familia === "Chile" && (i.perfil_sensorial.picante ?? 0) >= 2)) {
    review.penalty += .15;
  }
  if (seafood && weight(i => (i.perfil_sensorial.picante ?? 0) >= 3) >= 20) {
    flag(wants("picante") >= 3 ? .25 : 2, "El picor puede tapar el sabor " +
      (food === "pescado" ? "del pescado." : "de los mariscos.") + " Prueba primero una porción.");
  }
  if (weight(i => i.id.startsWith("cascara_")) >= (seafood ? 25 : 30) && wants("citrico") < 3) {
    flag(1, "Hay mucha cáscara para el perfil elegido. Prueba una porción antes de sazonar todo.");
  }
  // Salt is the carrier in many presets. A free axis is not a request for
  // zero: only penalize notes that actually compete with the brief.
  if (high > 0) {
    const secondary = profile.filter(row => row.axis !== "salado" && !axes.includes(row.axis))
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    for (const { axis, label, score } of secondary) {
      if (score === null) continue;
      review.penalty += Math.max(0, score - Math.max(3, high + .5)) ** 2;
      if (score >= 4 && score >= high + 1 && !review.dominant) {
        review.dominant = axis;
        const initial = baseline?.find(row => row.axis === axis)?.score;
        const message = initial == null ? label + " está en " + score + "/5"
          : initial === score ? label + " se mantiene en " + score + "/5, como en la receta original,"
          : label + (initial < score ? " sube" : " baja") + " de " + initial + " a " + score + "/5 frente a la receta original";
        flag(2, message + " y podría dominar la mezcla. Prueba una porción antes de usarla.");
      }
    }
  }
  return review;
}
