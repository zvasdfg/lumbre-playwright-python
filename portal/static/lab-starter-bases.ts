// Compact supports for a dry blend, not finished recipes. Leave slots for
// the requested accents. The fitter still applies compatibility, vetoes,
// family budgets, direct-heat limits and the user's scale to every batch.
type Seed = Record<string, number>;
const supports: Record<string, { directo: Seed; indirecto: Seed; mild: Seed; unsalted?: Seed[] }> = {
  res: {
    directo: { ajo_granulado: 20, chile_ancho: 15 },
    indirecto: { pimienta_negra: 15, ajo_granulado: 20 },
    mild: { ajo_granulado: 16, cebolla_tostada: 16, oregano_mexicano: 5 },
    unsalted: [{ ajo_granulado: 27, paprika_dulce: 25, semilla_cilantro: 15, perejil_seco: 13 }],
  },
  cerdo: {
    directo: { chile_guajillo: 16, ajo_granulado: 18, cascara_naranja: 10 },
    indirecto: { chile_ancho: 18, ajo_granulado: 16, mostaza_polvo: 9 },
    mild: { cebolla_granulada: 20, hinojo: 8, cascara_naranja: 9 },
    unsalted: [{ ajo_granulado: 25, hinojo: 17, chile_ancho: 15, perejil_seco: 12, cebolla_granulada: 11 }],
  },
  pollo: {
    directo: { ajo_granulado: 20, chile_guajillo: 14, semilla_cilantro: 10 },
    indirecto: { ajo_granulado: 18, cascara_naranja: 12, tomillo: 5 },
    mild: { paprika_dulce: 18, ajo_granulado: 15, mejorana: 5 },
    unsalted: [{ ajo_granulado: 25, achiote: 9, paprika_dulce: 19, mejorana: 8, cascara_limon: 14 }],
  },
  cordero: {
    directo: { ajo_granulado: 20, semilla_cilantro: 14, romero: 5 },
    indirecto: { ajo_granulado: 20, cebolla_tostada: 15, romero: 5 },
    mild: { chile_ancho: 20, semilla_cilantro: 14, tomillo: 6 },
    unsalted: [
      { ajo_granulado: 24, chile_guajillo: 12, paprika_dulce: 22, perejil_seco: 9, hinojo: 8 },
      { ajo_granulado: 20, chile_guajillo: 11, paprika_dulce: 20, sumac: 6, semilla_cilantro: 9 },
    ],
  },
  pescado: {
    directo: { cascara_limon: 12, semilla_cilantro: 12, eneldo_seco: 6 },
    indirecto: { hinojo: 10, cascara_limon: 12, eneldo_seco: 6 },
    mild: { cebolla_tostada: 15, achiote: 10, eneldo_seco: 6, cascara_limon: 9 },
  },
  mariscos: {
    directo: { ajo_granulado: 18, cascara_limon: 12, semilla_cilantro: 10 },
    indirecto: { ajo_granulado: 18, cebolla_tostada: 14, cascara_limon: 12 },
    mild: { cebolla_tostada: 15, achiote: 12, perejil_seco: 10, cascara_limon: 8 },
  },
  vegetales: {
    directo: { ajo_granulado: 16, semilla_cilantro: 10, oregano_mexicano: 5 },
    indirecto: { cebolla_tostada: 15, ajo_granulado: 16, tomillo: 5 },
    mild: { ajo_granulado: 16, semilla_cilantro: 10, albahaca_seca: 8 },
  },
};

export function starterBases(food: string, heat: "directo" | "indirecto" = "directo", saltFree = false): Seed[] {
  const pair = supports[food];
  if (!pair) return [];
  const seeds: Seed[] = [pair[heat], pair.mild].map(support => ({ sal_kosher: 45, ...support }));
  // Without salt there is more space to cover. Split it across mild
  // ingredients so the cook's accent doesn't have to carry the whole jar.
  if (saltFree) {
    seeds.push(...(pair.unsalted ?? []));
    seeds.push({ ajo_granulado: 22, chile_ancho: 18, cebolla_granulada: 18, perejil_seco: 12 });
    seeds.push({ ajo_granulado: 20, achiote: 15, paprika_dulce: 20, perejil_seco: 12 });
  }
  return seeds;
}
