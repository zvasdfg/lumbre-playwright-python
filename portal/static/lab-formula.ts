// Public laboratory: user-controlled grams only. Never ship internal formulation ratios.
export const LAB_BATCH_MAX_GRAMS = 150;
// Keep the entered string until the number is complete. A native number field
// can discard a comma before React receives the event, turning 0,25 into 25.
export function parseLabGrams(raw: string) {
  const text = raw.trim();
  return /^(?:\d+(?:[.,]\d{1,2})?|[.,]\d{1,2})$/.test(text) ? Number(text.replace(",", ".")) : NaN;
}

export function hasGramPrecision(grams: number) {
  return Number.isFinite(grams) && Math.round(grams * 100) / 100 === grams;
}

export function labGramTotal(grams: number[]) {
  // Older saved sheets may have milligrams. Never round those rows to zero.
  if (!grams.every(hasGramPrecision)) return Number(grams.reduce((sum, g) => sum + g, 0).toPrecision(15));
  return grams.reduce((sum, g) => sum + Math.round(g * 100), 0) / 100;
}

export type LabDraft = { baseId: string; amounts: Record<string, number>; unit?: "g"; heat?: "directo" | "indirecto"; referencePolicy?: "user-v1" | "manual-v1" };
function amountsWithinLimit(ids: string[], amounts: unknown, unit: "g" | undefined, maximum: number): amounts is Record<string, number> {
  if (!amounts || typeof amounts !== "object" || Array.isArray(amounts)) return false;
  const entries = Object.entries(amounts);
  return ids.length >= 2 && ids.length <= 12 && new Set(ids).size === ids.length &&
    entries.length === ids.length && entries.every(([id, value]) => ids.includes(id) &&
      typeof value === "number" && Number.isFinite(value) && value > 0 && value <= (unit === "g" ? maximum : 100)) &&
    (unit !== "g" || labGramTotal(Object.values(amounts)) <= maximum);
}
export function validAmounts(ids: string[], amounts: unknown, unit?: "g"): amounts is Record<string, number> {
  return amountsWithinLimit(ids, amounts, unit, LAB_BATCH_MAX_GRAMS) &&
    (unit !== "g" || Object.values(amounts).every(hasGramPrecision));
}
// Read-only compatibility: never discard or silently rescale an older saved batch.
export function validStoredAmounts(ids: string[], amounts: unknown, unit?: "g"): amounts is Record<string, number> {
  return amountsWithinLimit(ids, amounts, unit, 200);
}
export function formulaSignature(objective: string, draft: LabDraft) {
  return `SESSION:V2:${objective}:${draft.baseId}:${draft.unit ?? "tsp"}:${draft.heat ?? "legacy"}:${draft.referencePolicy ?? "legacy"}:${JSON.stringify(Object.entries(draft.amounts).sort(([a], [b]) => a.localeCompare(b)))}`;
}

export type LabIngredient = { id: string; familia: string; perfil_sensorial: Record<string, number | null> };
export const styles = [
  { id: "salt-pepper", name: "Salado simple", heats: ["directo", "indirecto"], ids: ["sal_kosher", "pimienta_negra", "ajo_granulado"] },
  { id: "sweet-bbq", name: "BBQ dulce", heats: ["indirecto"], ids: ["sal_kosher", "pimienta_negra", "ajo_granulado", "cebolla_granulada", "azucar_morena", "paprika_dulce"] },
  { id: "beef-bark", name: "Bark para res", heats: ["indirecto"], ids: ["pimienta_negra", "ajo_granulado", "cebolla_granulada", "mostaza_polvo", "chile_ancho"] },
  { id: "manual", name: "Fórmula propia", heats: ["directo", "indirecto"], ids: [] as string[] },
];
// Legacy style IDs validate existing saved records only; they contain no recipe weights.
export const tasteAxes = ["salado", "dulce", "acido", "amargo", "umami"];
export function relativeProfile(profile: ReturnType<typeof weightedProfile>) {
  const maximum = Math.max(0, ...profile.map(row => row.value ?? 0));
  return profile.map(row => ({ ...row, value: row.value === null ? null : maximum > 0 ? row.value / maximum : 0 }));
}
export type LabSelection = { ids: string[]; amounts: Record<string, number>; typed?: Record<string, string> };
export type LabEditorDraft = { selection: LabSelection; title: string; heat: "directo" | "indirecto" };

export function normalizeLabSearch(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

// Search vocabulary only: aliases never participate in product matching.
const labSearchAliases: Record<string, string> = {
  chile_arbol: "chile de árbol",
  paprika_ahumada: "pimentón ahumado",
  paprika_dulce: "pimentón dulce",
  ajo_granulado: "ajo en grano",
  shiitake_seco: "hongos shiitake shitake secos",
  porcini_seco: "hongos porcini secos",
  sal_mar_gruesa: "sal de mar gruesa sal marina",
  mostaza_polvo: "mostaza en polvo molida",
  chile_pasilla: "chile pasilla molido",
  comino: "comino molido en grano",
  ajonjoli_blanco: "sésamo blanco",
  ajonjoli_negro: "sésamo negro",
};

export function labSearchIndex(item: { id: string; nombre: string; familia: string }, familyName: string) {
  const pepper = item.id.startsWith("pimienta_") ? "pimientas molidas en grano" : "";
  return normalizeLabSearch(`${item.nombre} ${item.familia} ${familyName} ${pepper} ${labSearchAliases[item.id] ?? ""}`);
}

// Equal mass is a comparison baseline, not a recipe or a dose per kg.
// An incomplete entry or an invalid decimal must not be replaced as a blank.
export function labStarterPreview({ ids, amounts, typed }: LabSelection, grams: number) {
  const blank = ids.filter(id => Number.isNaN(amounts[id]) && !typed?.[id]);
  if (ids.length < 2 || !blank.length) return null;
  if (!hasGramPrecision(grams) || grams <= 0) {
    return { error: "Usa un valor mayor que cero con hasta dos decimales." };
  }
  const proposed = { ...amounts };
  for (const id of blank) proposed[id] = grams;
  const total = labGramTotal(ids.map(id => proposed[id]));
  if (total > LAB_BATCH_MAX_GRAMS) {
    return { error: `El lote superaría ${LAB_BATCH_MAX_GRAMS} g. Reduce la cantidad base o ajusta los gramos anotados.` };
  }
  if (!validAmounts(ids, proposed, "g")) {
    return { error: "Corrige los gramos anotados antes de completar los campos vacíos." };
  }
  return { amounts: proposed, total, count: blank.length };
}

export function dominantTraits(item: LabIngredient) {
  return Object.entries(item.perfil_sensorial)
    .filter(([, value]) => value === 5)
    .map(([axis]) => axis === "acido" ? "ácido" : axis === "citrico" ? "cítrico" : axis);
}

// Unlike an archived formula, an editor draft may have one ingredient, blank
// weights or out-of-range numbers. Recover those entries so they can be fixed.
export function recoverLabEditorDraft(stored: unknown, catalogIds: ReadonlySet<string>): LabEditorDraft | undefined {
  if (typeof stored !== "object" || !stored) return undefined;
  const draft = stored as Partial<LabEditorDraft>;
  const selection = draft.selection;
  if (typeof draft.title !== "string" || draft.title.length > 80 || (draft.heat !== "directo" && draft.heat !== "indirecto") ||
      !selection || !Array.isArray(selection.ids) || selection.ids.length > 12 ||
      new Set(selection.ids).size !== selection.ids.length ||
      !selection.ids.every(id => typeof id === "string" && catalogIds.has(id)) ||
      !selection.amounts || typeof selection.amounts !== "object" || Array.isArray(selection.amounts)) return undefined;
  const typed = Object.fromEntries(selection.ids.flatMap(id => {
    const value = selection.typed?.[id];
    return typeof value === "string" && value ? [[id, value]] : [];
  }));
  return {
    title: draft.title,
    heat: draft.heat,
    selection: {
      ids: selection.ids,
      ...(Object.keys(typed).length ? { typed } : {}),
      amounts: Object.fromEntries(selection.ids.map(id => {
        if (typed[id]) return [id, parseLabGrams(typed[id])];
        const amount = selection.amounts[id];
        return [id, typeof amount === "number" && Number.isFinite(amount) ? amount : NaN];
      })),
    },
  };
}

export function toggleLabSelection(current: LabSelection, id: string, catalog: LabIngredient[], _style: string): LabSelection {
  if (!catalog.some(item => item.id === id) || (!current.ids.includes(id) && current.ids.length >= 12)) return current;
  const ids = current.ids.includes(id) ? current.ids.filter(value => value !== id) : [...current.ids, id];
  const typed = Object.fromEntries(Object.entries(current.typed ?? {}).filter(([key]) => ids.includes(key)));
  return { ids, amounts: Object.fromEntries(ids.map(key => [key, key === id ? NaN : current.amounts[key]])),
    ...(Object.keys(typed).length ? { typed } : {}) };
}
export function weightedProfile(items: LabIngredient[], amounts: Record<string, number>) {
  const total = items.reduce((sum, item) => sum + (Number.isFinite(amounts[item.id]) && amounts[item.id] > 0 ? amounts[item.id] : 0), 0);
  return tasteAxes.map(axis => {
    let covered = 0, weighted = 0;
    for (const item of items) {
      const value = item.perfil_sensorial[axis], grams = amounts[item.id];
      if (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 5 && Number.isFinite(grams) && grams > 0) { covered += grams; weighted += value * grams; }
    }
    return { axis, value: total > 0 && Math.abs(covered - total) < .001 ? weighted / total : null, coverage: total ? covered / total : 0 };
  });
}
export const familyGuidance: Record<string, string> = {
  Sal: "Empieza por la sal. Si el alimento ya está salado, puedes retirarla de la mezcla.",
  Pimienta: "Revisa la pimienta de tu base; puedes cambiarla por otra variedad.",
  Allium: "Ajo y cebolla: conserva la base o elige una variación.",
  Endulzante: "El dulzor es opcional. La base sencilla no lo necesita.",
  Chile: "Elige el carácter del chile; no todos aportan el mismo picor.",
  Hierba: "Añade un acento herbal si lo buscas; no necesitas completar esta familia.",
  Semilla_aromatica: "Comino, cilantro, mostaza y otras semillas. Explora un acento a la vez.",
  Citrico: "Un giro cítrico opcional, no un requisito de la fórmula.",
  Especia_calida: "Canela, clavo, jengibre y más. Prueba un solo cambio para poder compararlo.",
  Umami: "Hongos o levadura nutricional: una variación opcional para explorar.",
  Tostado: "Café y cacao: registra cómo cambian el resultado después de cocinar.",
};
