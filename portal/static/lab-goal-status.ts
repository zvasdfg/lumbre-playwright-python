// The displayed scores have two decimals. A target of zero is a request
// for no residual signal, not the usual one-tick tolerance.
export function inGoal(score: number, target: number) {
  return target === 0 ? score === 0 : Math.abs(score - target) <= .100001;
}

export function goalImpact(before: number | null, after: number, goal?: number) {
  const gain = goal === undefined || before === null ? 0 :
    Math.round(100 * (Math.abs(before - goal) - Math.abs(after - goal)));
  const residual = goal === 0 && after > 0;
  const hit = goal !== undefined && inGoal(after, goal);
  const caption = hit ? (before !== null && inGoal(before, goal) ? "Sigue en meta" : "Meta lograda")
    : gain < 0 ? (gain > -10 && !residual ? "Cambio leve" : "Se aleja")
    : residual ? "Aún presente" : gain > 0 ? "Se acerca"
    : before === null ? "" : after > before ? "Sube" : "Baja";
  return { gain, residual, caption, caution: !hit && (gain <= -10 || residual) };
}
