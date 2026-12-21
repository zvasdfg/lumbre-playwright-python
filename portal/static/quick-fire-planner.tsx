import { useId, useMemo, useRef, useState } from "react";
import { getQuickCook, QUICK_COOK_GROUPS, QUICK_COOKS } from "../data/quick-cooks";
import { fuelLabels, goalLabels, methodLabels } from "./fire-plan-model";
import FirePlanner from "./fire-planner";
import { availableSummary, formatWeight, needsSeafoodCaution, rawDescription, SEAFOOD_SEASONING_CAUTION, type MeatPlan } from "./meat-portion";
import type { RecipeVariant } from "./recipe-search";
import {
  DEFAULT_QUICK_FIRE_EQUIPMENT, estimateQuickFire, KAMADO_FUEL_SOURCE, OFFSET_STARTUP_SOURCE,
  PORK_RIB_OVEN_PROFILE, PORK_RIB_OVEN_SOURCE, PORK_RIB_OVEN_WINDOW_LABEL, QUICK_FIRE_EQUIPMENT,
  quickFireAlternatives, WEBER_KETTLE_TABLE, type QuickFireEquipment,
} from "./quick-fire-estimate";
import "./quick-fire-planner.css";

export type CookSelection = { id: string; variant?: RecipeVariant };

type Props = {
  selection: CookSelection;
  plan: MeatPlan | null;
  available: boolean;
  cookTime?: string;
  groupNeedsReview?: boolean;
  mix?: { title: string; salted?: boolean };
  onCaseChange: (id: string, variant?: RecipeVariant) => void;
  onOpenMeat: () => void;
  onOpenRecipe: (id: number) => void;
  hasCookPlan: boolean;
  onOpenAdvanced: () => void;
};

const number = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });
const durationLabel = (hours: number) => {
  const minutes = Math.round(hours * 60);
  const whole = Math.floor(minutes / 60);
  return [whole ? `${whole} h` : "", minutes % 60 ? `${minutes % 60} min` : ""].filter(Boolean).join(" ");
};

export default function QuickFirePlanner({ selection, plan, cookTime, available, groupNeedsReview, mix, onCaseChange, onOpenMeat, onOpenRecipe, hasCookPlan, onOpenAdvanced }: Props) {
  const id = useId();
  const equipmentField = useRef<HTMLSelectElement>(null);
  const [initialSelection] = useState(selection);
  const [equipmentChoice, setEquipment] = useState<QuickFireEquipment>();
  const equipment = equipmentChoice ?? DEFAULT_QUICK_FIRE_EQUIPMENT;
  const [linkRequest, setLinkRequest] = useState(0);
  // A setup confirmation belongs to this selection, not a previous visit to the same cut.
  const [confirmed, setConfirmed] = useState<CookSelection>();
  function chooseEquipment(choice: QuickFireEquipment) {
    setEquipment(choice);
    setConfirmed(undefined);
  }
  const preparation = getQuickCook(selection.id);
  const ribOptions = preparation?.id === "costilla-cerdo";
  const ovenVariant = ribOptions && selection.variant === "horno";
  const profile = ovenVariant ? PORK_RIB_OVEN_PROFILE : preparation?.fire;
  const ungated = useMemo(() => profile && estimateQuickFire(profile, equipment), [profile, equipment]);
  const verified = selection === confirmed;
  const result = useMemo(() => profile && ungated?.kind === "confirmation" && verified
    ? estimateQuickFire(profile, equipment, true) : ungated, [profile, equipment, ungated, verified]);
  const alternatives = profile && result?.kind === "unsupported" ? quickFireAlternatives(profile, equipment) : undefined;
  const budgetTime = profile ? durationLabel(profile.hours) : "";
  const cookWindow = ovenVariant ? PORK_RIB_OVEN_WINDOW_LABEL : cookTime ?? budgetTime;
  const hasBudget = result?.kind === "budget" || result?.kind === "briquettes";
  const referenceGrams = preparation?.recipeBatch.rawGrams;
  const sameBatch = plan && plan.rawGrams === referenceGrams && !(plan.mode === "available" && plan.trimmed);
  const biggerBatch = plan && referenceGrams != null && plan.rawGrams > referenceGrams;
  const transfer = result?.kind === "budget" || result?.kind === "briquettes" || result?.kind === "confirmation" ? result.configuration : undefined;

  // The editor remains a blank manual planner on a direct visit. Once a cook
  // is chosen, both the disclosure and the batch link use the same live source.
  const hasSelection = hasCookPlan || selection !== initialSelection || equipmentChoice !== undefined || linkRequest > 0;
  const cookLabel = preparation && preparation.label + (ribOptions ? (ovenVariant ? " al horno" : " ahumado") : "");
  const source = useMemo(() => {
    if (!hasSelection || !cookLabel) return;
    if (transfer) return { configuration: { ...transfer, cookLabel } };
    return { unavailable: `${cookLabel} · ${QUICK_FIRE_EQUIPMENT[equipment].label}` };
  }, [hasSelection, cookLabel, transfer, equipment, linkRequest]);

  return <><div className="quick-fire" data-testid="quick-fire-planner">
    <div className="section-heading quick-fire-heading">
      <div><p className="section-index">02 — PREPARA TU ASADOR</p><h2>Calculador de combustible</h2></div>
      <p>Estima cuánto combustible tener a mano según la preparación y tu equipo.</p>
    </div>
    <div className="quick-fire-grid">
      <div className="quick-fire-controls">
        <label htmlFor={`${id}-prep`}>Preparación</label>
        <select id={`${id}-prep`} value={preparation?.id ?? ""} onChange={event => onCaseChange(event.target.value)}>
          {!preparation && <option value="">Elige qué cocinar</option>}
          {QUICK_COOK_GROUPS.map(group => <optgroup label={group} key={group}>
            {QUICK_COOKS.filter(item => item.group === group).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </optgroup>)}
        </select>
        {ribOptions && <>
          <label htmlFor={`${id}-variant`}>Cómo preparar el costillar</label>
          <select id={`${id}-variant`} value={ovenVariant ? "hornear" : "ahumar"} onChange={event => {
            onCaseChange(selection.id, event.target.value === "hornear" ? "horno" : undefined);
          }}>
            <option value="ahumar">Ahumar</option><option value="hornear">Hornear sin humo</option>
          </select>
        </>}
        <label htmlFor={`${id}-equipment`}>Equipo</label>
        <select id={`${id}-equipment`} ref={equipmentField} value={equipment}
          aria-describedby={alternatives ? `${id}-reason` : undefined}
          onChange={event => chooseEquipment(event.target.value as QuickFireEquipment)}>
          {Object.entries(QUICK_FIRE_EQUIPMENT).map(([value, choice]) => <option key={value} value={value}>{choice.label}</option>)}
        </select>
        {ungated?.kind === "confirmation" && <label className="quick-fire-confirm">
          <input type="checkbox" checked={confirmed === selection} onChange={event => setConfirmed(event.target.checked ? selection : undefined)} />
          <span>{ungated.label}</span>
        </label>}
      </div>
      <div className="quick-fire-output" aria-labelledby={`${id}-estimate`}>
        <h3 id={`${id}-estimate`}>Tu estimación{hasBudget && " por tanda"}</h3>
        {!preparation || !profile || !result ? <p>Elige una preparación para calcular.</p> : <>
          <div aria-live="polite" aria-atomic="true" className="quick-fire-quantity">
            {needsSeafoodCaution(preparation, mix?.salted) && <p><strong>Solo para producto crudo.</strong> {SEAFOOD_SEASONING_CAUTION}</p>}
            {result.kind === "briquettes" ? <>
              <strong>Prepara {result.kettle.total} briquetas</strong>
              <p>{result.kettle.initial} de carga inicial + {result.kettle.additions} para recargas + {result.kettle.reserve} de reserva. Referencia Weber para briquetas de su marca.</p>
            </> : result.kind === "budget" ? <>
              <strong>Prepara aprox. {number.format(result.estimate.total)} {result.estimate.unit}</strong>
              <p>{fuelLabels[result.configuration.fuelType]} · reserva incluida. Es para disponer en la sesión, no la carga que debes encender.</p>
              {result.initialBriquettes != null && <p>Weber indica {result.initialBriquettes} briquetas de su marca como <b>carga inicial</b> en directo; no es el total.</p>}
              {equipment === "offset" && <p>El rango es para leña y no está calibrado. Si arrancas con una base de carbón, sigue la carga indicada para tu modelo; ese arranque no está incluido ni recibe otro presupuesto de cocción.</p>}
            </> : result.kind === "electric" ? <>
              <strong>No necesitas combustible</strong><p>No calculamos el consumo eléctrico.</p>
            </> : <>
              <strong>{result.kind === "confirmation" ? "Confirma el montaje" : "Sin estimación para este equipo"}</strong>
              {result.kind !== "confirmation" && <p id={`${id}-reason`}>{result.reason}</p>}
            </>}
          </div>
          {alternatives && (alternatives.ready.length > 0 || alternatives.conditional.length > 0) && (
            <details className="quick-fire-alternatives">
              <summary>Elegir otro equipo para {goalLabels[profile.goal].toLowerCase()}</summary>
              {[
                { label: "Equipos compatibles", choices: alternatives.ready },
                { label: "Requieren confirmar el montaje", choices: alternatives.conditional },
              ].map(({ label, choices }) => choices.length > 0 && (
                <fieldset key={label}>
                  <legend>{label}</legend>
                  <div>{choices.map(choice => (
                    <button key={choice} type="button" className="action-red action-neutral" onClick={() => {
                      chooseEquipment(choice);
                      window.requestAnimationFrame(() => equipmentField.current?.focus());
                    }}>{QUICK_FIRE_EQUIPMENT[choice].label}</button>
                  ))}</div>
                </fieldset>
              ))}
            </details>
          )}
          <dl className="quick-fire-facts">
            <div><dt>Método</dt><dd>{goalLabels[profile.goal]} · {methodLabels[profile.method]}</dd></div>
            <div><dt>Temperatura del equipo</dt><dd>{profile.tempC} °C</dd></div>
            <div><dt>Cocción orientativa</dt><dd>{cookWindow}</dd>{hasBudget && budgetTime !== cookWindow && <small>Combustible previsto para {budgetTime}.</small>}</div>
          </dl>
          {plan && <p className="quick-fire-note">{plan.mode === "available" ? availableSummary(plan, preparation) :
            <>Compra para {plan.guests} {plan.guests === 1 ? "persona" : "personas"}: {plan.purchaseLabel} {rawDescription(preparation)}{sameBatch ? " (tanda de referencia)" : ""}.</>}</p>}
          {mix && <p className="quick-fire-note" style={{ overflowWrap: "anywhere" }}>Mezcla en tu receta: <strong>{mix.title}</strong></p>}
          {!sameBatch && <p className="quick-fire-note">Tanda de referencia: {formatWeight(preparation.recipeBatch.rawGrams)} {rawDescription(preparation)}.
            {available && plan && <> El tiempo corresponde a la receta base, no se ajusta al peso.</>}
            {biggerBatch && (transfer ? <> Si no cabe {available ? "la carne" : "la compra"} en una tanda, <a href="#planificador-avanzado" onClick={event => {
              event.preventDefault(); setLinkRequest(n => n + 1); onOpenAdvanced();
            }}>ajusta la duración en el planificador avanzado</a>.</> : result.kind === "electric"
              ? " Para cocinar por tandas, revisa la capacidad de tu horno. El planificador avanzado no calcula hornos eléctricos."
              : " Para planear varias tandas, primero verifica un equipo compatible con esta preparación.")}</p>}
          {groupNeedsReview && <p className="quick-fire-note">{available ? "Falta completar el cálculo de porciones." : "El cálculo de compra quedó incompleto."} Esta estimación sigue siendo para la tanda de referencia. <a href="#carne">{available ? "Revisar el peso y la porción" : "Revisar el grupo y la porción"}</a>.</p>}
          {ovenVariant && <p className="quick-fire-note">Referencia para un costillar de 0.9–1.8 kg. Comprueba la temperatura interna y que esté tierno.</p>}
          {(ovenVariant || result.kind === "budget" || result.kind === "briquettes") && <details className="quick-fire-details">
            <summary>Supuestos y fuentes</summary>
            {result.kind === "budget" && <>
              <p>{result.estimate.source} Rango estimado: {number.format(result.estimate.low)}–{number.format(result.estimate.high)} {result.estimate.unit}; incluye {durationLabel(result.estimate.preheat)} de precalentamiento y el presupuesto agrega {number.format(result.estimate.reserve)} {result.estimate.unit} de reserva.</p>
              <p>{result.estimate.assumptions}</p>
              {result.estimate.sourceUrl && <p><a href={result.estimate.sourceUrl} target="_blank" rel="noreferrer">Base del modelo de combustible</a></p>}
            </>}
            {(result.kind === "briquettes" || (result.kind === "budget" && result.initialBriquettes != null)) && <p><a href={WEBER_KETTLE_TABLE} target="_blank" rel="noreferrer">Manual Weber · cargas y recargas</a>. No convertimos piezas a kilos: el peso por briqueta varía.</p>}
            {equipment === "kamado" && <p><a href={KAMADO_FUEL_SOURCE} target="_blank" rel="noreferrer">Kamado Joe · carbón vegetal</a>. La referencia del fabricante es sobre el tipo de combustible, no sobre un consumo garantizado.</p>}
            {equipment === "offset" && <p><a href={OFFSET_STARTUP_SOURCE} target="_blank" rel="noreferrer">Oklahoma Joe’s · arranque de un offset</a>. La base de carbón depende del tamaño de la caja y del método de tu manual; no sumamos otra cocción en carbón.</p>}
            {ovenVariant && <p><a href={PORK_RIB_OVEN_SOURCE} target="_blank" rel="noreferrer">FoodSafety.gov · costillas de cerdo al horno</a>.</p>}
          </details>}
        </>}
      </div>
    </div>
    <div className="quick-fire-actions">
      <button type="button" className="action-red action-paper" onClick={onOpenMeat}>Calcular carne</button>
      {preparation && <button type="button" className="action-red action-inverse" onClick={() => onOpenRecipe(preparation.recipeId)}>Ver receta</button>}
    </div>
  </div>
  <details id="planificador-avanzado" className="advanced-fire-editor">
    <summary>Planificador avanzado</summary>
    <FirePlanner sectionId="fire-plan-editor" source={source} />
  </details></>;
}
