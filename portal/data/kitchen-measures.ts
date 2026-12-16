const eighths = ["", "⅛", "¼", "⅜", "½", "⅝", "¾", "⅞"];
const decimal = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });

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
