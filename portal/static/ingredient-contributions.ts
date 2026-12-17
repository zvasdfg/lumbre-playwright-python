// No weight data: classify the strongest potential source of each note,
// never an equal-parts recipe or a measured score for the finished blend.
export type IngredientProfile = Record<string, number | null> | undefined;
export const contributionLabels = ["Sin protagonismo previsto", "Aporte secundario", "Aporte destacado"] as const;
const groups = [
  { title: "Sabores", list: "Aportes de sabor estimados",
    axes: { salado: "Salado", dulce: "Dulce", acido: "Ácido", amargo: "Amargo", umami: "Umami" } },
  { title: "Picor y aromas", list: "Aportes de picor y aromas estimados",
    axes: { picante: "Picante", ahumado: "Ahumado", herbal: "Herbal", citrico: "Cítrico", terroso: "Terroso" } },
] as const;

export function ingredientContributions(profiles: IngredientProfile[]) {
  return groups.map(({ title, list, axes }) => ({
    title, list, rows: Object.entries(axes).map(([axis, label]) => {
      const values = profiles.map(profile => profile?.[axis]);
      if (!values.length || !values.every((value): value is number =>
        typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 5)) {
        return { axis, label, level: null };
      }
      const highest = Math.max(...values);
      // Preserve the existing editorial taste grades. A trace aroma (1)
      // alone isn't evidence of an explicitly smoked or herbal blend.
      const secondary = title === "Sabores" ? 1 : 2;
      return { axis, label, level: highest >= 4 ? 2 : highest >= secondary ? 1 : 0 };
    }),
  }));
}
