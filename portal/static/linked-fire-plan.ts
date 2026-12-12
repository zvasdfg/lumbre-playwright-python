import { initialConfiguration, type Configuration, type Equipment, type Goal, type FuelType, type Method, type Surface } from "./fire-plan-model.ts";

/** One reference batch. Guest counts and kilogram changes are not time multipliers. */
export type CaseFireProfile = {
  goal: Goal;
  equipment: Equipment;
  fuel: FuelType;
  method: Method;
  tempC: number;
  hours: number;
  surface?: Surface;
};

export type LinkedFireRequest = {
  sequence: number;
  caseId: string;
  label: string;
  guests: number;
  purchaseLabel?: string;
  profile?: CaseFireProfile;
};

export function configurationForCook(request: LinkedFireRequest): Configuration {
  const { profile } = request;
  if (!profile) return { ...initialConfiguration };
  return {
    ...initialConfiguration,
    goal: profile.goal,
    equipment: profile.equipment,
    fuelType: profile.fuel,
    cookingStyle: profile.method,
    temperature: String(profile.tempC),
    durationHours: String(profile.hours),
    temperatureSuggested: false,
    surface: profile.surface ?? "rejilla",
    notes: `${request.label} · ${request.guests} personas${request.purchaseLabel ? ` · compra: ${request.purchaseLabel}` : ""}. Horas de referencia para una tanda. Confirma espacio y ajusta las horas si necesitas cocinar por tandas.`,
  };
}
