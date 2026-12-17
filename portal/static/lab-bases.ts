// Independent practice blends, not product formulas or amounts to apply to food.
export const foods: { value: string; label: string; axis: string; amounts: Record<string, number> }[] = [
  { value: "res", label: "Res", axis: "ahumado", amounts: { sal_kosher: 50, pimienta_negra: 17, paprika_ahumada: 33 } },
  { value: "pollo", label: "Pollo", axis: "ahumado", amounts: { sal_kosher: 43, ajo_granulado: 29, paprika_ahumada: 28 } },
  { value: "cerdo", label: "Cerdo", axis: "ahumado", amounts: { sal_kosher: 43, cebolla_granulada: 29, paprika_ahumada: 28 } },
  { value: "vegetales", label: "Vegetales", axis: "citrico", amounts: { sal_kosher: 60, comino: 20, cascara_limon: 20 } },
  { value: "pescado", label: "Pescado", axis: "citrico", amounts: { sal_kosher: 55, eneldo_seco: 15, cascara_limon: 20, perejil_seco: 10 } },
  { value: "mariscos", label: "Mariscos", axis: "herbal", amounts: { sal_kosher: 50, ajo_granulado: 20, cascara_limon: 20, perejil_seco: 10 } },
  { value: "cordero", label: "Cordero", axis: "herbal", amounts: { sal_kosher: 50, romero: 15, ajo_granulado: 25, tomillo: 10 } },
];
