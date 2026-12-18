import { sensoryAxes, type LabIngredient } from "./lab-formula.ts";

// Dry-rub design scale, NOT food doses, sensory-panel results or Scoville
// units. Each anchor estimates grams in a 100 g blend for a prominent note.
// We calibrate a specific trait, not every aroma of a potent ingredient.
const anchors: Record<string, Record<string, number>> = {
  dulce: { azucar_morena: 25, cebolla_tostada: 65, cebolla_granulada: 90,
    paprika_dulce: 85, paprika_ahumada: 110, ajo_negro: 60, canela_cassia: 95, anis_estrella: 110 },
  acido: { sumac: 22, limon_negro: 18, cascara_limon: 65, ajo_negro: 80, cafe_molido: 140 },
  amargo: { cafe_molido: 22, cacao_puro: 25, laurel: 25, clavo_olor: 12, curcuma: 30 },
  umami: { levadura_nutricional: 22, shiitake_seco: 25, porcini_seco: 30, ajo_negro: 35,
    ajo_granulado: 65, cebolla_tostada: 65, cebolla_granulada: 95 },
  picante: { chile_arbol: 8, chipotle_seco: 17, chile_morita: 17, chile_guajillo: 48,
    chile_ancho: 80, chile_pasilla: 75, pimienta_negra: 35, pimienta_blanca: 32,
    pimienta_verde: 47, pimienta_larga: 32, pimienta_rosa: 75, mostaza_polvo: 32,
    jengibre_molido: 30, granos_paraiso: 30, semilla_mostaza: 65 },
  ahumado: { paprika_ahumada: 26, chile_morita: 15, chipotle_seco: 15, cafe_molido: 140 },
  herbal: { romero: 10, tomillo: 12, laurel: 12, salvia_seca: 12, oregano_mexicano: 14,
    eneldo_seco: 18, mejorana: 18, albahaca_seca: 20, perejil_seco: 30, semilla_apio: 18 },
  citrico: { cascara_limon: 30, cascara_mandarina: 25, cascara_naranja: 25, limon_negro: 20,
    sumac: 38, semilla_cilantro: 35, cardamomo: 18 },
  terroso: { comino: 10, curcuma: 12, porcini_seco: 25, shiitake_seco: 35,
    chile_pasilla: 30, chile_ancho: 44, achiote: 30, cafe_molido: 42, cacao_puro: 45 },
};

// Background (1–2) is not a lead. In particular the catalog's earthy 1 on
// salt must not become a dominant note just because salt is the carrier.
const background = [0, .055, .21, .49, .85, 1.3];
export function potency(item: LabIngredient, axis: string) {
  const value = item.perfil_sensorial[axis];
  if (!value || value < 0 || value > 5) return 0;
  const anchor = axis === "salado" && item.familia === "Sal" ? 50 : anchors[axis]?.[item.id];
  return anchor ? 100 / anchor : background[value] ?? value / 5;
}

// Conservative masking proxy. A single linear denominator lets the mixer
// solve the same response used for projection, rather than boost the chart.
export function masking(item: LabIngredient, axis: string) {
  return axis === "amargo" ? .1 * potency(item, "salado") + .08 * potency(item, "dulce") : 0;
}

// Fixed, saturating response: 0 -> 0, half the anchor -> 3, anchor -> 5.
// No normalization against other axes or the user's requested goals.
export function intensity(load: number) {
  return Math.min(5, 15 * load / (2 + load));
}

export function targetLoad(score: number) {
  return 2 * score / (15 - score);
}

export function intensityProfile(items: LabIngredient[], amounts: Record<string, number>) {
  const present = items.filter(item => Number.isFinite(amounts[item.id]) && amounts[item.id] > 0);
  const total = present.reduce((sum, item) => sum + amounts[item.id], 0);
  return sensoryAxes.map(axis => {
    let covered = 0, signal = 0, mask = 0;
    for (const item of present) {
      const raw = item.perfil_sensorial[axis];
      if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0 || raw > 5) continue;
      const grams = amounts[item.id];
      covered += grams;
      signal += grams * potency(item, axis);
      mask += grams * masking(item, axis);
    }
    const value = total > 0 && covered === total ? intensity(signal / (total + mask)) : null;
    return { axis, value, coverage: total ? covered / total : 0 };
  });
}
