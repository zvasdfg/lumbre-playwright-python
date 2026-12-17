import { useMemo, useState, type ReactNode } from "react";
import { ingredients, type Ingredient } from "../data/ingredients";
import { excludedIngredient, type BalanceOptions } from "./lab-adjust";
import { tasteAxes, type LabIntent, type LabLevels, type LabPoint, type LabSelection } from "./lab-formula";
import LabLiveRadar from "./lab-live-radar";
import { atLevel, balanceLevel, reachablePeak } from "./lab-levels";
import { sensoryProfile } from "./lab-sensory";
import { LabDialog } from "./lab-tools";
import LabScalePanel from "./lab-scale-panel";
import { toBatch } from "./lab-scale";
import "./lab-adjust.css";

const groups = ["Sabores", "Picor y aromas"];
const number = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
const catalog = new Map(ingredients.map(item => [item.id, item]));
const profile = ({ ids, amounts }: LabSelection) =>
  sensoryProfile(ids.map(id => catalog.get(id)!), amounts);

type Preview = {
  axis: string; target: number; peak: number; pivot: LabPoint; base: LabSelection; result: NonNullable<ReturnType<typeof atLevel>>;
};

export default function LabAdjustPanel({ selection, initial, intent, expanded, showFilters, onApply, onClose, illustration, onDose }: {
  selection: LabSelection; initial: BalanceOptions; intent?: LabIntent; expanded?: boolean; showFilters?: boolean;
  onApply: (next: LabSelection, axis: string | undefined, options: BalanceOptions, levels: LabLevels) => void;
  onDose?: (selection: LabSelection, step?: number) => void;
  illustration?: (item: Ingredient) => ReactNode;
  onClose?: () => void;
}) {
  const starter = !!illustration;
  const [preview, setPreview] = useState<Preview>();
  const [baseline, setBaseline] = useState(selection);
  const [options, setOptions] = useState(initial);
  const [notice, setNotice] = useState("");
  const [dragging, setDragging] = useState<string>();
  const [group, setGroup] = useState(intent?.axis && !tasteAxes.includes(intent.axis) ? 1 : 0);
  const [active, setActive] = useState(intent?.axis);
  const working = preview?.result.next ?? baseline;
  const locked = options.locked ?? {};
  // Calibrate once. Inactive bars must follow their ingredient contribution,
  // not a moving maximum; a newly applied lock changes no grams.
  const [origin] = useState(() => {
    const points: LabLevels = {};
    for (const { axis, score } of profile(selection)) {
      if (score === null) continue;
      const saved = intent?.levels?.[axis];
      const peak = reachablePeak(ingredients, selection, axis, { step: initial.step }) ?? 5;
      points[axis] = saved?.score === score ? saved
        : { score, level: balanceLevel(score, peak, { level: 0, score: 0 })! };
    }
    return points;
  });
  const [meters, setMeters] = useState(origin);
  const raw = useMemo(() => profile(working), [working]);
  const original = profile(selection).map(row => ({ ...row, score: origin[row.axis]?.level ?? null }));
  const rows = raw.map(row => ({ ...row, score: balanceLevel(row.score, 5, meters[row.axis] ?? { score: 0, level: 0 }) }));
  const selected = rows.find(row => row.axis === active);
  const weightedScore = raw.find(row => row.axis === active)?.score;
  const weights = Array.from(new Set([...working.ids, ...selection.ids])).map(id => ({
    id, label: catalog.get(id)!.nombre,
    before: selection.amounts[id] ?? 0, after: working.amounts[id] ?? 0,
  }));
  const changes = weights.filter(item => item.before !== item.after);
  // Explain the latest gesture. The table still compares the complete proposal with the original.
  const edits = preview ? weights.map(row => ({ ...row, before: preview.base.amounts[row.id] ?? 0 }))
    .filter(row => row.before !== row.after) : changes;
  const additions = edits.filter(item => !item.before);
  const removed = edits.filter(item => !item.after);
  const dirty = changes.length > 0;
  const configured = JSON.stringify(options) !== JSON.stringify(initial);
  const suggestion = edits.filter(item => item.after > item.before)
    .sort((a, b) => (b.after - b.before) - (a.after - a.before))[0];
  const limited = preview?.result.limited;
  const label = rows.find(row => row.axis === preview?.axis)?.label;
  const exclusion = limited && preview.target === 0 && preview.result.achieved > 0
    ? preview.axis === "picante" ? "noHeat" : preview.axis === "salado" ? "noSalt" : null
    : null;
  function move(axis: string, target: number, direction = 0) {
    const base = preview?.axis === axis ? preview.base : working;
    const peak = preview?.axis === axis ? preview.peak : reachablePeak(ingredients, base, axis, options);
    if (peak === null) return setNotice("Faltan datos para este ajuste. Revisa la báscula y los ingredientes.");
    if (!peak) return setNotice("Sin aporte posible. Revisa los candados y las restricciones.");
    const start = raw.find(row => row.axis === axis)?.score;
    const level = rows.find(row => row.axis === axis)?.score;
    if (start == null || level == null) return;
    const pivot = preview?.axis === axis ? preview.pivot : { score: start, level };
    let result = atLevel(ingredients, base, axis, target, peak, options, pivot);
    // A keyboard step must not get stuck between two weighable amounts.
    while (direction && result && result.achieved === start && target > 0 && target < 5) {
      target = Math.min(5, Math.max(0, target + direction * .05));
      result = atLevel(ingredients, base, axis, target, peak, options, pivot);
    }
    if (!result) return setNotice("Faltan datos del perfil. Revisa los ingredientes antes de ajustar.");
    setNotice("");
    setActive(axis);
    setMeters({ ...meters, [axis]: { score: result.achieved, level: result.level } });
    setPreview({ axis, base, target, peak, pivot, result });
  }

  function toggleLock(axis: string, score: number) {
    const next = { ...locked };
    if (axis in next) delete next[axis];
    else next[axis] = score;
    setBaseline(working);
    setPreview(undefined);
    setNotice("");
    setOptions({ ...options, locked: next });
  }

  function configure(next: BalanceOptions) {
    // Return to the original ingredients when relaxing an exclusion so that
    // a checked / unchecked filter doesn't silently discard anything.
    const restore = (options.noHeat && !next.noHeat) || (options.noSalt && !next.noSalt);
    const source = restore ? selection : working;
    const ids = source.ids.filter(id => (!next.onlySelected || selection.ids.includes(id)) &&
      !excludedIngredient(catalog.get(id)!, next));
    const amounts = { ...source.amounts };
    if (ids.length < 2 && !next.onlySelected) {
      // Offer an explicit, reviewable mild base if only one ingredient survives.
      const mild = intent?.axis === "herbal" ? ["perejil_seco", "paprika_dulce"] : ["paprika_dulce", "perejil_seco"];
      for (const id of mild) {
        if (ids.length >= 2) break;
        if (!ids.includes(id) && !excludedIngredient(catalog.get(id)!, next)) {
          ids.push(id);
          amounts[id] = id === "paprika_dulce" ? 65 : 35;
        }
      }
    }
    const adjusted = toBatch({ ids, amounts }, next.step);
    if (!adjusted) return setNotice("Quedarían menos de dos ingredientes. Agrega otro compatible o desmarca «Solo mis ingredientes».");
    if (profile(adjusted).some(row => row.axis in locked && row.score !== locked[row.axis])) {
      return setNotice("El cambio alteraría un rasgo fijo. Libera el candado y vuelve a intentarlo.");
    }
    setNotice(restore && dirty ? "Se retomó la mezcla original con los filtros activos."
      : adjusted.ids.some(id => !source.ids.includes(id)) ? "Se propone una base suave para completar el lote. Revisa los ingredientes nuevos."
      : adjusted.ids.some(id => source.amounts[id] !== adjusted.amounts[id]) ? "Se redistribuyeron los 100 g. Revisa los cambios antes de aplicar." : "");
    setBaseline(adjusted);
    setOptions(next);
    setPreview(undefined);
  }

  function reset() {
    setPreview(undefined);
    setBaseline(selection);
    setOptions(initial);
    setMeters(origin);
    setNotice("");
    setDragging(undefined);
    setActive(intent?.axis);
  }

  const recommendation = additions.length
    ? "Añade " + additions.map(item => item.label + " · " + number.format(item.after) + " g").join(", ")
    : removed.length ? "Retira " + removed.map(item => item.label).join(", ")
    : suggestion ? "Ajusta " + suggestion.label + " a " + number.format(suggestion.after) + " g" : null;
  const actions = <>
    {expanded && <span className="mix-glance">{recommendation ?? <>Mueve las barras · Lote de 100 g</>}</span>}
    <button className="action-red action-neutral" type="button" disabled={!preview && !dirty && !configured && !notice} onClick={reset}>Restablecer</button>
    <button className="action-red action-ink" type="button" disabled={!starter && !dirty && !configured}
      onClick={() => {
        const levels: LabLevels = {};
        rows.forEach(({ axis, score: level }, i) => {
          const score = raw[i].score;
          if (score !== null && level !== null) levels[axis] = { score, level };
        });
        onApply(working, preview?.axis ?? active, options, levels);
      }}>{starter ? "Usar esta mezcla" : "Aplicar ajuste"}</button>
  </>;
  const mixer = <section className="lab-radar lab-mixer" aria-label="Mezclador sensorial">
    <div className="mix-intro">
      <span>5 = máximo ajustable, no intensidad absoluta. El candado fija un rasgo.</span>
      <strong>Lote fijo · 100 g</strong>
    </div>
    <div className="mix-settings">
      <LabScalePanel selectedIds={working.ids} options={options} onChange={configure} showFilters={showFilters} />
      <div className="mix-key"><span>Original</span><span>Propuesta</span></div>
    </div>
    {notice && <p className="mix-notice" role="status">{notice}</p>}
    <div className="mix-body">
      <div className="mix-faders">
        <div className="mix-tabs" role="group" aria-label="Rasgos a ajustar">
          {groups.map((name, i) => <button key={name} type="button" aria-pressed={group === i}
            onClick={() => setGroup(i)}>{name}</button>)}
        </div>
        {[rows.slice(0, tasteAxes.length), rows.slice(tasteAxes.length)].map((set, i) =>
          <div key={groups[i]} className="mix-bank" data-current={i === group}>
            <h5>{groups[i]}</h5>
            <div className="mix-plot">
              <LabLiveRadar relative group={groups[i]} rows={set}
                original={original.slice(i * tasteAxes.length, (i + 1) * tasteAxes.length)} activeAxis={active} />
              <div className="mix-reading">{selected?.score != null && weightedScore != null && set.includes(selected)
                ? <>{selected.label} · Nivel {number.format(selected.score)} · Por peso {number.format(weightedScore)}/5</>
                : <>5 = máximo ajustable</>}</div>
            </div>
            {set.map(({ axis, label, score }, j) => {
              const index = j + i * tasteAxes.length;
              const start = original[index].score;
              const weighted = raw[index].score;
              const fixed = axis in locked;
              const excluded = (axis === "salado" && options.noSalt) || (axis === "picante" && options.noHeat);
              const pct = (n: number) => (n * 20) + "%";
              const draggingHere = dragging === axis && preview?.axis === axis;
              const value = draggingHere ? preview.target : score ?? 0;
              return <div className="mix-row" data-axis={axis} key={axis} data-active={active === axis}>
                <span>{label}</span>
                <span className="mix-slider">
                  <span className="mix-rail" aria-hidden="true">
                    <span className="mix-fill" style={{ width: pct(score ?? 0) }} />
                    {start !== null && <span className="mix-start" style={{ left: pct(start) }} />}
                    <span className="mix-thumb" data-dragging={draggingHere} style={{ left: pct(value) }} />
                    <span className="mix-ends"><span>0</span><span>{fixed ? "Fijo" : excluded ? "Excluido" : ""}</span><span>5</span></span>
                  </span>
                  <input type="range" aria-label={label} min={0} max={5} step={0.01} value={value} data-score={weighted ?? undefined}
                    aria-valuetext={score === null ? "Sin dato" : "Nivel " + number.format(score) + " de 5 · Por peso " + number.format(weighted!) + " de 5"}
                    disabled={score === null || fixed || excluded} onFocus={() => setActive(axis)}
                    onPointerDown={() => { setDragging(axis); setActive(axis); }}
                    onPointerUp={() => setDragging(undefined)} onPointerCancel={() => setDragging(undefined)}
                    onLostPointerCapture={() => setDragging(undefined)} onBlur={() => setDragging(undefined)}
                    onChange={event => move(axis, event.currentTarget.valueAsNumber)}
                    onKeyDown={event => {
                      if (!["ArrowUp", "ArrowRight", "ArrowLeft", "ArrowDown"].includes(event.key)) return;
                      event.preventDefault();
                      const sign = event.key === "ArrowUp" || event.key === "ArrowRight" ? 1 : -1;
                      move(axis, Math.max(0, Math.min(5, value + sign * (event.shiftKey ? 0.01 : 0.1))), sign);
                    }} />
                </span>
                <strong>{score === null ? "—" : number.format(score)}</strong>
                <button type="button" className="mix-lock" disabled={score === null || !!excluded}
                  aria-label={(fixed ? "Liberar " : "Fijar ") + label} aria-pressed={fixed}
                  title={(fixed ? "Liberar " : "Fijar ") + label}
                  onClick={() => weighted !== null && toggleLock(axis, weighted)}>
                  <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <rect x="5" y="10" width="14" height="11" rx="2" />
                    <path d={fixed ? "M8 10V7a4 4 0 0 1 8 0v3" : "M8 10V7a4 4 0 0 1 8 0"} />
                    <path d="M12 14v3" />
                  </svg>
                </button>
              </div>;
            })}
          </div>)}
      </div>
      {(starter || expanded || preview || dirty) && <div className="mix-result">
        <div role="status" aria-atomic="true" aria-live={dragging ? "off" : "polite"}>
          {recommendation ? <strong className="mix-advice">{recommendation}</strong>
            : <strong>{limited ? "Sin cambios posibles en esa dirección" : "Ingredientes del lote"}</strong>}
          {recommendation && <strong className="mix-total">Lote fijo · 100 g</strong>}
          {limited && <p className={Math.abs(preview.target - preview.result.level) > .05 || exclusion ? "mix-limit" : undefined}>
            {label}: pediste {number.format(preview.target)}, se alcanzó {number.format(preview.result.level)}. {preview.result.reason}
          </p>}
          {exclusion && <p>Lo aporta: {working.ids.map(id => catalog.get(id)!)
            .filter(item => excludedIngredient(item, { [exclusion]: true })).map(item => item.nombre).join(", ")}.</p>}
        </div>
        {exclusion && <button type="button" className="action-red action-neutral"
          onClick={() => configure({ ...options, [exclusion]: true })}>
          {exclusion === "noHeat" ? "Probar sin picante" : "Probar sin sal"}
        </button>}
        {(starter || expanded || dirty) && <table aria-label="Gramos por ingrediente">
          <thead><tr><th scope="col">Ingrediente</th><th scope="col">Antes</th><th scope="col">Propuesta</th></tr></thead>
          <tbody>{weights.map(({id, label, before, after}) =>
            <tr key={id} data-ingredient-id={id} data-changed={before !== after}>
              <th scope="row"><span className="mix-ingredient">
                {illustration && <span className="lab-guide-art" aria-hidden="true">{illustration(catalog.get(id)!)}</span>}
                <span>{label}{!before && <em> · nuevo</em>}{!after && <em> · retirar</em>}</span>
              </span></th>
              <td>{number.format(before)} g</td><td>{number.format(after)} g</td>
            </tr>)}</tbody>
        </table>}
        <p>1 g = 1 % del lote. No es la dosis para el alimento.</p>
        {starter && <div className="lab-tool-actions mix-inline-actions">
          {actions}
          {onDose && <button className="action-red action-neutral" type="button"
            onClick={() => onDose(working, options.step)}>Calcular dosis</button>}
        </div>}
      </div>}
    </div>
    <p className="mix-scale-note">Ambas gráficas ajustan el mismo lote. El nivel 5 depende de los ingredientes, la báscula y los candados. Las fichas comparan el perfil por peso, no el nivel de ajuste.</p>
  </section>;
  return expanded ? <LabDialog title="Ajustar sabor" onClose={() => { reset(); onClose?.(); }} actions={actions}>
    {mixer}
  </LabDialog> : mixer;
}
