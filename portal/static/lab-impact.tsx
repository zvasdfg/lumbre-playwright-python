import { ingredients } from "../data/ingredients";
import type { LabSelection } from "./lab-formula";
import { compareLabMixes, sensoryProfile } from "./lab-sensory";
import "./lab-impact.css";

const number = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
const fmt = (n: number) => number.format(n);

type Props = {
  current: LabSelection;
  next: LabSelection;
  goals: Record<string, number>;
  active: readonly string[];
};

export default function LabImpact({ current, next, goals, active }: Props) {
  const added = next.ids.find(id => !current.ids.includes(id));
  if (!added || next.ids.length < 2) return null;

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
    const caption = gain < 0 ? "Se aleja" : gain > 0 ? "Se acerca" : "";
    const reading = a === null || a === b ? fmt(b) : fmt(a) + " → " + fmt(b);
    return [{ axis, label, caption, reading, gain, residual, goal, magnitude: Math.abs(b - (a ?? 0)) }];
  }).sort((x, y) => Number(y.residual) - Number(x.residual) ||
    Number(y.goal !== undefined) - Number(x.goal !== undefined) || y.magnitude - x.magnitude);

  // Give a trade-off a visible place even when a larger gain would hide it.
  const first = changes.find(row => row.gain < 0) ?? changes[0];
  const second = changes.find(row => row !== first && row.gain > 0) ??
    changes.find(row => row !== first);
  const lines = weights.map(({ name, amount }) =>
    <div key={name}><span>{name}</span><span>{amount}</span></div>);
  const scores = changes.map(row =>
    <div key={row.axis} className={row.gain < 0 || row.residual ? "impact-caution" : undefined}>
      <span>{row.caption && row.caption + " · "}{row.label}{row.goal !== undefined && " (meta " + fmt(row.goal) + ")"}</span>
      <span>{row.reading}</span>
    </div>);
  const visible = (index: number) => changes[index] === first || changes[index] === second;
  const count = 3;
  const rest = [...lines.slice(count), ...scores.filter((_, index) => !visible(index))];
  return <div className="lab-impact" id={"impact-" + added}>
    <div className="impact-lines">
      {lines.slice(0, count)}
      {scores.filter((_, index) => visible(index))}
    </div>
    {rest.length > 0 && <details>
      <summary>{diff ? "Ver los demás cambios" : "Ver el resto del perfil"}</summary>
      <div className="impact-lines">{rest}</div>
    </details>}
  </div>;
}
