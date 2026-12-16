import type { QuickCook } from "../data/quick-cooks.ts";
import { estimateFuel, kettleFuelReference } from "./fire-plan-fuel.tsx";
import { capabilityLabel, initialConfiguration, issues, needsCapability, type Equipment, type FuelType } from "./fire-plan-model.ts";

export const DEFAULT_QUICK_FIRE_EQUIPMENT = "kettle";

export const QUICK_FIRE_EQUIPMENT = {
  kettle: { label: "Kettle 57 cm · briquetas", equipment: "kettle", fuelType: "briquetas" },
  abierta: { label: "Parrilla abierta · carbón", equipment: "abierta", fuelType: "carbon" },
  kamado: { label: "Kamado · carbón", equipment: "kamado", fuelType: "carbon" },
  ahumador: { label: "Ahumador vertical · carbón", equipment: "ahumador", fuelType: "carbon" },
  offset: { label: "Ahumador offset · leña", equipment: "offset", fuelType: "lena" },
  gas_lp: { label: "Parrilla · gas LP", equipment: "gas", fuelType: "gas_lp" },
  gas_natural: { label: "Parrilla · gas natural", equipment: "gas", fuelType: "gas_natural" },
  pellets: { label: "Asador o ahumador · pellets", equipment: "pellets", fuelType: "pellets" },
  horno_electrico: { label: "Horno eléctrico", equipment: null, fuelType: null },
} as const satisfies Record<string, { label: string; equipment: Equipment; fuelType: FuelType } | { label: string; equipment: null; fuelType: null }>;

export type QuickFireEquipment = keyof typeof QUICK_FIRE_EQUIPMENT;
export type QuickFireProfile = QuickCook["fire"];

// FoodSafety.gov lists 350 °F / 177 °C and 1½–2 h for 2–4 lb pork ribs.
// Use the upper end only for budgeting. The oven alternative is separate
// from the smoked cook and its time does not scale linearly with guests.
export const PORK_RIB_OVEN_PROFILE = { goal: "hornear", method: "indirecto", tempC: 177, hours: 2, surface: "bandeja" } as const satisfies QuickFireProfile;
export const PORK_RIB_OVEN_WINDOW_LABEL = "1 h 30 min–2 h";
export const PORK_RIB_OVEN_SOURCE = "https://www.foodsafety.gov/food-safety-charts/meat-poultry-charts";
export const WEBER_KETTLE_TABLE = "https://content-images.weber.com/downloads/User-Guides/Owners/69129_103118.pdf#page=11";
export const KAMADO_FUEL_SOURCE = "https://www.kamadojoe.com/en-ca/blogs/kamado-joe-blog/fundamentals-of-fire-and-kamado-grilling";
export const OFFSET_STARTUP_SOURCE = "https://www.oklahomajoes.com/blogs/how-tos/how-to-build-and-manage-the-perfect-fire";

export function estimateQuickFire(profile: QuickFireProfile, choice: QuickFireEquipment, verified = false) {
  const { equipment, fuelType } = QUICK_FIRE_EQUIPMENT[choice];
  if (equipment === null) return profile.goal === "hornear" && profile.method === "indirecto"
    ? { kind: "electric" as const }
    : { kind: "unsupported" as const, reason: "Un horno eléctrico no reproduce este montaje. Elige otro equipo o una variante de horno si está disponible." };

  const configuration = {
    ...initialConfiguration, equipment, fuelType, kettleDiameter: "57" as const,
    goal: profile.goal, cookingStyle: profile.method, surface: profile.surface ?? "rejilla",
    temperature: String(profile.tempC), durationHours: String(Number(profile.hours.toFixed(4))), temperatureSuggested: false,
    capabilityVerified: verified, smokeVerified: verified && equipment === "gas" && profile.goal === "ahumar",
  };

  // Reject impossible combinations before requesting a model confirmation.
  const blocking = issues({ ...configuration, capabilityVerified: true, smokeVerified: true });
  if (blocking.length) return { kind: "unsupported" as const, reason: blocking[0], configuration };

  const conventionalCheck = needsCapability(configuration);
  const gasSmoke = equipment === "gas" && profile.goal === "ahumar";
  if (!verified && (conventionalCheck || gasSmoke)) {
    const method = conventionalCheck ? capabilityLabel(configuration) : "";
    const smoke = gasSmoke ? " Mi manual autoriza el accesorio de ahumado." : "";
    return { kind: "confirmation" as const, label: `${method}${smoke}`.trim(), configuration };
  }

  const kettle = kettleFuelReference(configuration);
  if (kettle?.total != null) return { kind: "briquettes" as const, kettle, configuration };
  const estimate = estimateFuel(configuration);
  if ("reason" in estimate) return { kind: "unsupported" as const, reason: estimate.reason ?? "No hay una estimación para esta configuración.", configuration };
  return { kind: "budget" as const, estimate, initialBriquettes: kettle?.initial, configuration };
}

export function quickFireAlternatives(profile: QuickFireProfile, current: QuickFireEquipment) {
  const ready: QuickFireEquipment[] = [];
  const conditional: QuickFireEquipment[] = [];
  for (const choice of Object.keys(QUICK_FIRE_EQUIPMENT) as QuickFireEquipment[]) {
    if (choice === current) continue;
    // Evaluate each setup without inheriting a previous model's confirmation.
    const { kind } = estimateQuickFire(profile, choice);
    if (kind === "confirmation") conditional.push(choice);
    else if (kind !== "unsupported") ready.push(choice);
  }
  return { ready, conditional };
}
