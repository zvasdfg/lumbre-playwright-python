const eighths = ["", "⅛", "¼", "⅜", "½", "⅝", "¾", "⅞"];
const decimal = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });

// Keep the entered string until the number is complete. A native number field
// can discard a comma before React receives the event, turning 0,25 into 25.
export function parseGramWeight(raw: string) {
  const text = raw.trim();
  return /^(?:\d+(?:[.,]\d{1,2})?|[.,]\d{1,2})$/.test(text) ? Number(text.replace(",", ".")) : NaN;
}

export function hasGramPrecision(grams: number) {
  return Number.isFinite(grams) && Math.round(grams * 100) / 100 === grams;
}

/** Keep familiar fractions where exact; a very small positive dose is never zero. */
export function measure(value: number, singular: string, plural: string) {
  const whole = Math.floor(value);
  const fraction = eighths[(value - whole) * 8];
  const amount = fraction ? (whole ? `${whole} ${fraction}` : fraction)
    : value < 0.01 ? "menos de 0.01" : decimal.format(value);
  return `${amount} ${value <= 1 ? singular : plural}`;
}

export const tbsp = (quantity: number, ingredient: string) =>
  `${measure(quantity, "cucharada", "cucharadas")} de ${ingredient}`;
export const tsp = (quantity: number, ingredient: string) =>
  `${measure(quantity, "cucharadita", "cucharaditas")} de ${ingredient}`;
