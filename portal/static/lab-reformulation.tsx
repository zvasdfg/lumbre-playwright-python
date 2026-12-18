import { useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import { ingredients } from "../data/ingredients";
import type { LabSelection } from "./lab-formula";
import { reformulate } from "./lab-alternatives";
import { compareExclusion, type SourceFilter } from "./lab-exclusion";
import { sensoryProfile } from "./lab-sensory";
import { suggestionDose, type KitchenTrial } from "./lab-kitchen";

export type ComparisonHandle = { compare: (key?: SourceFilter) => void };
type Props = {
  ref?: Ref<ComparisonHandle>;
  selection: LabSelection;
  goals: Record<string, number>;
  options: Parameters<typeof reformulate>[3];
  recommended?: ReturnType<typeof reformulate>;
  trial?: KitchenTrial;
  accept: (next: LabSelection, doseText?: string, filter?: SourceFilter) => void;
};

const grams = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
const names = new Map(ingredients.map(i => [i.id, i.nombre]));

export default function LabReformulation({ ref, selection, goals, options, recommended, trial, accept }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [filter, setFilter] = useState<SourceFilter>();
  const [preview, setPreview] = useState<ReturnType<typeof reformulate> | null>(null);
  useImperativeHandle(ref, () => ({
    compare(key) {
      setFilter(key);
      setPreview(key ? compareExclusion(ingredients, selection, goals, options, key)
        : recommended ?? reformulate(ingredients, selection, goals, options));
      trigger.current?.focus({ preventScroll: true });
      trigger.current?.scrollIntoView({ block: "start", behavior: "instant" });
    },
  }));
  const without = filter === "noSalt" ? "sin sal" : "sin picante";
  const dose = preview && suggestionDose(selection, preview.next, ingredients, trial, options.food, options.step ?? 1,
    options.recipeId, options.priorities);
  const current = sensoryProfile(ingredients.filter(i => selection.ids.includes(i.id)), selection.amounts);
  const changes = preview && [...new Set([...selection.ids, ...preview.next.ids])];
  return <div className="design-reformulate">
    {!recommended && <p>{options.recipeId && "¿La receta te limita? "}Compara otra combinación con tus metas y restricciones.</p>}
    <button ref={trigger} type="button" className="action-red action-neutral" aria-controls={id} aria-expanded={preview !== null}
      onClick={() => {
        setFilter(undefined);
        setPreview(preview === null ? recommended ?? reformulate(ingredients, selection, goals, options) : null);
      }}>
      {preview === null ? "Comparar desde cero" : "Cerrar comparación"}
    </button>
    <div id={id} aria-live="polite">
      {preview === undefined && <p>{filter ? "No encontramos una base " + without + " mejor que excluir las fuentes directamente."
        : "No encontramos una alternativa que mejore el conjunto de metas."} Tu mezcla sigue igual.</p>}
      {preview && <>
        <h4>Otra fórmula{filter && " " + without} · 100 g</h4>
        <p>Metas en rango: {preview.hits} de {options.priorities.length}. La estimación no sustituye una prueba en cocina.</p>
        <table aria-label="Comparación de metas">
          <thead><tr><th>Rasgo</th><th>Meta</th><th>Actual</th><th>Nueva</th></tr></thead>
          <tbody>{current.filter(row => options.priorities.includes(row.axis)).map(({ axis, label, score }) => {
            const after = preview.scores[axis];
            const distance = Math.abs(after - goals[axis]);
            const worse = distance > (goals[axis] === 0 ? 0 : .100001) &&
              distance > Math.abs((score ?? 0) - goals[axis]) + 1e-8;
            return <tr key={axis} data-compare-axis={axis}><th scope="row">{label}{worse && <small>Se aleja</small>}</th>
              <td>{goals[axis]}</td><td>{score}</td><td>{after}</td></tr>;
          })}</tbody>
        </table>
        <table aria-label="Ingredientes antes y después">
          <thead><tr><th>Ingrediente</th><th>Actual</th><th>Nueva</th></tr></thead>
          <tbody>{changes?.map(key => <tr key={key} data-compare-id={key}>
            <th scope="row">{names.get(key)}</th><td>{grams.format(selection.amounts[key] ?? 0)} g</td>
            <td data-compare-grams={preview.next.amounts[key] ?? 0}>{grams.format(preview.next.amounts[key] ?? 0)} g</td>
          </tr>)}</tbody>
        </table>
        {preview.review.caution && <p className="design-warning">{preview.review.caution}</p>}
        {dose && <p className={dose.caution ? "design-warning" : undefined}>{dose.text}</p>}
        <p>Al aplicar se reemplaza el lote.{options.recipeId && " Se libera la base y se conserva el vínculo con la receta."}
          {filter && " También se activa la restricción «" + without + "»."} Puedes deshacer.</p>
        <button type="button" className="action-red action-ink" onClick={() => accept(preview.next, dose?.text, filter)}>
          {filter ? "Usar fórmula " + without : "Usar esta reformulación"}</button>
      </>}
    </div>
  </div>;
}
