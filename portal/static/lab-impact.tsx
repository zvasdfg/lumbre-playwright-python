import { ingredients } from "../data/ingredients";
import { minSuggestionGrams } from "./lab-design";
import type { LabSelection } from "./lab-formula";
import { compareLabMixes, sensoryProfile } from "./lab-sensory";
import type { suggestionDose } from "./lab-kitchen";
import "./lab-impact.css";

const number = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
const fmt = (n: number) => number.format(n);

type Props = {
  current: LabSelection;
  next: LabSelection;
  goals: Record<string, number>;
  active: readonly string[];
  dose: ReturnType<typeof suggestionDose>;
};

export default function LabImpact({ current, next, goals, active, dose }: Props) {
  const added = next.ids.find(id => !current.ids.includes(id));
  const change = added ?? current.ids.find(id => !next.ids.includes(id));
  if (!change || next.ids.length < 2) return null;

  // The first selection has no real grams yet. Never compare a tentative
  // 100 g of that ingredient with its share of the first complete batch.
  const diff = compareLabMixes(ingredients, current.amounts, next.amounts);
  const weights = diff
    ? diff.weights.filter(row => row.id !== added && row.delta !== 0)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
      .map(row => ({ name: row.nombre, amount: fmt(row.a) + " → " + fmt(row.b) + " g" }))
    : ingredients.filter(item => next.ids.includes(item.id))
      .map(item => ({ name: item.nombre, amount: fmt(next.amounts[item.id]) + " g" }));

  const profile = diff?.profile ?? sensoryProfile(ingredients.filter(item => next.ids.includes(item.id)), next.amounts)
    .map(row => ({ ...row, a: null, b: row.score }));
  const changes = profile.flatMap(({ axis, label, a, b }) => {
    if (b === null) return [];
    const goal = active.includes(axis) ? goals[axis] : undefined;
    const residual = goal === 0 && b > 0;
    if ((a === b && !residual) || (a === null && b === 0 && goal === undefined)) return [];
    const gain = goal === undefined || a === null ? 0 :
      Math.round(100 * (Math.abs(a - goal) - Math.abs(b - goal)));
    const caption = gain < 0 ? (gain > -10 && !residual ? "Cambio leve" : "Se aleja") : gain > 0 ? (b === goal ? "Meta lograda" : "Se acerca") :
      residual ? "Aún presente" : a === null ? "" : b > a ? "Sube" : "Baja";
    const delta = a === null ? 0 : Math.round((b - a) * 100) / 100;
    const reading = a === null || !delta ? fmt(b) : fmt(a) + " → " + fmt(b) + " (" + (delta > 0 ? "+" : "") + fmt(delta) + ")";
    return [{ axis, label, caption, reading, after: b, gain, residual, goal, magnitude: Math.abs(b - (a ?? 0)) }];
  }).sort((x, y) => Number(y.residual) - Number(x.residual) ||
    Number(y.goal !== undefined) - Number(x.goal !== undefined) || y.magnitude - x.magnitude);

  // Never hide a cost to another goal behind the details disclosure. Free
  // axes have no preferred direction, so describe their largest change
  // without implying it is good or bad.
  const improvement = changes.filter(row => row.gain > 0).sort((a, b) => b.gain - a.gain)[0];
  const visible = new Set([
    improvement,
    ...changes.filter(row => row.gain < 0 || row.residual),
    changes.find(row => row.goal === undefined),
  ].filter(row => row !== undefined));
  for (const row of changes) {
    if (visible.size >= 2) break;
    visible.add(row);
  }
  const lines = weights.map(({ name, amount }) =>
    <div key={name}><span>{name}</span><span>{amount}</span></div>);
  const score = (row: typeof changes[number]) =>
    <div key={row.axis} className={row.gain <= -10 || row.residual ? "impact-caution" : undefined}>
      <span>{row.caption && row.caption + " · "}{row.label}{row.goal !== undefined && " (meta " + fmt(row.goal) + ")"}</span>
      <span className="impact-projection" data-rasgo={row.axis} data-after={row.after}>{row.reading}</span>
    </div>;
  // Keep small redistributions in the full breakdown, not the headline.
  const count = diff ? Math.min(2, diff.weights.filter(row =>
    row.id !== added && Math.abs(row.delta) >= minSuggestionGrams).length) : 2;
  const rest = [...changes.filter(row => !visible.has(row)).map(score), ...lines.slice(count)];
  return <div className="lab-impact" id={"impact-" + change}>
    {dose && <p className={dose.caution ? "impact-dose impact-caution" : "impact-dose"}>{dose.text}</p>}
    <strong>{diff ? "Antes → después · lote de 100 g" : "Así quedaría el primer lote"}</strong>
    <div className="impact-lines">
      {Array.from(visible, score)}
      {lines.slice(0, count)}
    </div>
    {rest.length > 0 && <details>
      <summary>{diff ? "Ver los demás cambios" : "Ver el resto del perfil"}</summary>
      <div className="impact-lines">{rest}</div>
    </details>}
  </div>;
}
