// Source-linked clarifications shown with both views, including direct links.
const temperatures = "https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures";
const handling = "https://www.foodsafety.gov/keep-food-safe/4-steps-to-food-safety";
const grill = "https://www.mass.gov/info-details/grilling-safety";

export const almanacNotes: Readonly<Record<string, readonly [string, string]>> = {
  "112": ["Nunca descongeles en la mesa. Las 2 horas son un límite fuera del frío, no un tiempo para descongelar. Por encima de 32 °C, el límite es 1 hora.", handling],
  "113": ["Separa crudos y alimentos listos para servir. Lava manos, utensilios y superficies antes de cambiar de tarea.", handling],
  "114": ["Res, cerdo y cordero: 63 °C y 3 minutos de reposo en cortes enteros; 71 °C si son molidos. Pescado: 63 °C. Aves, incluso molidas: 74 °C.", temperatures],
  "115": ["El monóxido de carbono es un gas sin olor ni color. Usa el asador solo al aire libre, nunca en una cochera, aunque esté abierta.", grill],
  "116": ["Sigue el manual de tu equipo. Si huele a gas, no lo enciendas: aléjate y llama al 911 desde un lugar seguro.", grill],
  "117": ["No eches agua sobre grasa encendida. Ante un incendio, aléjate y llama al 911. No intentes mover el asador ni recuperar la comida.", grill],
  "119": ["El yogur también es ácido. Los tiempos orientan sobre textura; marina siempre en refrigeración.", "https://www.fda.gov/food/hfp-constituent-updates/fda-amends-standard-identity-yogurt"],
  "120": ["Mantén la carne en refrigeración, en una charola separada de alimentos listos para comer.", handling],
  "123": ["No enjuagues la carne cruda: las salpicaduras pueden contaminar superficies y otros alimentos.", handling],
  "124": ["Los 110–120 °C corresponden al asador. Para cortes enteros de cerdo, comprueba 63 °C internos y 3 minutos de reposo como mínimo.", temperatures],
  "125": ["Hamburguesas de res: 71 °C internos. Si son de pollo o pavo, 74 °C. Mide en el centro.", temperatures],
  "126": ["Embutidos crudos de res o cerdo: 71 °C internos. Si contienen ave, 74 °C. El tiempo por sí solo no basta.", temperatures],
  "127": ["Comprueba al menos 74 °C en pechuga, muslo y ala, sin tocar hueso. Los 80 °C del muslo son una preferencia de textura.", temperatures],
  "128": ["La forma del camarón no confirma su cocción. Comprueba que la carne esté firme, nacarada y opaca.", temperatures],
  "130": ["El margen de 10 °C señala cuándo pasar al sellado, no cuándo servir. Para cortes enteros de res, alcanza 63 °C y deja reposar 3 minutos.", temperatures],
};
