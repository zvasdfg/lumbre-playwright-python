import LabLiveRadar from "./lab-live-radar";
import IngredientBalances from "./ingredient-balances";
import { ingredients } from "../data/ingredients";
import { labPreset } from "./lab-presets";
import { tasteAxes, type LabIngredient, type LabIntent } from "./lab-formula";
import { compareLabMixes, describeIntent, sensoryProfile, tastingGuide } from "./lab-sensory";
import "./lab-sensory.css";

const score = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
const grams = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 20 });
const groups = ["Sabores", "Picor y aromas"];

function TraitBar({ value }: { value: number | null }) {
  if (value === null) return <>Sin dato</>;
  return <span className="lab-trait-value">
    <span className="lab-trait-track" aria-hidden="true"><span style={{ width: `${value * 20}%` }} /></span>
    {score.format(value)}
  </span>;
}

export default function LabRadar({ items, amounts, intent }: { items: LabIngredient[]; amounts?: Record<string, number>; intent?: LabIntent }) {
  if (!amounts) return <section className="taste-chart lab-sensory">
    <h3>Perfil por ingredientes</h3>
    <p>Este registro no tiene pesos en gramos. Las gráficas muestran qué puede aportar cada ingrediente, sin suponer proporciones ni convertir cucharaditas a gramos.</p>
    <IngredientBalances profiles={items.map(item => item.perfil_sensorial)} />
    <small>El borde indica que al menos un ingrediente destaca en ese rasgo, no la intensidad de la mezcla.</small>
  </section>;
  const preset = labPreset(intent?.recipeId);
  const baseline = preset && sensoryProfile(ingredients.filter(i => i.id in preset.amounts), preset.amounts);
  const focus = describeIntent(ingredients, amounts, intent);
  const rows = sensoryProfile(items, amounts);
  const tastes = rows.slice(0, tasteAxes.length);
  // A manual formula can have default zeroes without ever using the sliders.
  // An explicitly selected zero, on the other hand, is a meaningful goal.
  const targets = intent?.targets && (intent.priorities?.length || intent.axis || Object.values(intent.targets).some(n => n > 0))
    ? intent.targets : undefined;
  const selected = (axis: string) => !intent?.priorities || intent.priorities.includes(axis);
  return <section className="lab-radar lab-sensory">
    <h4>Perfil sensorial orientativo</h4>
    <p className="lab-sensory-guide">{focus ? <><strong>{focus.summary}</strong> {focus.detail}</> : tastingGuide(rows)}</p>
    <p>{preset
      ? "Base de " + preset.title + " (línea discontinua) y tu mezcla por peso (área roja), de 0 a 5." +
        (targets ? " Los aros son tus objetivos. — indica un objetivo libre." : "")
      : targets
      ? "El área roja muestra tu mezcla por peso y los aros marcan tus objetivos de 0 a 5. — indica que no fijaste una preferencia."
      : "El área roja muestra la intensidad estimada de 0 a 5."} El 5 indica un rasgo intenso en la mezcla seca, no un porcentaje ni una cata del plato.</p>
    <div className="lab-sensory-groups">
      {[tastes, rows.slice(tasteAxes.length)].map((group, i) => <div key={groups[i]}>
        <h5>{groups[i]}</h5>
        <LabLiveRadar rows={targets ? group.map(row => ({ ...row, score: selected(row.axis) ? targets[row.axis] : null })) : group}
          goals={!!targets} original={group} baseline={baseline?.slice(i * tasteAxes.length, (i + 1) * tasteAxes.length)} activeAxis={intent?.axis} group={groups[i]} />
        {targets ? <table className="lab-sheet-goals" data-has-base={!!baseline} aria-label={groups[i] + " de 0 a 5"}>
          <thead><tr><th scope="col">Rasgo</th>{baseline && <th scope="col">Base</th>}<th scope="col">Objetivo</th><th scope="col">Mezcla</th></tr></thead>
          <tbody>{group.map((row, j) => <tr key={row.axis} data-axis={row.axis}>
            <th scope="row">{row.label}</th>
            {baseline && <td>{baseline[i * tasteAxes.length + j].score ?? "—"}</td>}
            <td>{selected(row.axis) ? score.format(targets[row.axis]) : "—"}</td>
            <td>{row.score === null ? "Sin dato" : score.format(row.score)}</td>
          </tr>)}</tbody>
        </table> : <dl>{group.map(row => <div key={row.axis} data-axis={row.axis} className={row.axis === intent?.axis ? "lab-target-trait" : undefined}>
          <dt>{row.label}</dt><dd><TraitBar value={row.score} /></dd>
        </div>)}</dl>}
      </div>)}
    </div>
  </section>;
}

type ComparisonSide = { title: string; amounts: Record<string, number>; heat: string; intent?: LabIntent };

function Difference({ value }: { value: number | null }) {
  if (value === null) return <>Sin dato</>;
  return value === 0 ? <>0</> : <strong>{value > 0 ? "+" : "−"}{grams.format(Math.abs(value))}</strong>;
}

function ComparisonHeader({ label }: { label: string }) {
  return <thead><tr>
    <th scope="col">{label}</th><th scope="col">A</th><th scope="col">B</th><th scope="col">B − A</th>
  </tr></thead>;
}

export function LabComparison({ a, b }: { a: ComparisonSide; b: ComparisonSide }) {
  const comparison = compareLabMixes(ingredients, a.amounts, b.amounts);
  if (!comparison) return <p role="alert">Para comparar, elige dos fichas con ingredientes y gramos completos.</p>;
  const { weights, profile, total, summary } = comparison;
  const changeGroups = [profile.slice(0, tasteAxes.length), profile.slice(tasteAxes.length)]
    .map((rows, i) => ({
      label: groups[i], rows: rows.sort((x, y) => Math.abs(y.delta ?? 0) - Math.abs(x.delta ?? 0)),
    })).sort((x, y) => Math.abs(y.rows[0].delta ?? 0) - Math.abs(x.rows[0].delta ?? 0));
  const goal = changeGroups[0].rows[0];
  return <section className="lab-comparison" aria-label="Diferencias entre A y B">
    <div className="lab-comparison-sides">
      {[a, b].map((side, i) => <div key={i}>
        <strong>{i === 0 ? "A" : "B"} · {side.title}</strong>
        <span>{grams.format(i === 0 ? total.a : total.b)} g · Fuego {side.heat}</span>
      </div>)}
    </div>
    <p className="lab-comparison-summary" role="status">
      {!!goal.delta && goal.a !== null && goal.b !== null && <>{goal.label}: {score.format(goal.a)} → {score.format(goal.b)}/5. </>}
      {summary}
    </p>
    <p>Compara cada rasgo de 0 a 5. El cambio se lee de A a B: + indica que sube y − que baja.</p>
    <div className="lab-comparison-traits">
      {changeGroups.map(({ rows, label }) => <table key={label}>
        <caption>{label}</caption>
        <ComparisonHeader label="Rasgo" />
        <tbody>{rows.map(row => <tr key={row.axis} data-axis={row.axis}>
          <th scope="row">{row.label}</th>
          <td><TraitBar value={row.a} /></td><td><TraitBar value={row.b} /></td>
          <td><Difference value={row.delta} /></td>
        </tr>)}</tbody>
      </table>)}
    </div>
    <p>Estimaciones para la mezcla seca según los gramos y la potencia de los ingredientes. El 5 indica intensidad alta, no un porcentaje. El fuego y la dosis en el plato pueden cambiar lo que percibes.</p>
    <table className="lab-comparison-grams">
      <caption>Ingredientes en gramos</caption>
      <ComparisonHeader label="Ingrediente" />
      <tbody>{weights.map(row => <tr key={row.id} data-ingredient-id={row.id}>
        <th scope="row">{row.nombre}</th>
        <td>{grams.format(row.a)}</td><td>{grams.format(row.b)}</td>
        <td><Difference value={row.delta} /></td>
      </tr>)}</tbody>
      <tfoot><tr>
        <th scope="row">Total (g)</th>
        <td>{grams.format(total.a)}</td><td>{grams.format(total.b)}</td>
        <td><Difference value={total.delta} /></td>
      </tr></tfoot>
    </table>
  </section>;
}
