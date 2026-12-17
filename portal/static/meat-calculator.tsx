import { useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import SheetMark from "./sheet-mark";
import { productionProducts } from "../data/production-products.ts";
import type { QuickCook } from "../data/quick-cooks.ts";
import {
  batchServings, formatWeight, isSideIncluded, MAX_GUESTS, MAX_PORTION_GRAMS,
  MAX_RAW_GRAMS, MEAT_CUTS, meatYield, MIN_PORTION_GRAMS, MIN_RAW_GRAMS, parseRawGrams, portionCount,
  rawDescription, rawWeightValue, shoppingExtraKey, suggestedGrams, validGuestCount, validManualPortion,
  type MeatMode, type MeatPlan, type ShoppingList, type WeightDraft, type WeightUnit,
} from "./meat-portion.ts";
import "./meat-calculator.css";

export type PortionDraft = { value: string; badInput?: boolean };

type MeatCalculatorProps = {
  cut: QuickCook;
  variant?: "horno";
  result: MeatPlan | null;
  list: ShoppingList | null;
  extras: Record<string, boolean>;
  onExtrasChange: (extras: Record<string, boolean>) => void;
  mode: MeatMode;
  weight: WeightDraft;
  onWeightChange: (weight: WeightDraft) => void;
  onModeChange: (mode: MeatMode) => void;
  guestDraft: string;
  withSides: boolean;
  portion: PortionDraft;
  onCaseChange: (id: string, variant?: "horno") => void;
  onGuestsChange: (guests: string) => void;
  onSidesChange: (value: boolean) => void;
  onPortionChange: (portion: PortionDraft) => void;
  onOpenRecipe: (recipeId: number) => void;
  onOpenFuel: () => void;
  onOpenProduct?: (code: string) => void;
  onRemoveMix?: () => void;
};

const groups = [...new Set(MEAT_CUTS.map(cut => cut.group))];

function ShoppingRows({ rows }: { rows: ShoppingList["ingredients"] }) {
  return <ul>{rows.map(row => <li key={row.id} className={row.id === "sazonador" && !row.code ? "shopping-mix" : undefined}>
    <span>{row.label}{row.code && <> <span className="meat-product-code">({row.code})</span></>}</span>
    <strong>{row.quantity}</strong>
  </li>)}</ul>;
}

function ShoppingPrint({ list }: { list: ShoppingList }) {
  return createPortal(
    <article className="shopping-print">
      <SheetMark />
      <p className="section-index">Lumbre · Lista de compras</p>
      <h2>{list.title}</h2>
      <p className="shopping-protein">{list.meat}</p>
      <h3>Para la receta</h3>
      <ShoppingRows rows={list.ingredients} />
      {list.sides.length > 0 && <>
        <h3>Acompañamientos</h3>
        <ShoppingRows rows={list.sides} />
      </>}
      <div className="shopping-yield">
        <p>{list.yieldLine}</p>
        <p>{list.target}</p>
      </div>
    </article>, document.body,
  );
}

export default function MeatCalculator({
  list, extras, onExtrasChange, onRemoveMix,
  cut, variant, result, mode, weight, onWeightChange, onModeChange, guestDraft, withSides, portion,
  onCaseChange, onGuestsChange, onSidesChange, onPortionChange, onOpenRecipe, onOpenFuel, onOpenProduct,
}: MeatCalculatorProps) {
  const available = mode === "available";
  const trimmed = available && !!weight.trimmed;
  const yieldInfo = meatYield(cut, { variant, trimmed });
  const grams = parseRawGrams(weight);
  const badWeight = weight.value !== "" && grams === null;
  const guests = result?.guests ?? 0;
  const servings = batchServings(cut, variant);
  const [printList, setPrintList] = useState<ShoppingList | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<{ text: string; copied: boolean } | null>(null);
  const manualCopyField = useRef<HTMLTextAreaElement>(null);
  const portionField = useRef<HTMLInputElement>(null);
  const validGuests = validGuestCount(Number(guestDraft));
  const badPortion = !!portion.badInput || (portion.value !== "" && !validManualPortion(Number(portion.value)));
  const recipeId = cut.recipeId;
  const productCode = cut.productCode;
  const product = productCode ? productionProducts.find(p => p.details.productCode === productCode) : undefined;
  const piecesLabel = result?.pieces ? `${result.pieces.count} ${result.pieces.label}` : undefined;
  const rawLabel = rawDescription(cut, trimmed);
  const showRecipeBatch = !available && result && (guests !== servings || result.rawGrams !== cut.recipeBatch.rawGrams);
  const shoppingOptions = { variant, withSides, extras };
  const shoppingText = list?.text ?? "";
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

  async function printShopping() {
    if (!list || printList) return;
    // Commit the sheet before the native print dialog takes its snapshot.
    // Some mobile browsers return from print() before that dialog closes.
    flushSync(() => setPrintList(list));
    const mark = document.querySelector<HTMLImageElement>(".shopping-print .sheet-mark");
    // The list mounts on demand. A failed logo request must not block printing.
    await mark?.decode().catch(() => {});
    if (!mark?.isConnected) return;
    window.addEventListener("afterprint", () => setPrintList(null), { once: true });
    window.print();
  }

  return <div className="meat-calculator">
    <div className="meat-layout">
      <div className="meat-inputs">
        <div className="meat-modes" role="radiogroup" aria-label="Qué quieres calcular">
          {(["buy", "available"] as const).map(value => <label key={value}>
            <input type="radio" name="meat-mode" checked={mode === value} onChange={() => onModeChange(value)} />
            <span>{value === "buy" ? "Voy a comprar" : "Ya tengo la carne"}</span>
          </label>)}
        </div>
        <div className="meat-field">
          <label htmlFor="meat-cut">Preparación</label>
          <select id="meat-cut" value={cut.id} onChange={e => onCaseChange(e.currentTarget.value)}>
            {groups.map(group => <optgroup key={group} label={group}>
              {MEAT_CUTS.filter(item => item.group === group).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </optgroup>)}
          </select>
        </div>
        {cut.ovenYield && <div className="meat-field">
          <label htmlFor="meat-method">Cocción del costillar</label>
          <select id="meat-method" value={variant === "horno" ? "hornear" : "ahumar"}
            onChange={e => onCaseChange(cut.id, e.currentTarget.value === "hornear" ? "horno" : undefined)}>
            <option value="ahumar">Ahumar</option><option value="hornear">Hornear sin humo</option>
          </select>
        </div>}
        {available ? <div className="meat-field">
          <label htmlFor="meat-weight">Peso crudo disponible{cut.boneIn ? " con hueso" : ""}</label>
          <div className="meat-weight-input">
            <input id="meat-weight" type="text" inputMode="decimal"
              value={weight.value} placeholder={`Ej. ${rawWeightValue(cut.recipeBatch.rawGrams, weight.unit)}`}
              aria-invalid={badWeight} aria-describedby={badWeight ? "meat-weight-error" : "meat-weight-help"}
              onChange={e => onWeightChange({ ...weight, value: e.currentTarget.value })} />
            <select id="meat-unit" aria-label="Unidad de peso" value={weight.unit} onChange={e => {
              const unit = e.currentTarget.value as WeightUnit;
              onWeightChange({ ...weight, unit, value: grams === null ? weight.value : rawWeightValue(grams, unit) });
            }}>
              <option value="kg">kg</option><option value="g">g</option>
            </select>
          </div>
          {badWeight ? <p id="meat-weight-error">Escribe de {rawWeightValue(MIN_RAW_GRAMS, weight.unit)} a {rawWeightValue(MAX_RAW_GRAMS, weight.unit)} {weight.unit}, con hasta {weight.unit === "kg" ? "cinco" : "dos"} decimales.</p> :
            <p className="meat-note" id="meat-weight-help">{cut.trimmedYield
              ? (trimmed ? "Pesa el brisket después de limpiarlo, antes de ahumar." : "Usa el peso del brisket antes de limpiarlo.")
              : cut.boneIn ? "Suma el peso de todas las piezas, incluidos los huesos."
              : cut.id === "camaron-limpio" ? "Pesa los camarones sin cabeza, cáscara ni hielo."
              : "Pesa únicamente la carne cruda, sin hueso ni acompañamientos."}</p>}
          {cut.trimmedYield && <label className="meat-check">
            <input type="checkbox" checked={trimmed} onChange={e => onWeightChange({ ...weight, trimmed: e.currentTarget.checked })} />
            <span>Ya recorté el brisket</span>
          </label>}
        </div> : <div className="meat-field">
          <label htmlFor="meat-guests">Personas</label>
          {/* Replacing the suggestion with the same number still pins the group. */}
          <input id="meat-guests" type="number" inputMode="numeric" min="1" max={MAX_GUESTS} step="1"
            value={guestDraft} onInput={e => onGuestsChange(e.currentTarget.value)}
            aria-invalid={!validGuests} aria-describedby={!validGuests ? "meat-guests-error" : undefined} />
          {!validGuests && <p id="meat-guests-error">Escribe un número entero entre 1 y {MAX_GUESTS}.</p>}
        </div>}
        <label className="meat-check">
          <input type="checkbox" checked={withSides} onChange={e => onSidesChange(e.currentTarget.checked)} />
          <span>Incluir acompañamientos</span>
        </label>
        <details className="meat-assumptions meat-portion-control">
          <summary aria-describedby={badPortion ? "meat-portion-error" : undefined}>Ajustar porción{badPortion && <span aria-hidden="true"> · Revisar</span>}</summary>
          <div className="meat-field">
            <label htmlFor="meat-manual-portion">Gramos cocidos por persona</label>
            <input key={cut.id} ref={portionField} id="meat-manual-portion" type="number" inputMode="numeric" min={MIN_PORTION_GRAMS}
              max={MAX_PORTION_GRAMS} step="1" placeholder={String(suggestedGrams(cut, withSides))}
              value={portion.value} onInput={e => onPortionChange({
                value: e.currentTarget.value, badInput: e.currentTarget.validity.badInput,
              })} aria-invalid={badPortion}
              aria-describedby={badPortion ? "meat-portion-error" : "meat-portion-help"} />
            {!badPortion && <p className="meat-note" id="meat-portion-help">Cuenta solo la carne, sin hueso. Si escribes una cantidad, se conserva aunque cambies los acompañamientos.</p>}
            <div className="meat-presets">
              <button type="button" onClick={() => {
                // An incomplete number already reads as ""; React cannot see the text to clear it.
                if (portionField.current?.validity.badInput) portionField.current.value = "";
                onPortionChange({ value: "" });
              }}>Sugerida · {suggestedGrams(cut, withSides)} g</button>
              <button type="button" onClick={() => onPortionChange({ value: "250" })}>Abundante · 250 g</button>
            </div>
          </div>
        </details>
        {badPortion && <p className="meat-note meat-portion-error" id="meat-portion-error">Escribe un número entero de {MIN_PORTION_GRAMS} a {MAX_PORTION_GRAMS} g.</p>}
      </div>
      <div className="meat-result" aria-labelledby="meat-result-title">
        <h3 id="meat-result-title">{available ? "¿Para cuántos alcanza?" : "Lista de compra"}</h3>
        <div className="meat-purchase-summary" aria-live="polite" aria-atomic="true">
          <p className="meat-amount">{!result
            ? badPortion ? "Revisa la porción para calcular." : available ? "Ingresa el peso crudo para calcular." : "Completa el número de personas para calcular."
            : available
              ? guests ? <strong>{portionCount(guests)} {guests === 1 ? "completa" : "completas"}</strong> : "No alcanza para una porción completa."
              : <><strong>{result.purchaseLabel}</strong> {cut.purchaseCut && `de ${cut.purchaseCut} `}{rawLabel}</>}</p>
          {result && <>
            {piecesLabel && <p className="meat-purchase-cut">{piecesLabel}{result.pieces && result.pieces.count > 1 && <> de {formatWeight(result.pieces.referenceGrams)} aprox.</>}</p>}
            <dl className="meat-weight-facts">
              <div><dt>Carne cocida comestible</dt><dd><span>≈ {result.estimatedCookedLabel}</span>{cut.boneIn && " sin hueso"}</dd></div>
              {!available && <div><dt>Para servir a tu grupo</dt><dd><span>{result.cookedTargetLabel}</span> cocidos</dd></div>}
              <div><dt>Por persona · {result.manual ? "manual" : "sugerencia"}</dt><dd><span>{result.cookedGramsPerPerson} g</span> cocidos</dd></div>
            </dl>
            <p className="meat-note">
              Rendimiento estimado: {yieldInfo.percent} % del peso crudo{cut.boneIn ? ", una vez retirados los huesos" : ""}.
              {guests > 0 && result.estimatedSurplusGrams >= 10 && <> Sobrante estimado: {result.estimatedSurplusLabel} tras servir {portionCount(guests)}.</>}
              {!guests && <> Puedes abrir «Ver receta» con este peso, sin acompañamientos, o ajustar la porción.</>}
            </p>
          </>}
        </div>
        {list && <div className="meat-items meat-ingredients">
          <h4>Para la receta</h4>
          <ShoppingRows rows={list.ingredients} />
          {onRemoveMix && <button type="button" className="action-red action-neutral" onClick={onRemoveMix}>
            Volver al sazonador original
          </button>}
        </div>}
        <div className="meat-items meat-sides">
          <h4>Acompañamientos sugeridos</h4>
          {!!cut.sides.length && <>
            {!withSides && <p className="meat-note">{available ? "No incluidos en el cálculo." : "No incluidos en la lista de compra."}</p>}
            <ul>{cut.sides.map(item => {
              const included = isSideIncluded(cut, item, shoppingOptions);
              const quantity = list?.sides.find(row => row.id === item.id)?.quantity;
              return <li key={item.id}>
                {item.optional ? <label className="meat-check meat-side-option">
                  <input type="checkbox" aria-label={item.label} disabled={!withSides} checked={included}
                    onChange={e => onExtrasChange({ ...extras, [shoppingExtraKey(cut, item)]: e.currentTarget.checked })} />
                  <span>{item.label} <small>· {included ? "incluido" : "opcional, no incluido"}</small></span>
                </label> : <span>{item.label}</span>}
                {quantity && <strong>{quantity}</strong>}
              </li>;
            })}</ul>
          </>}
          {!cut.sides.length && <p className="meat-note">No hay acompañamientos documentados para esta preparación.</p>}
        </div>
        {list && <>
          <div className="shopping-actions">
            <button type="button" className="action-red action-neutral" onClick={() => void copyShopping()}>Copiar lista</button>
            <button type="button" className="action-red action-neutral" onClick={printShopping}>Imprimir lista</button>
          </div>
          <p className="meat-note" role="status">{feedback ? (feedback.copied ? "Lista copiada." : "Copia la lista en el campo de abajo.") : ""}</p>
          {feedback && !feedback.copied && <label className="meat-field">
            Lista para copiar
            <textarea ref={manualCopyField} aria-label="Lista para copiar" readOnly rows={5} value={shoppingText} />
          </label>}
        </>}
        <details className="meat-assumptions">
          <summary>Cómo se calculó</summary>
          <p>Por adulto: {suggestedGrams(cut, true)} g cocidos con acompañamientos o {suggestedGrams(cut, false)} g sin ellos. Puedes ajustar la porción.</p>
          <p>{available
            ? "Multiplicamos el peso que ingresaste por el rendimiento y contamos sólo las porciones completas. No redondeamos la pieza ni el peso de entrada."
            : "Dividimos la cantidad que quieres servir entre el rendimiento. Redondeamos la compra hacia arriba a 50 g o a piezas completas."}</p>
          <p>De cada kilo crudo estimamos {yieldInfo.percent * 10} g comestibles. El resto incluye la merma de cocción{cut.boneIn ? ", los huesos" : ""} y los descartes, si los hay.</p>
          <p>{yieldInfo.basis} <a href={yieldInfo.source.url} target="_blank" rel="noreferrer">{yieldInfo.source.title}</a>.</p>
          {!available && cut.wholePiece && <p>La pieza de referencia para la compra es de {formatWeight(cut.wholePiece.referenceGrams)}
            {cut.wholePiece.minGrams && cut.wholePiece.maxGrams ? ` (referencia ${formatWeight(cut.wholePiece.minGrams)}–${formatWeight(cut.wholePiece.maxGrams)} por pieza)` : ""}.
            {cut.wholePiece.source && cut.wholePiece.source !== yieldInfo.source && <> <a href={cut.wholePiece.source.url} target="_blank" rel="noreferrer">{cut.wholePiece.source.title}</a>.</>}
          </p>}
          <p>Son supuestos de planeación, no recomendaciones nutricionales ni rendimientos medidos.</p>
          {cut.note && <p>{cut.note}</p>}
        </details>
      </div>
    </div>
    {printList && <ShoppingPrint list={printList} />}
    {showRecipeBatch && <p className="meat-note meat-recipe-reference">Receta base: {formatWeight(cut.recipeBatch.rawGrams)} {rawDescription(cut)} · {portionCount(servings)} con guarniciones.</p>}
    <nav className="meat-next" aria-label="Continuar con esta preparación">
      <button type="button" className="action-red action-ink" disabled={!result} onClick={onOpenFuel}>Calcular combustible</button>
      {typeof recipeId === "number" && <button type="button" className="action-red action-neutral" onClick={() => onOpenRecipe(recipeId)}>Ver receta</button>}
      {!onRemoveMix && product && productCode && onOpenProduct && <button type="button" className="action-red action-outline" onClick={() => onOpenProduct(productCode)}>Ver {product.name.toLocaleLowerCase("es-MX")}</button>}
    </nav>
    {!cut.fire && <p className="meat-note">Esta preparación no precarga una estimación de combustible; elige equipo y horas en el calculador.</p>}
  </div>;
}
