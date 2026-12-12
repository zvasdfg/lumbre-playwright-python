import { useEffect, useRef, useState } from "react";
import { productionProducts } from "../data/production-products.ts";
import { calculateFreeMeat, calculateSide, DEFAULT_MEAT_CUT, formatWeight, getMeatCut, MAX_GUESTS, MAX_PORTION_GRAMS, MEAT_CUTS, MIN_PORTION_GRAMS, suggestedGrams, validGuestCount, validManualPortion, WITHOUT_SIDES_PERCENT } from "./meat-portion.ts";
import "./meat-calculator.css";

type MeatCalculatorProps = {
  caseId: string;
  guestDraft: string;
  guests: number;
  withSides: boolean;
  portion: string;
  onCaseChange: (id: string) => void;
  onGuestsChange: (guests: string) => void;
  onSidesChange: (value: boolean) => void;
  onPortionChange: (value: string) => void;
  onOpenRecipe: (recipeId: number) => void;
  onOpenFuel: (purchaseLabel: string) => void;
  onOpenProduct?: (code: string) => void;
};

const groups = [...new Set(MEAT_CUTS.map(cut => cut.group))];
type Side = (typeof MEAT_CUTS)[number]["sides"][number];

export default function MeatCalculator({
  caseId, guestDraft, guests, withSides, portion, onCaseChange, onGuestsChange, onSidesChange, onPortionChange, onOpenRecipe, onOpenFuel, onOpenProduct,
}: MeatCalculatorProps) {
  const cut = getMeatCut(caseId || DEFAULT_MEAT_CUT) ?? MEAT_CUTS[0];
  const [extras, setExtras] = useState<Record<string, boolean>>({});
  const [copyFeedback, setCopyFeedback] = useState<{ text: string; copied: boolean } | null>(null);
  const manualCopyField = useRef<HTMLTextAreaElement>(null);
  const manualGrams = portion === "" ? undefined : Number(portion);
  const validGuests = validGuestCount(guests);
  const badPortion = manualGrams !== undefined && !validManualPortion(manualGrams);
  const result = calculateFreeMeat(cut.id, guests, withSides, manualGrams);
  const recipeId = cut.recipeId;
  const productCode = cut.productCode;
  const product = productCode ? productionProducts.find(p => p.details.productCode === productCode) : undefined;
  const optionalId = (sideId: string) => `${cut.id}/${sideId}`;
  const included = (item: Side) => withSides && (!item.optional || !!extras[optionalId(item.id)]);
  const piecesLabel = result?.pieces ? `${result.pieces.count} ${result.pieces.label}` : undefined;
  const rawLabel = cut.boneIn ? "peso crudo con hueso" : "peso crudo";
  const showRecipeBatch = result && (guests !== cut.recipeBatch.servings || result.rawGrams !== cut.recipeBatch.rawGrams);
  const shoppingText = result ? [
    `${cut.label} · ${guests} ${guests === 1 ? "persona" : "personas"}`,
    `Comprar: ${result.purchaseLabel} · ${rawLabel}${piecesLabel ? ` (${piecesLabel})` : ""}`,
    `Para servir: ${result.cookedTargetLabel} de carne cocida comestible`,
    ...cut.sides.filter(included).map(item => `${item.label}: ${calculateSide(item, guests)}`),
  ].join("\n") : "";
  const feedback = copyFeedback?.text === shoppingText ? copyFeedback : null;
  useEffect(() => {
    if (feedback && !feedback.copied) {
      manualCopyField.current?.focus();
      manualCopyField.current?.select();
    }
  }, [feedback]);

  async function copyShopping() {
    if (!shoppingText) return;
    try {
      await navigator.clipboard.writeText(shoppingText);
      setCopyFeedback({ text: shoppingText, copied: true });
    } catch {
      setCopyFeedback({ text: shoppingText, copied: false });
    }
  }

  return <div className="meat-calculator">
    <div className="meat-layout">
      <div className="meat-inputs">
        <div className="meat-field">
          <label htmlFor="meat-cut">Preparación</label>
          <select id="meat-cut" value={cut.id} onChange={e => onCaseChange(e.currentTarget.value)}>
            {groups.map(group => <optgroup key={group} label={group}>
              {MEAT_CUTS.filter(item => item.group === group).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </optgroup>)}
          </select>
        </div>
        <div className="meat-field">
          <label htmlFor="meat-guests">Personas</label>
          <input id="meat-guests" type="number" inputMode="numeric" min="1" max={MAX_GUESTS} step="1"
            value={guestDraft} onChange={e => onGuestsChange(e.currentTarget.value)}
            aria-invalid={!validGuests} aria-describedby={!validGuests ? "meat-guests-error" : undefined} />
          {!validGuests && <p id="meat-guests-error">Escribe un número entero entre 1 y {MAX_GUESTS}.</p>}
        </div>
        <label className="meat-check">
          <input type="checkbox" checked={withSides} onChange={e => onSidesChange(e.currentTarget.checked)} />
          <span>Incluir acompañamientos</span>
        </label>
        <details className="meat-assumptions meat-portion-control">
          <summary aria-describedby={badPortion ? "meat-portion-error" : undefined}>Ajustar porción{badPortion && <span aria-hidden="true"> · Revisar</span>}</summary>
          <div className="meat-field">
            <label htmlFor="meat-manual-portion">Gramos cocidos por persona</label>
            <input id="meat-manual-portion" type="number" inputMode="numeric" min={MIN_PORTION_GRAMS}
              max={MAX_PORTION_GRAMS} step="1" placeholder={String(suggestedGrams(cut, withSides))}
              value={portion} onChange={e => onPortionChange(e.currentTarget.value)} aria-invalid={badPortion}
              aria-describedby={badPortion ? "meat-portion-error" : "meat-portion-help"} />
            {!badPortion && <p className="meat-note" id="meat-portion-help">Cuenta sólo la carne comestible, sin hueso. Vacío usa la sugerencia Lumbre. Tu porción manual no cambia al incluir o quitar acompañamientos.</p>}
          </div>
        </details>
        {badPortion && <p className="meat-note meat-portion-error" id="meat-portion-error">Escribe un número entero de {MIN_PORTION_GRAMS} a {MAX_PORTION_GRAMS} g.</p>}
      </div>
      <div className="meat-result" aria-labelledby="meat-result-title">
        <h3 id="meat-result-title">Lista de compra</h3>
        <div className="meat-purchase-summary" aria-live="polite" aria-atomic="true">
          <p className="meat-amount">{result ? <><strong>{result.purchaseLabel}</strong> · {rawLabel}</> : validGuests ? "Revisa la porción para calcular." : "Completa el número de personas para calcular."}</p>
          {result && <>
            {piecesLabel && <p className="meat-purchase-cut">{piecesLabel}</p>}
            <dl className="meat-weight-facts">
              <div><dt>Para servir a tu grupo</dt><dd>{result.cookedTargetLabel} cocidos</dd></div>
              <div><dt>Por persona · {result.manual ? "manual" : "sugerencia"}</dt><dd>{result.cookedGramsPerPerson} g cocidos</dd></div>
            </dl>
            {result.pieces && <p className="meat-note">
              De la compra saldrían aprox. {result.estimatedCookedLabel} comestibles ({result.estimatedPortions} {result.estimatedPortions === 1 ? "porción" : "porciones"} completas con esta porción).
              {result.estimatedSurplusGrams >= 50 && <> Podrían sobrar aprox. {result.estimatedSurplusLabel} cocidos después de servir a tu grupo.</>}
            </p>}
          </>}
        </div>
        <div className="meat-sides">
          <h4>Acompañamientos sugeridos</h4>
          {!!cut.sides.length && <>
            {!withSides && <p className="meat-note">No incluidos en la lista de compra.</p>}
            <ul>{cut.sides.map(item => <li key={item.id}>
              {item.optional ? <label className="meat-check meat-side-option">
                <input type="checkbox" aria-label={item.label} disabled={!withSides} checked={included(item)}
                  onChange={e => setExtras({ ...extras, [optionalId(item.id)]: e.currentTarget.checked })} />
                <span>{item.label} <small>· {included(item) ? "incluido" : "opcional, no incluido"}</small></span>
              </label> : <span>{item.label}</span>}
              {validGuests && included(item) && <strong>{calculateSide(item, guests)}</strong>}
            </li>)}</ul>
          </>}
          {!cut.sides.length && <p className="meat-note">No hay acompañamientos documentados para esta preparación.</p>}
        </div>
        {result && <>
          <button type="button" className="action-red" onClick={() => void copyShopping()}>Copiar lista</button>
          <p className="meat-note" role="status">{feedback ? (feedback.copied ? "Lista copiada." : "Copia la lista en el campo de abajo.") : ""}</p>
          {feedback && !feedback.copied && <label className="meat-field">
            Lista para copiar
            <textarea ref={manualCopyField} aria-label="Lista para copiar" readOnly rows={5} value={shoppingText} />
          </label>}
        </>}
        <details className="meat-assumptions">
          <summary>Cómo se calculó</summary>
          <p>Con acompañamientos, Lumbre sugiere {cut.cookedGramsWithSides} g de carne cocida comestible por persona. Sin acompañamientos, la sugerencia aumenta un {WITHOUT_SIDES_PERCENT} %.</p>
          <p>La compra se calcula dividiendo la meta cocida entre un rendimiento aproximado de {cut.yield.percent} %. Por peso, redondeamos hacia arriba en pasos de 50 g; para piezas enteras, comprueba el peso real en la tienda.</p>
          <p>{cut.yield.basis} <a href={cut.yield.source.url} target="_blank" rel="noreferrer">{cut.yield.source.title}</a>.</p>
          {cut.wholePiece && <p>La pieza de referencia para la compra es de {formatWeight(cut.wholePiece.referenceGrams)}
            {cut.wholePiece.minGrams && cut.wholePiece.maxGrams ? ` (referencia ${formatWeight(cut.wholePiece.minGrams)}–${formatWeight(cut.wholePiece.maxGrams)} por pieza)` : ""}.
            {cut.wholePiece.source && <> <a href={cut.wholePiece.source.url} target="_blank" rel="noreferrer">{cut.wholePiece.source.title}</a>.</>}
          </p>}
          <p>Son supuestos de planeación, no recomendaciones nutricionales ni rendimientos medidos.</p>
          {cut.note && <p>{cut.note}</p>}
          <p>El peso servido cambia con la cocción, el recorte y el hueso.</p>
        </details>
      </div>
    </div>
    {showRecipeBatch && <p className="meat-note meat-recipe-reference">Receta base: {formatWeight(cut.recipeBatch.rawGrams)} en crudo · {cut.recipeBatch.servings} porciones.</p>}
    <nav className="meat-next" aria-label="Continuar con esta preparación">
      {typeof recipeId === "number" && <button type="button" className="action-red" onClick={() => onOpenRecipe(recipeId)}>Ver receta</button>}
      <button type="button" className="action-red" disabled={!result} onClick={() => result && onOpenFuel(result.purchaseLabel)}>Calcular combustible</button>
      {product && productCode && onOpenProduct && <button type="button" className="action-red" onClick={() => onOpenProduct(productCode)}>Ver {product.name.toLocaleLowerCase("es-MX")}</button>}
    </nav>
    {!cut.fire && <p className="meat-note">Esta preparación no precarga una estimación de combustible; elige equipo y horas en el calculador.</p>}
  </div>;
}
