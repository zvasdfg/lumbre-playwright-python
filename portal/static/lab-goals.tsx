import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ingredients } from "../data/ingredients";
import { sliderRange } from "./lab-design";
import { ingredientContributions } from "./ingredient-contributions";
import { excludedIngredient, type BalanceOptions } from "./lab-adjust";
import type { ExclusionPreview, SourceFilter } from "./lab-exclusion";
import { type LabSelection, tasteAxes } from "./lab-formula";
import LabLiveRadar from "./lab-live-radar";
import { crossfade } from "./portal-motion";
import { sensoryProfile } from "./lab-sensory";
import { inGoal } from "./lab-goal-status";
import "./lab-goals.css";

type Profile = ReturnType<typeof sensoryProfile>;
type Goals = Record<string, number>;
type Props = {
  goals: Goals; actual: Profile; baseline?: Profile; priorities: string[]; lastAxis?: string;
  focusRequest?: { axis: string };
  selection: LabSelection; options: BalanceOptions;
  suggestions: { id: string; next: LabSelection }[];
  onChange: (axis: string, value: number | null) => void;
  onExclude: (axis: "salado" | "picante", enabled: boolean) => void;
  previewExclusion: (key: SourceFilter) => ExclusionPreview | undefined;
  onHeatSource: (source: BalanceOptions["heatSource"]) => void;
  onCitrusSource: (source: BalanceOptions["citrusSource"]) => void;
};

const axes = sensoryProfile([], {});
const groups = [
  { name: "Sabores", axes: axes.slice(0, tasteAxes.length) },
  { name: "Picor y aromas", axes: axes.slice(tasteAxes.length) },
];
const number = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
const thumbRadius = 10;
const citrusChoices = [["naranja", "Naranja"], ["limon", "Limón"], ["mandarina", "Mandarina"]] as const;

export default function LabGoals({ goals, actual, priorities, lastAxis, selection, options, onChange, onExclude, previewExclusion, onHeatSource, onCitrusSource, baseline, suggestions, focusRequest }: Props) {
  const id = useId();
  const [bank, setBank] = useState(0);
  const [active, setActive] = useState<string>();
  const [view, setView] = useState<"weight" | "contributions">();
  const banks = useRef<HTMLDivElement>(null);
  // On narrow screens the pending target may be in the hidden radar.
  // Reveal its bank before focusing, without changing a single target.
  useLayoutEffect(() => {
    if (!focusRequest) return;
    const index = groups.findIndex(g => g.axes.some(a => a.axis === focusRequest.axis));
    if (index === -1) return;
    setBank(index);
    setView("weight");
    const frame = requestAnimationFrame(() => {
      const input = banks.current?.querySelector<HTMLInputElement>('[data-axis="' + focusRequest.axis + '"] input');
      input?.focus({ preventScroll: true });
      input?.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusRequest]);
  const thumbTap = useRef<{ pointer: number; axis: string; x: number; y: number; target: number } | null>(null);
  // Releasing an exclusion removes its button. Keep keyboard users on that axis.
  const released = useRef<HTMLInputElement | null>(null);
  useLayoutEffect(() => {
    released.current?.focus({ preventScroll: true });
    released.current = null;
  }, [options.noSalt, options.noHeat]);
  const weighted = view ? view === "weight" : priorities.length > 0;
  const byAxis = new Map(actual.map(row => [row.axis, row]));
  const hasMix = actual.some(row => row.score !== null);
  const contributions = hasMix && !weighted ? ingredientContributions(
    ingredients.filter(item => selection.amounts[item.id] > 0).map(item => item.perfil_sensorial)) : undefined;

  const blocked = (axis: string) => !!(axis === "salado" && options.noSalt || axis === "picante" && options.noHeat);
  const chosen = (axis: string) => priorities.includes(axis) || blocked(axis);
  const focus = active ?? lastAxis;
  const ranges = new Map(hasMix ? axes.map(({ axis }) =>
    [axis, sliderRange(ingredients, selection, axis, goals, { ...options, priorities })]) : []);
  const range = focus ? ranges.get(focus) : undefined;
  function adjust(axis: string, value: number | null) {
    setActive(axis);
    setView("weight");
    onChange(axis, value);
  }
  function preview(axis: string) {
    if (!chosen(axis) || blocked(axis)) return;
    const measured = byAxis.get(axis)?.score;
    if (measured == null || inGoal(measured, goals[axis])) return;
    const best = suggestions.flatMap(({ id, next }) => {
      const score = sensoryProfile(ingredients.filter(item => next.ids.includes(item.id)),
        next.amounts).find(row => row.axis === axis)?.score;
      if (score == null || score === measured) return [];
      return [{ id, score, gain: Math.abs(measured - goals[axis]) - Math.abs(score - goals[axis]) }];
    }).sort((a, b) => b.gain - a.gain)[0];
    return <strong className="goal-preview">Meta {number.format(goals[axis])} · Mezcla {number.format(measured)}
      {best && <span> · Con {ingredients.find(i => i.id === best.id)?.nombre}: {number.format(best.score)}
        {best.gain <= 0 && " (no mejora esta meta)"}</span>}
    </strong>;
  }
  function hint(key: string) {
    const label = byAxis.get(key)?.label;
    if (blocked(key)) return "Excluido en Restricciones.";
    if (!chosen(key)) return "Rasgo libre. Mueve la barra para fijar una meta. «Mínimo» reduce el rasgo sin excluir ingredientes.";
    if (key === "ahumado" && options.noHeat && goals[key] > 0) return "«Sin picante» excluye lo que aporta picor. Para dar humo sin picante, puedes ahumar durante la cocción.";
    if (!hasMix) return goals[key] === 0 ? "Intentaremos reducirlo. Un cero no excluye ingredientes." : "Elige dos ingredientes para ver el resultado.";
    if (!range) return "Este lote es muy concentrado. Prueba una base suave.";
    const measured = byAxis.get(key)?.score;
    if (measured != null && inGoal(measured, goals[key])) {
      return label + ": en meta (" + number.format(measured) + "/5). " +
        (goals[key] === 0 ? "Sin aporte estimado." : "Margen de 0.1 sobre 5.");
    }
    if (measured != null && (measured > range.max || measured < range.min)) {
      return label + ": tu fórmula supera el rango recomendado de " + number.format(range.min) + "–" + number.format(range.max) + ". Al ajustar, se redistribuyen los 100 g.";
    }
    const limits = number.format(range.min) + "–" + number.format(range.max);
    if (baseline && range.max === range.min && goals[key] > range.max) {
      return label + ": estos ingredientes no pueden aportar más. " +
        (options.onlySelected ? "Revisa «Solo mis ingredientes»." : suggestions.length
          ? "Revisa las sugerencias o añade otro ingrediente." : "Para subir más, cambia los ingredientes.");
    }
    if (goals[key] > range.max) return label + ": máximo individual " + number.format(range.max) + "/5 con esta selección. Para subir más, cambia los ingredientes.";
    if (goals[key] === 0 && (key === "picante" || key === "salado") && range.min > 0) {
      return label + ": mínimo " + number.format(range.min) + "/5 con esta selección. Para llegar a cero, usa «Excluir fuentes» junto a la barra.";
    }
    if (goals[key] < range.min) return label + ": mínimo " + number.format(range.min) + "/5 con estos ingredientes. " +
      (suggestions.length ? "Revisa los cambios propuestos." : "Para bajarlo, cambia algún ingrediente que lo aporta.");
    return label + ": rango individual " + limits + ". Las demás metas también influyen.";
  }

  return <section className="lab-goals lab-radar" aria-label="Perfil deseado"
    style={{ "--thumb-radius": thumbRadius + "px" } as CSSProperties}>
    {hasMix && <div className="goal-mode" role="group" aria-label="Lectura de las gráficas">
      <button type="button" aria-pressed={!weighted} onClick={() => crossfade("goals", () => setView("contributions"), !weighted)}>Por ingrediente</button>
      <button type="button" aria-pressed={weighted} onClick={() => crossfade("goals", () => setView("weight"), weighted)}>Por peso</button>
    </div>}
    <div className="goal-key" aria-live="polite" aria-atomic="true">
      {contributions ? <span>Aporte por ingrediente</span> : hasMix ? <>
        <span>Mezcla<small className="sr-only"> por peso</small></span>
        {baseline && <span className="goal-original">Original</span>}
        <span className="goal-target">Objetivo</span></> : <><span>Objetivo</span><small>Sin mezcla todavía</small></>}
    </div>
    <p id={id + "-help"}>{hasMix
      ? "«Por ingrediente»: el borde indica que un ingrediente destaca. «Por peso»: 5 indica intensidad alta en seco. ▲ = máximo individual."
      : "Mueve una barra o un eje para fijar tu objetivo: de 0 (minimizar) a 5 (intenso en la mezcla seca)."}</p>
    <span className="sr-only" id={id + "-minimize"}>Minimizar fija la meta en cero sin excluir ingredientes. Puede quedar un aporte residual.</span>
    <div className="goal-switch" role="group" aria-label="Elige una gráfica">
      {groups.map(({ name }, i) => <button key={name} type="button" aria-pressed={bank === i}
        aria-controls={id + "-" + i} onClick={() => crossfade("goals", () => setBank(i), i === bank)}>{name}</button>)}
    </div>
    <div className="goal-banks" ref={banks}>
      {groups.map(({ name, axes }, i) => {
        // Keep the same axis order on both traces even with an empty or partial catalog.
        const mix = axes.map(row => byAxis.get(row.axis) ?? row);
        const base = baseline?.slice(i * tasteAxes.length, (i + 1) * tasteAxes.length);
        const targets = axes.map(row => ({ ...row, score: blocked(row.axis) ? 0 : chosen(row.axis) ? goals[row.axis] : null }));
        return <div key={name} id={id + "-" + i} className="goal-bank" data-current={i === bank}
          role="group" aria-label={name}>
          <h4>{name}</h4>
          <LabLiveRadar goals group={name} rows={targets} original={mix} baseline={base} activeAxis={focus} blocked={blocked}
            contributions={contributions?.[i].rows}
            onAdjust={adjust} />
          <div className="goal-labels" aria-hidden="true">
            <span>Rasgo</span><span>Objetivo</span><span>Mezcla</span>
          </div>
          {targets.map(({ axis, label, score }, index) => {
            const value = mix[index].score;
            const reading = value === null ? "—" : number.format(value);
            const neutral = score === null;
            const disabled = blocked(axis);
            const restriction = score === 0 && (axis === "salado" || axis === "picante") ? axis : null;
            const source = axis === "salado" ? "sal" : "picante";
            const affected = restriction && !disabled ? ingredients.filter(item =>
              selection.ids.includes(item.id) && excludedIngredient(item, { noSalt: axis === "salado", noHeat: axis === "picante" })) : [];
            const plan = restriction && !disabled ? previewExclusion(axis === "salado" ? "noSalt" : "noHeat") : undefined;
            const initial = base?.[index].score;
            const max = ranges.get(axis)?.max;
            const min = ranges.get(axis)?.min;
            // In recipe mode a free slider follows the measured mix. The
            // dashed outline is the original and only a chosen goal is fixed.
            const measured = value == null ? 0 : Math.round(value * 10) / 10;
            const position = score ?? (base ? measured : 0);
            return <div className="goal-control" key={axis} role="group" aria-label={label} data-active={focus === axis}>
              <div className="goal-name"><span className="goal-label">{label}</span>
                {max != null && <span className="goal-reach" data-max={max} id={id + axis}>
                  {min != null && score != null && score < min ? "Mín. " + number.format(min) : "Máx. " + number.format(max)}
                  <span className="sr-only"> para este rasgo por separado</span></span>}
              </div>
              <span className="goal-value" data-free={neutral}>{disabled ? "Excluido" : neutral ? "Libre" : number.format(score)}</span>
              <span className="goal-measured" aria-hidden="true">{reading}</span>
              <div className="mix-row" data-axis={axis}>
              <input type="range" min={0} max={5} step={0.1} disabled={disabled} value={position} data-score={value ?? undefined}
                aria-label={label} aria-describedby={id + "-help" + (max == null ? "" : " " + id + axis)}
                aria-valuetext={(disabled ? "Excluido en Restricciones. " : neutral ? "Sin preferencia. " : `Objetivo ${number.format(score)} de 5. `) +
                  (initial == null ? "" : `Original ${number.format(initial)} de 5. `) +
                  (value !== null ? `Mezcla por peso ${reading} de 5.` : hasMix ? "Sin dato." : "Sin mezcla todavía.")}
                style={{ "--goal-fill": position * 20 + "%" } as CSSProperties}
                onFocus={() => setActive(axis)}
                onKeyDown={event => {
                  // Home/End at an existing endpoint does not fire a native change.
                  if (neutral && ((event.key === "Home" && position === 0) ||
                      (event.key === "End" && position === 5))) {
                    event.preventDefault();
                    adjust(axis, position);
                  }
                }}
                onPointerDown={event => {
                  setActive(axis);
                  if (!event.isPrimary || event.button !== 0) return;
                  // Native ranges treat a press anywhere on the thumb as a drag
                  // anchor. A stationary press should still select the tenth
                  // under the pointer, not retain the thumb's previous value.
                  const box = event.currentTarget.getBoundingClientRect();
                  const travel = box.width - thumbRadius * 2;
                  const x = event.clientX - box.left - thumbRadius;
                  const onThumb = travel > 0 && Math.abs(x - position * travel / 5) <= thumbRadius;
                  thumbTap.current = onThumb ? { pointer: event.pointerId, axis, x: event.clientX, y: event.clientY,
                    target: Math.max(0, Math.min(50, Math.round(50 * x / travel))) / 10 } : null;
                }}
                onPointerMove={event => {
                  const tap = thumbTap.current;
                  if (tap?.pointer === event.pointerId && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 3)
                    thumbTap.current = null;
                }}
                onPointerCancel={() => { thumbTap.current = null; }}
                onPointerUp={event => {
                  const tap = thumbTap.current;
                  if (tap?.pointer !== event.pointerId || tap.axis !== axis) return;
                  thumbTap.current = null;
                  if (neutral || tap.target !== position) adjust(axis, tap.target);
                }}
                onClick={event => {
                  // Native ranges do not dispatch a change when the free thumb
                  // is pressed at its current position, including zero.
                  if (neutral && event.currentTarget.valueAsNumber === position) adjust(axis, position);
                }}
                onChange={event => {
                  thumbTap.current = null;
                  adjust(axis, event.currentTarget.valueAsNumber);
                }} />
                {max != null && <span className="goal-tick" aria-hidden="true"
                  style={{ "--max": max * 20 + "%" } as CSSProperties} />}
              </div>
              {disabled ? <span className="goal-restricted">Sin {source}</span> : <>
                {(!neutral || measured > 0) && <button type="button" className="goal-action"
                  aria-label={(neutral ? "Fijar objetivo " : "Quitar objetivo ") + label}
                  onClick={event => {
                    // With no reading, releasing a goal removes this button.
                    // Return keyboard focus to the same axis, not the page.
                    if (!neutral && measured === 0) event.currentTarget.parentElement?.querySelector("input")?.focus();
                    adjust(axis, neutral ? measured : null);
                  }}>
                  {neutral ? "Fijar" : "Quitar"}
                </button>}
                <button type="button" className="goal-action goal-avoid"
                  aria-label={"Mínimo " + label} aria-pressed={score === 0}
                  aria-describedby={id + "-minimize"}
                  data-avoid={neutral ? axis : undefined}
                  onClick={() => adjust(axis, score === 0 ? null : 0)}>
                  Mínimo
                </button>
              </>}
              {axis === "picante" && score != null && score > 0 && !options.onlySelected && <div className="goal-source">
                <label>Preferencia de picor
                  <select value={options.heatSource ?? ""} aria-describedby={id + "-source"}
                    onChange={event => onHeatSource(event.target.value === "chile" ? "chile" :
                      event.target.value === "pimienta" ? "pimienta" : undefined)}>
                    <option value="">Indistinto</option>
                    <option value="chile">Chile</option>
                    <option value="pimienta">Pimienta</option>
                  </select>
                </label>
                <span id={id + "-source"}>Orienta las propuestas. No excluye ni cambia ingredientes por sí sola.</span>
              </div>}
              {axis === "citrico" && score != null && score > 0 && !options.onlySelected && <div className="goal-source">
                <label>Preferencia de cítrico
                  <select value={options.citrusSource ?? ""} aria-describedby={id + "-citrus"}
                    onChange={event => onCitrusSource(citrusChoices.find(([key]) => key === event.target.value)?.[0])}>
                    <option value="">Indistinta</option>
                    {citrusChoices.map(([key, title]) => {
                      const excluded = options.banned?.includes("cascara_" + key);
                      return <option key={key} value={key} disabled={excluded}>{title}{excluded ? " (excluido)" : ""}</option>;
                    })}
                  </select>
                </label>
                <span id={id + "-citrus"}>{options.citrusSource && options.banned?.includes("cascara_" + options.citrusSource)
                  ? "La cáscara elegida está excluida. Elige otra o revisa Restricciones."
                  : "Orienta el aroma, no la acidez. No cambia tu lote sin confirmación."}</span>
              </div>}
              {restriction && <div className="goal-exclusion">
                <div id={id + axis + "-effect"}>
                  {disabled ? "Permitir estas fuentes no restaura los ingredientes retirados." : <>
                    <strong>Mínimo con tu mezcla:</strong> conserva los ingredientes.
                    {value != null && <> {value > 0 ? "Queda " + reading + "/5." : "Sin aporte estimado."}</>}
                    <span><strong>Sin fuentes de {source}:</strong> las retira del lote y bloquea su uso.</span>
                    {affected.length > 0 && <span>Al excluir quitarás: {affected.map(item => item.nombre).join(", ")}.</span>}
                    {plan && <span>{plan.detail}</span>}
                  </>}
                </div>
                {plan?.comparisonDetail && <div className="design-exclusion">
                  <span>{plan.comparisonDetail}</span>
                  <button type="button" className="goal-action" onClick={plan.compare}>Comparar otra base sin {source}</button>
                </div>}
                <button type="button" className="goal-action" aria-describedby={id + axis + "-effect"}
                  onClick={event => {
                    if (disabled) released.current = event.currentTarget.closest(".goal-control")?.querySelector("input") ?? null;
                    setActive(axis);
                    if (plan) plan.apply();
                    else onExclude(restriction, !disabled);
                  }}>{disabled ? "Permitir" : "Excluir"} fuentes de {source}</button>
                {!plan?.comparisonDetail && plan?.compare && <button type="button" className="goal-action" onClick={plan.compare}>
                  Comparar otra base sin {source}</button>}
              </div>}
            </div>;
          })}
          {focus && axes.some(row => row.axis === focus) && <div className="goal-advice" role="status">{preview(focus)}{hint(focus)}</div>}
        </div>;
      })}
    </div>
    <details className="goal-help">
      <summary>Cómo leer y ajustar las barras</summary>
      <p>«Por ingrediente» muestra si algún ingrediente destaca (borde) o aporta una nota secundaria (mitad).
        Al ajustar una barra o un eje, pasas a «Por peso»: los aros son tus metas y el área roja es la mezcla estimada.</p>
      <p>El 5 es una referencia de intensidad en seco, no un porcentaje ni una cata. Importan los gramos y la potencia
        de cada ingrediente. Un rasgo puede saturarse: duplicar los gramos no duplica su intensidad.
        Algunos sabores pueden atenuar otros.</p>
      <p>Varios rasgos pueden llegar a 5 a la vez, pero comparten los mismos 100 g.
        El máximo de cada uno se estima por separado con los ingredientes elegidos.</p>
      <p>«Fijar» toma el nivel de la mezcla como objetivo. «Quitar» deja el rasgo libre.
        «Mínimo» fija la meta en 0 para minimizar el rasgo. Puede quedar algo de intensidad.
        En Salado y Picante, «Excluir fuentes» también retira los ingredientes que lo aportan y bloquea su uso.</p>
    </details>
  </section>;
}
