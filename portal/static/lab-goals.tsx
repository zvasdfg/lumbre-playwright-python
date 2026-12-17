import { useId, useState, type CSSProperties } from "react";
import { ingredients } from "../data/ingredients";
import { goalRange } from "./lab-design";
import type { BalanceOptions } from "./lab-adjust";
import { type LabSelection, tasteAxes } from "./lab-formula";
import LabLiveRadar from "./lab-live-radar";
import { sensoryProfile } from "./lab-sensory";
import "./lab-goals.css";

type Profile = ReturnType<typeof sensoryProfile>;
type Goals = Record<string, number>;
type Props = {
  goals: Goals; actual: Profile; baseline?: Profile; priorities: string[]; lastAxis?: string;
  selection: LabSelection; options: BalanceOptions;
  suggestion?: { id: string; next: LabSelection };
  onChange: (axis: string, value: number | null) => void;
};

const axes = sensoryProfile([], {});
const groups = [
  { name: "Sabores", axes: axes.slice(0, tasteAxes.length) },
  { name: "Picor y aromas", axes: axes.slice(tasteAxes.length) },
];
const number = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });

export default function LabGoals({ goals, actual, priorities, lastAxis, selection, options, onChange, baseline, suggestion }: Props) {
  const id = useId();
  const [bank, setBank] = useState(0);
  const [active, setActive] = useState<string>();
  const byAxis = new Map(actual.map(row => [row.axis, row]));
  const hasMix = actual.some(row => row.score !== null);

  const blocked = (axis: string) => !!(axis === "salado" && options.noSalt || axis === "picante" && options.noHeat);
  const chosen = (axis: string) => priorities.includes(axis) || blocked(axis);
  const focus = active ?? lastAxis;
  const range = hasMix && focus && chosen(focus)
    ? goalRange(ingredients, selection, focus, goals, { ...options, priorities }) : undefined;
  function preview(axis: string) {
    if (!range || !chosen(axis) || blocked(axis)) return;
    const measured = byAxis.get(axis)?.score;
    if (measured == null || Math.abs(measured - goals[axis]) < .05) return;
    const next = suggestion && sensoryProfile(ingredients.filter(item => suggestion.next.ids.includes(item.id)),
      suggestion.next.amounts).find(row => row.axis === axis)?.score;
    const closer = next != null && Math.abs(next - goals[axis]) < Math.abs(measured - goals[axis]);
    return <strong className="goal-preview">Meta {number.format(goals[axis])} · Mezcla {number.format(measured)}
      {suggestion && next != null && next !== measured &&
        <span> · {closer ? "Con" : "Alternativa con"} {ingredients.find(i => i.id === suggestion.id)?.nombre}: {number.format(next)}
          {!closer && " (no mejora esta meta)"}</span>}
    </strong>;
  }
  function hint(key: string) {
    const label = byAxis.get(key)?.label;
    if (blocked(key)) return "Excluido en Restricciones.";
    if (!chosen(key)) return "Rasgo libre. Mueve la barra para fijar una meta o elige «Evitar» para buscar el mínimo.";
    if (key === "ahumado" && options.noHeat && goals[key] > 0) return "Sin picante se excluyen los chiles y la paprika ahumada. Puedes ahumar durante la cocción.";
    if (!hasMix) return goals[key] === 0 ? "Intentaremos reducirlo. Un cero no excluye ingredientes." : "Elige dos ingredientes para ver el resultado.";
    if (!range) return "Este lote es muy concentrado. Prueba una base suave.";
    const measured = byAxis.get(key)?.score;
    if (measured != null && (measured > range.max || measured < range.min)) {
      return label + ": tu fórmula supera el rango recomendado de " + number.format(range.min) + "–" + number.format(range.max) + ". Al ajustar, se redistribuyen los 100 g.";
    }
    const limits = number.format(range.min) + "–" + number.format(range.max);
    if (baseline && range.max === range.min && goals[key] > range.max) {
      return label + ": estos ingredientes no pueden aportar más. " +
        (options.onlySelected ? "Revisa «Solo mis ingredientes»." : "Revisa las sugerencias o añade otro ingrediente.");
    }
    if (goals[key] > range.max) return label + ": máximo " + number.format(range.max) + "/5 con esta selección. Para subir más, cambia los ingredientes.";
    if (goals[key] === 0 && key === "picante" && range.min > 0) {
      return "Picante: mínimo " + number.format(range.min) + "/5 con esta selección. Para excluir todo el picante, activa «Sin picante» en Restricciones.";
    }
    if (goals[key] < range.min) return label + ": mínimo " + number.format(range.min) + "/5. Para bajarlo, retira un ingrediente que lo aporta.";
    return label + ": rango " + limits + " con estos ingredientes. Los demás objetivos también influyen.";
  }

  return <section className="lab-goals lab-radar" aria-label="Perfil deseado">
    <div className="goal-key">
      {baseline ? <><span>Tu mezcla</span><span className="goal-original">Original</span><span className="goal-target">Objetivo</span></>
        : <><span>Objetivo</span>{hasMix ? <span>Mezcla por peso</span> : <small>Sin mezcla todavía</small>}</>}
    </div>
    <p id={id + "-help"}>Mueve una barra o un eje para fijar una meta de 0 a 5.
      {hasMix && " «Fijar» toma el nivel de tu mezcla."} «Quitar» deja el rasgo libre.
      «Evitar» busca el 0 sin excluir ingredientes. Para excluirlos, usa Restricciones.</p>
    <div className="goal-switch" role="group" aria-label="Elige una gráfica">
      {groups.map(({ name }, i) => <button key={name} type="button" aria-pressed={bank === i}
        aria-controls={id + "-" + i} onClick={() => setBank(i)}>{name}</button>)}
    </div>
    <div className="goal-banks">
      {groups.map(({ name, axes }, i) => {
        // Keep the same axis order on both traces even with an empty or partial catalog.
        const mix = axes.map(row => byAxis.get(row.axis) ?? row);
        const base = baseline?.slice(i * tasteAxes.length, (i + 1) * tasteAxes.length);
        const targets = axes.map(row => ({ ...row, score: blocked(row.axis) ? 0 : chosen(row.axis) ? goals[row.axis] : null }));
        return <div key={name} id={id + "-" + i} className="goal-bank" data-current={i === bank}
          role="group" aria-label={name}>
          <h4>{name}</h4>
          <LabLiveRadar goals group={name} rows={targets} original={mix} baseline={base} activeAxis={focus} blocked={blocked}
            onAdjust={(key, value) => { setActive(key); onChange(key, value); }} />
          <div className="goal-labels" aria-hidden="true">
            <span>Rasgo</span><span>Objetivo</span><span>Mezcla</span>
          </div>
          {targets.map(({ axis, label, score }, index) => {
            const value = mix[index].score;
            const reading = value === null ? "—" : number.format(value);
            const neutral = score === null;
            const disabled = blocked(axis);
            const initial = base?.[index].score;
            // In recipe mode a free slider follows the measured mix. The
            // dashed outline is the original and only a chosen goal is fixed.
            const measured = value == null ? 0 : Math.round(value * 10) / 10;
            const position = score ?? (base ? measured : 0);
            return <div className="goal-control" key={axis} role="group" aria-label={label} data-active={focus === axis}>
              <span className="goal-label">{label}</span>
              <span className="goal-value" data-free={neutral}>{disabled ? "Excluido" : neutral ? "Libre" : number.format(score)}</span>
              <span className="goal-measured" aria-hidden="true">{reading}</span>
              <div className="mix-row" data-axis={axis}>
              <input type="range" min={0} max={5} step={0.1} disabled={disabled} value={position} data-score={value ?? undefined}
                aria-label={label} aria-describedby={id + "-help"}
                aria-valuetext={(disabled ? "Excluido en Restricciones. " : neutral ? "Sin preferencia. " : `Objetivo ${number.format(score)} de 5. `) +
                  (initial == null ? "" : `Original ${number.format(initial)} de 5. `) +
                  (value !== null ? `Mezcla por peso ${reading} de 5.` : hasMix ? "Sin dato." : "Sin mezcla todavía.")}
                style={{ "--goal-fill": position * 20 + "%" } as CSSProperties}
                onFocus={() => setActive(axis)} onPointerDown={() => setActive(axis)}
                onClick={event => {
                  // Native ranges do not dispatch a change when the free thumb
                  // is pressed at its current position, including zero.
                  if (neutral && event.currentTarget.valueAsNumber === position) onChange(axis, position);
                }}
                onChange={event => {
                  setActive(axis);
                  onChange(axis, event.currentTarget.valueAsNumber);
                }} />
              </div>
              {disabled ? <span className="goal-restricted">Restricciones</span> : <>
                {(!neutral || measured > 0) && <button type="button" className="goal-action"
                  aria-label={(neutral ? "Fijar objetivo " : "Quitar objetivo ") + label}
                  onClick={event => {
                    // With no reading, releasing a goal removes this button.
                    // Return keyboard focus to the same axis, not the page.
                    if (!neutral && measured === 0) event.currentTarget.parentElement?.querySelector("input")?.focus();
                    setActive(axis);
                    onChange(axis, neutral ? measured : null);
                  }}>
                  {neutral ? "Fijar" : "Quitar"}
                </button>}
                <button type="button" className="goal-action goal-avoid"
                  aria-label={"Evitar " + label} aria-pressed={score === 0}
                  data-avoid={neutral ? axis : undefined}
                  onClick={() => { setActive(axis); onChange(axis, score === 0 ? null : 0); }}>
                  Evitar
                </button>
              </>}
            </div>;
          })}
          {focus && axes.some(row => row.axis === focus) && <div className="goal-advice" role="status">{preview(focus)}{hint(focus)}</div>}
        </div>;
      })}
    </div>
  </section>;
}
