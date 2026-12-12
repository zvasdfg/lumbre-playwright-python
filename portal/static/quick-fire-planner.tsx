import { useId, useState } from "react";
import { getQuickCook, QUICK_COOK_GROUPS, QUICK_COOKS } from "../data/quick-cooks";
import { fuelLabels, goalLabels, methodLabels, type Configuration } from "./fire-plan-model";
import { formatWeight } from "./meat-portion";
import {
  DEFAULT_QUICK_FIRE_EQUIPMENT, estimateQuickFire, KAMADO_FUEL_SOURCE, OFFSET_STARTUP_SOURCE,
  PORK_RIB_OVEN_PROFILE, PORK_RIB_OVEN_SOURCE, PORK_RIB_OVEN_WINDOW_LABEL, QUICK_FIRE_EQUIPMENT,
  WEBER_KETTLE_TABLE, type QuickFireEquipment,
} from "./quick-fire-estimate";
import "./quick-fire-planner.css";

type Props = {
  caseId: string;
  guests: number;
  cookTime?: string;
  purchaseRawGrams?: number;
  groupNeedsReview?: boolean;
  ovenRequest?: number;
  onCaseChange: (id: string) => void;
  onOpenMeat: () => void;
  onOpenRecipe: (id: number, variant?: "horno") => void;
  onOpenAdvanced: (configuration: Configuration) => void;
};

const number = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });
const durationLabel = (hours: number) => {
  const minutes = Math.round(hours * 60);
  const whole = Math.floor(minutes / 60);
  return [whole ? `${whole} h` : "", minutes % 60 ? `${minutes % 60} min` : ""].filter(Boolean).join(" ");
};

export default function QuickFirePlanner({ caseId, guests, cookTime, purchaseRawGrams, groupNeedsReview, ovenRequest, onCaseChange, onOpenMeat, onOpenRecipe, onOpenAdvanced }: Props) {
  const id = useId();
  const [equipment, setEquipment] = useState<QuickFireEquipment>(DEFAULT_QUICK_FIRE_EQUIPMENT);
  const [ribChoice, setRibChoice] = useState({ oven: false, request: ovenRequest });
  const [confirmed, setConfirmed] = useState("");
  const preparation = getQuickCook(caseId);
  const ribOptions = preparation?.id === "costilla-cerdo";
  // A new request comes from an explicitly opened oven recipe, not an equipment choice.
  const ovenVariant = ribOptions && (ribChoice.request === ovenRequest ? ribChoice.oven : ovenRequest !== undefined);
  const profile = ovenVariant ? PORK_RIB_OVEN_PROFILE : preparation?.fire;
  const key = `${caseId}:${equipment}:${ovenVariant ? "hornear" : "base"}`;
  const ungated = profile ? estimateQuickFire(profile, equipment) : undefined;
  const result = profile && ungated?.kind === "confirmation" && key === confirmed
    ? estimateQuickFire(profile, equipment, true) : ungated;
  const budgetTime = profile ? durationLabel(profile.hours) : "";
  const cookWindow = ovenVariant ? PORK_RIB_OVEN_WINDOW_LABEL : cookTime ?? budgetTime;
  const hasBudget = result?.kind === "budget" || result?.kind === "briquettes";
  const referenceGrams = preparation?.recipeBatch.rawGrams;
  const hasPurchase = purchaseRawGrams != null && guests > 0;
  const sameBatch = hasPurchase && purchaseRawGrams === referenceGrams;
  const biggerBatch = hasPurchase && referenceGrams != null && purchaseRawGrams > referenceGrams;
  const transfer = result?.kind === "budget" || result?.kind === "briquettes" || result?.kind === "confirmation" ? result.configuration : undefined;

  return <div className="quick-fire" data-testid="quick-fire-planner">
    <div className="section-heading quick-fire-heading">
      <div><p className="section-index">02 — PREPARA TU ASADOR</p><h2>Calculador de combustible</h2></div>
      <p>Estima cuánto combustible tener a mano según la preparación y tu equipo.</p>
    </div>
    <div className="quick-fire-grid">
      <div className="quick-fire-controls">
        <label htmlFor={`${id}-prep`}>Preparación</label>
        <select id={`${id}-prep`} value={preparation?.id ?? ""} onChange={event => {
          setRibChoice({ oven: false, request: ovenRequest }); setConfirmed(""); onCaseChange(event.target.value);
        }}>
          {!preparation && <option value="">Elige qué cocinar</option>}
          {QUICK_COOK_GROUPS.map(group => <optgroup label={group} key={group}>
            {QUICK_COOKS.filter(item => item.group === group).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </optgroup>)}
        </select>
        {ribOptions && <>
          <label htmlFor={`${id}-variant`}>Cómo preparar el costillar</label>
          <select id={`${id}-variant`} value={ovenVariant ? "hornear" : "ahumar"} onChange={event => {
            setRibChoice({ oven: event.target.value === "hornear", request: ovenRequest }); setConfirmed("");
          }}>
            <option value="ahumar">Ahumar</option><option value="hornear">Hornear sin humo</option>
          </select>
        </>}
        <label htmlFor={`${id}-equipment`}>Equipo</label>
        <select id={`${id}-equipment`} value={equipment} onChange={event => {
          setEquipment(event.target.value as QuickFireEquipment); setConfirmed("");
        }}>
          {Object.entries(QUICK_FIRE_EQUIPMENT).map(([value, choice]) => <option key={value} value={value}>{choice.label}</option>)}
        </select>
        {ungated?.kind === "confirmation" && <label className="quick-fire-confirm">
          <input type="checkbox" checked={confirmed === key} onChange={event => setConfirmed(event.target.checked ? key : "")} />
          <span>{ungated.label}</span>
        </label>}
      </div>
      <div className="quick-fire-output" aria-labelledby={`${id}-estimate`}>
        <h3 id={`${id}-estimate`}>Tu estimación</h3>
        {!preparation || !profile || !result ? <p>Elige una preparación para calcular.</p> : <>
          <div aria-live="polite" aria-atomic="true" className="quick-fire-quantity">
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
              {result.kind !== "confirmation" && <p>{result.reason}</p>}
            </>}
          </div>
          <dl className="quick-fire-facts">
            <div><dt>Método</dt><dd>{goalLabels[profile.goal]} · {methodLabels[profile.method]}</dd></div>
            <div><dt>Temperatura del equipo</dt><dd>{profile.tempC} °C</dd></div>
            <div><dt>Cocción orientativa</dt><dd>{cookWindow}</dd>{hasBudget && budgetTime !== cookWindow && <small>Combustible previsto para {budgetTime}.</small>}</div>
          </dl>
          {hasPurchase && <p className="quick-fire-note">Compra para {guests} {guests === 1 ? "persona" : "personas"}: {formatWeight(purchaseRawGrams)} en crudo{preparation.boneIn ? " con hueso" : ""}{sameBatch ? " (tanda de referencia)" : ""}.</p>}
          {!sameBatch && <p className="quick-fire-note">Tanda de referencia: {formatWeight(preparation.recipeBatch.rawGrams)} en crudo.
            {biggerBatch && (transfer ? <> Si no cabe la compra en una tanda, <a href="#planificador-avanzado" onClick={event => {
              event.preventDefault(); onOpenAdvanced({ ...transfer });
            }}>ajusta la duración en el planificador avanzado</a>.</> : result.kind === "electric"
              ? " Para cocinar por tandas, revisa la capacidad de tu horno. El planificador avanzado no calcula hornos eléctricos."
              : " Para planear varias tandas, primero verifica un equipo compatible con esta preparación.")}</p>}
          {groupNeedsReview && <p className="quick-fire-note">El cálculo de compra quedó incompleto. Esta estimación sigue siendo para la tanda de referencia. <a href="#carne">Revisar el grupo y la porción</a>.</p>}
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
      <button type="button" className="action-red" onClick={onOpenMeat}>Calcular carne</button>
      {preparation && <button type="button" className="action-red" onClick={() => onOpenRecipe(preparation.recipeId, ovenVariant ? "horno" : undefined)}>Ver receta</button>}
    </div>
  </div>;
}
