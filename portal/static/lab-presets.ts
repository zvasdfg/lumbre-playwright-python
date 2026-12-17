import { QUICK_COOKS } from "../data/quick-cooks.ts";

export type LabPreset = {
  recipeId: number;
  title: string;
  profile: string;
  food: string;
  heat: "directo" | "indirecto";
  amounts: Record<string, number>;
};

// Experimental dry batches in grams, not application doses or product formulas.
// Recipe IDs are the join key: cuts that share a product can start very differently.
const bases: Record<number, Pick<LabPreset, "food" | "profile" | "amounts">> = {
  103: { food: "res", profile: "Sal, pimienta, ajo y orégano",
    amounts: { sal_kosher: 48, ajo_granulado: 23, pimienta_negra: 19, oregano_mexicano: 10 } },
  104: { food: "res", profile: "Pimienta negra y umami de shiitake",
    amounts: { sal_kosher: 45, pimienta_negra: 22, shiitake_seco: 18, cebolla_tostada: 15 } },
  105: { food: "res", profile: "Ajo, cebolla tostada y porcini",
    amounts: { sal_kosher: 44, ajo_granulado: 23, porcini_seco: 17, cebolla_tostada: 16 } },
  106: { food: "res", profile: "Pimienta y paprika ahumada",
    amounts: { sal_kosher: 43, pimienta_negra: 21, paprika_ahumada: 20, ajo_granulado: 16 } },
  107: { food: "res", profile: "Estilo Texas · sal, pimienta y ajo",
    amounts: { sal_kosher: 50, pimienta_negra: 25, ajo_granulado: 25 } },
  108: { food: "cerdo", profile: "BBQ dulce y ahumado",
    amounts: { sal_kosher: 32, azucar_morena: 30, paprika_ahumada: 22, chile_ancho: 10, ajo_granulado: 6 } },
  109: { food: "cerdo", profile: "Guajillo, naranja y orégano",
    amounts: { sal_kosher: 40, chile_guajillo: 20, cascara_naranja: 17, ajo_granulado: 15, oregano_mexicano: 8 } },
  110: { food: "cerdo", profile: "Dulce y picante con mostaza",
    amounts: { sal_kosher: 33, azucar_morena: 26, chile_ancho: 19, chile_guajillo: 12, mostaza_polvo: 10 } },
  111: { food: "pollo", profile: "Naranja, tomillo y romero",
    amounts: { sal_kosher: 45, cascara_naranja: 20, ajo_granulado: 15, tomillo: 12, romero: 8 } },
  112: { food: "pollo", profile: "Paprika ahumada y guajillo",
    amounts: { sal_kosher: 40, paprika_ahumada: 23, chile_guajillo: 17, ajo_granulado: 12, oregano_mexicano: 8 } },
  113: { food: "pollo", profile: "Limón, ajo y perejil",
    amounts: { sal_kosher: 46, cascara_limon: 20, ajo_granulado: 18, perejil_seco: 16 } },
  114: { food: "pollo", profile: "Salvia, tomillo y mandarina",
    amounts: { sal_kosher: 45, cebolla_granulada: 20, cascara_mandarina: 15, salvia_seca: 8, tomillo: 7, semilla_cilantro: 5 } },
  115: { food: "pescado", profile: "Limón, eneldo y perejil",
    amounts: { sal_kosher: 46, cascara_limon: 24, eneldo_seco: 16, perejil_seco: 14 } },
  116: { food: "mariscos", profile: "Ajo, limón y semilla de cilantro",
    amounts: { sal_kosher: 42, ajo_granulado: 24, cascara_limon: 18, semilla_cilantro: 16 } },
};

export const labPresets: LabPreset[] = QUICK_COOKS.map(({ recipeId, label, fire }) => {
  const { food, profile, amounts } = bases[recipeId];
  return {
    recipeId, title: label.split(" · ")[0], profile, food,
    // Two-zone cooks include direct searing: keep the direct-heat guardrails.
    heat: fire.method === "indirecto" ? "indirecto" : "directo",
    amounts: Object.freeze(amounts),
  };
});

export function labPreset(id?: number): LabPreset | undefined {
  return labPresets.find(preset => preset.recipeId === id);
}
