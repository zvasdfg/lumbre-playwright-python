// Public laboratory: user-controlled grams only. Never ship internal formulation ratios.
export const LAB_BATCH_MAX_GRAMS = 100;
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

// The tasting goal is not part of the identity of a formula. A renamed blend
// or a change of focus must not create another copy of the same weights.
export type LabPoint = { score: number; level: number };
export type LabLevels = Record<string, LabPoint>;
export type LabIntent = {
  axis?: string; levels?: LabLevels; banned?: string[]; step?: number; food?: string;
  before?: Record<string, number>; changedAxis?: string;
};
export type LabDraft = { baseId: string; amounts: Record<string, number>; unit?: "g"; heat?: "directo" | "indirecto"; referencePolicy?: "user-v1" | "manual-v1"; intent?: LabIntent };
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
    (unit !== "g" || (Object.values(amounts).every(hasGramPrecision) && labGramTotal(Object.values(amounts)) === LAB_BATCH_MAX_GRAMS));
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
export const sensoryAxes = [...tasteAxes, "picante", "ahumado", "herbal", "citrico", "terroso"];
export function readLabIntent(value: unknown, catalogIds: ReadonlySet<string>): LabIntent | undefined {
  if (!value || typeof value !== "object") return;
  const { axis, before, changedAxis, food } = value as LabIntent;
  const raw = (value as LabIntent).banned;
  const banned = Array.isArray(raw) ? [...new Set(raw.filter(id => catalogIds.has(id)))] : [];
  const goal: LabIntent = {};
  if (banned.length) goal.banned = banned;
  const { step } = value as LabIntent;
  if (step === 1 || step === .1 || step === .01) goal.step = step;
  if (!axis || !sensoryAxes.includes(axis)) return banned.length || goal.step ? goal : undefined;
  goal.axis = axis;
  const { levels } = value as LabIntent;
  if (levels && typeof levels === "object") {
    const valid = (n: number) => Number.isFinite(n) && n >= 0 && n <= 5;
    const entries = Object.entries(levels).filter(([key, point]) =>
      sensoryAxes.includes(key) && point && valid(point.score) && valid(point.level) &&
      (point.score === 0) === (point.level === 0));
    if (entries.length) goal.levels = Object.fromEntries(entries.map(([key, { score, level }]) => [key, { score, level }]));
  }
  if (food && ["res", "pollo", "cerdo", "pescado", "mariscos", "cordero", "vegetales"].includes(food)) goal.food = food;
  if (!before || typeof before !== "object") return goal;
  const ids = Object.keys(before);
  if (!ids.every(id => catalogIds.has(id)) || !validStoredAmounts(ids, before, "g")) return goal;
  return { ...goal, before, ...(changedAxis && sensoryAxes.includes(changedAxis) ? { changedAxis } : {}) };
}
export function relativeProfile(profile: ReturnType<typeof weightedProfile>) {
  const maximum = Math.max(0, ...profile.map(row => row.value ?? 0));
  return profile.map(row => ({ ...row, value: row.value === null ? null : maximum > 0 ? row.value / maximum : 0 }));
}
export type LabSelection = { ids: string[]; amounts: Record<string, number>; typed?: Record<string, string> };
export type LabEditorDraft = { selection: LabSelection; title: string; heat: "directo" | "indirecto"; intent?: LabIntent };

export function normalizeLabSearch(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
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

function searchWords(text: string) {
  return text.split(" ").filter(word => word && !["de", "del", "en"].includes(word));
}

export function createLabSearch<T extends { id: string; nombre: string; familia: string }>(
  ingredients: readonly T[], familyLabel: (family: string) => string,
) {
  const index = ingredients.map(item => {
    const pepper = item.id.startsWith("pimienta_") ? "pimientas molida molidas en grano" : "";
    const words = searchWords(normalizeLabSearch(`${item.nombre} ${pepper} ${labSearchAliases[item.id] ?? ""}`));
    return { item, words, family: normalizeLabSearch(item.familia), label: normalizeLabSearch(familyLabel(item.familia)) };
  });
  // A label like “Ajo y cebolla” names a family, not synonyms for each member.
  const vocabulary = new Set(index.flatMap(entry => entry.words));
  for (const { words, family, label } of index) {
    words.push(...searchWords(`${family} ${label}`).filter(word => !vocabulary.has(word) && word !== "y" && word !== "otras"));
  }
  return (search: string) => {
    const query = normalizeLabSearch(search);
    if (!search.trim()) return [...ingredients];
    const terms = searchWords(query);
    if (!terms.length) return [];
    // Keep partial input useful, but a complete word (ajo, sal) wins over longer prefixes.
    return index.filter(({ words, family, label }) => family === query || label === query || terms.every(term =>
      vocabulary.has(term) ? words.includes(term) : words.some(word => word.startsWith(term))
    )).map(entry => entry.item);
  };
}

// Equal mass is a comparison baseline, not a recipe or a dose per kg.
// An incomplete entry or an invalid decimal must not be replaced as a blank.
export function labStarterPreview({ ids, amounts, typed }: LabSelection) {
  const blank = ids.filter(id => Number.isNaN(amounts[id]) && !typed?.[id]);
  if (ids.length < 2 || !blank.length) return null;
  const filled = ids.filter(id => !blank.includes(id)).map(id => amounts[id]);
  if (filled.some(g => !hasGramPrecision(g) || g <= 0)) {
    return { error: "Corrige los gramos anotados antes de completar los campos vacíos." };
  }
  const remaining = LAB_BATCH_MAX_GRAMS * 100 - Math.round(labGramTotal(filled) * 100);
  if (remaining < blank.length) return { error: "Reduce los gramos anotados para dejar espacio a los ingredientes restantes." };
  const proposed = { ...amounts };
  blank.forEach((id, i) => {
    proposed[id] = (Math.floor(remaining / blank.length) + Number(i < remaining % blank.length)) / 100;
  });
  return { amounts: proposed, total: LAB_BATCH_MAX_GRAMS, count: blank.length };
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
  const intent = readLabIntent(draft.intent, catalogIds);
  return {
    ...(intent && { intent }),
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
export function weightedProfile(items: LabIngredient[], amounts: Record<string, number>, axes: readonly string[] = tasteAxes) {
  const total = items.reduce((sum, item) => sum + (Number.isFinite(amounts[item.id]) && amounts[item.id] > 0 ? amounts[item.id] : 0), 0);
  return axes.map(axis => {
    let covered = 0, weighted = 0;
    for (const item of items) {
      const value = item.perfil_sensorial[axis], grams = amounts[item.id];
      if (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 5 && Number.isFinite(grams) && grams > 0) { covered += grams; weighted += value * grams; }
    }
    return { axis, value: total > 0 && covered === total ? weighted / total : null, coverage: total ? covered / total : 0 };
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
