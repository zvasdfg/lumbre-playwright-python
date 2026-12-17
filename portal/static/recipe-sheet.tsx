import type { QuickCook } from "../data/quick-cooks";
import { personalizeRecipe, quickRecipeTechniqueSources } from "../data/quick-recipes";
import { getRecipeIllustration } from "../data/recipe-illustrations";
import { getQuickSideRecipe } from "../data/quick-sides";
import { getQuickMarinade } from "../data/quick-marinades";
import Image from "./image";
import PrintableSheet, { focusSheetSection, type SheetPosition } from "./printable-sheet";
import SheetAction from "./sheet-action";
import SheetMark from "./sheet-mark";
import { recipeEditorialNote, recipeSafetyNote, recipeSources } from "../data/recipe-sources";
import { productionProducts } from "../data/production-products";
import { availableSummary, batchServings, formatWeight, MIN_RAW_GRAMS, needsSeafoodCaution, portionCount, rawDescription,
  SEAFOOD_SEASONING_CAUTION, type MeatPlan, type ShoppingList } from "./meat-portion";
import { PORK_RIB_OVEN_PROFILE, PORK_RIB_OVEN_WINDOW_LABEL } from "./quick-fire-estimate";

// Purchasing notes belong in the calculator. Keep only extra instructions that
// the recipe's timing, main ingredient or doneness check do not already cover.
const additionalPrepNotes: Readonly<Partial<Record<string, string>>> = {
  "costilla-cerdo": "Sin guarniciones, el costillar da unas 2 porciones generosas, según qué tan carnoso sea.",
  "espaldilla-cerdo": "Si cocinas una pieza más pequeña, el tiempo cambia.",
  "pollo-entero": "El peso incluye el hueso.",
  "pavo-entero": "El peso incluye el hueso.",
  "camaron-limpio": "Pesa los camarones sin glaseado de hielo.",
};

function RecipeAddon({ title, batch, ingredients, steps, source }: {
  title: string;
  batch: string;
  ingredients: readonly string[];
  steps: readonly string[];
  source?: { title: string; url: string };
}) {
  return <article className="recipe-addon">
    <h4>{title}</h4>
    <small>{batch}</small>
    <p><strong>Ingredientes:</strong> {ingredients.join(" · ")}</p>
    {steps.length === 1 ? <p>{steps[0]}</p>
      : <ol>{steps.map(step => <li key={step}>{step}</li>)}</ol>}
    {source && <p><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></p>}
  </article>;
}

export type RecipeMix = {
  title: string;
  ingredients: string[];
  dose?: string;
  rawGrams?: number;
  salted?: boolean;
  warnings?: string[];
};

export type AppliedMix = RecipeMix & {
  forWeight?: (grams: number | null) => Pick<RecipeMix, "dose" | "rawGrams" | "salted" | "warnings">;
};

export default function RecipeSheet({ cook, variant, onClose, onBack, onOpenBlend, restore, returnFocus, personal, onOpenMeat, onOpenFuel, lab, onPersonalize }: {
  cook: QuickCook;
  variant?: "horno";
  lab?: { mix?: RecipeMix; fromCalculator?: boolean };
  onPersonalize: () => void;
  onClose: () => void;
  onBack?: () => void;
  onOpenBlend: (code: string, scrollTop: number) => void;
  restore?: SheetPosition;
  returnFocus?: HTMLElement | null;
  personal?: { plan: MeatPlan; list: ShoppingList | null };
  onOpenMeat: () => void;
  onOpenFuel: () => void;
}) {
  const guestPlan = personal?.plan;
  const mix = lab?.mix;
  const preparation = personalizeRecipe(cook, guestPlan, personal?.list, mix?.salted);
  const blend = productionProducts.find(product => product.details.productCode === cook.productCode);
  const servings = guestPlan?.guests ?? batchServings(cook, variant);
  const sample = guestPlan?.mode === "available" && servings === 0;
  const rawGrams = guestPlan?.rawGrams ?? cook.recipeBatch.rawGrams;
  const seafoodCaution = needsSeafoodCaution(cook, mix?.salted);
  const presetTitle = cook.label.split(" · ")[0];
  const automaticTitle = mix && (mix.title === presetTitle || mix.title === "Mi mezcla · " + presetTitle);
  const version = [guestPlan && "Cantidades ajustadas", mix && "Mezcla personalizada"].filter(Boolean).join(" · ") || "Receta base";
  const sources = [...preparation.sources.map(id => recipeSources[id]), ...(quickRecipeTechniqueSources[cook.recipeId] ?? [])];
  const marinade = mix?.salted ? undefined : getQuickMarinade(cook.id, rawGrams);
  const sides = personal ? cook.sides.filter(side => personal.list?.sides.some(row => row.id === side.id)) : cook.sides;
  const prepNote = personal && cook.id === "costilla-cerdo" ? undefined : additionalPrepNotes[cook.id];
  const oven = cook.recipeId === 108 && variant === "horno";
  const recipeTiming = oven
    ? `20 min preparación · ${PORK_RIB_OVEN_WINDOW_LABEL} en horno · 10 min reposo; precalentamiento aparte`
    : preparation.timing;
  return <PrintableSheet titleId="recipe-sheet-title" closeLabel="Cerrar ficha de receta" onClose={onClose}
    back={lab ? { label: lab.fromCalculator ? "Volver al calculador" : "Volver al Laboratorio", onClick: onClose }
      : onBack && { label: "Volver al sazonador", onClick: onBack }}
    restore={restore} returnFocus={returnFocus}
    initialFocusSelector={mix && !lab?.fromCalculator ? ".recipe-lab-mix" : undefined}
    printLabel={guestPlan || mix ? "Imprimir mi receta" : undefined}>
    <div className="product-sheet-intro recipe-sheet-intro">
      <div className="recipe-sheet-summary">
        <SheetMark />
        <p className="section-index">RECETA DE CAMPO · {String(cook.recipeId).padStart(3, "0")}</p>
        <h2 id="recipe-sheet-title">{cook.label}</h2>
        <small className="recipe-version">{version}</small>
        <dl className="recipe-sheet-meta">
          {oven && <div><dt>Método seleccionado</dt><dd>Hornear sin humo</dd></div>}
          {guestPlan ? <div>
            <dt>{guestPlan.mode === "available" ? "Rendimiento estimado" : "Tu grupo"}</dt>
            <dd>{sample ? "Menos de una porción" : guestPlan.mode === "available" ? portionCount(guestPlan.guests)
              : `${guestPlan.guests} ${guestPlan.guests === 1 ? "persona" : "personas"}`}</dd>
          </div> : <div><dt>Rinde con guarniciones</dt><dd>{servings} porciones aprox.</dd></div>}
          <div><dt>{sample ? "Tiempos de la receta base" : guestPlan ? "Tiempos orientativos por tanda" : "Tiempos orientativos"}{seafoodCaution && " · solo para producto crudo"}</dt><dd>{recipeTiming}</dd></div>
        </dl>
      </div>
      <figure className="recipe-sheet-illustration">
        <Image {...getRecipeIllustration(cook.recipeId)} priority />
        <figcaption>Ilustración de referencia</figcaption>
      </figure>
    </div>
    <div className="product-sheet-body recipe-sheet-body">
      <section className={personal ? "connected-context recipe-plan" : "connected-context hide-in-print"} aria-label="Herramientas para esta receta">
        <h3>{guestPlan?.mode === "available" ? "Con la carne que tienes" : guestPlan ? "Tu cálculo de compra" : "Planea esta receta"}</h3>
        {guestPlan && <>
          {guestPlan.mode === "available" ? <p>{availableSummary(guestPlan, cook)} Rendimiento estimado: <strong>{guestPlan.estimatedCookedLabel} comestibles</strong>.</p> :
            <p><strong>{guestPlan.guests} {guestPlan.guests === 1 ? "persona" : "personas"}</strong> · {guestPlan.cookedTargetLabel} de carne cocida para servir. Compra sugerida: <strong>{guestPlan.purchaseLabel} {rawDescription(cook)}</strong>.</p>}
          {guestPlan.pieces && <p>{guestPlan.pieces.count} {guestPlan.pieces.label} · {guestPlan.estimatedPortions === 1 ? "una porción" : `unas ${guestPlan.estimatedPortions} porciones`} del tamaño elegido.</p>}
          {guestPlan.mode === "buy" && <p>Porción por persona: {guestPlan.cookedGramsPerPerson} g de carne cocida.</p>}
        </>}
        <div className="connected-actions hide-in-print">
          <SheetAction className="action-ink" onClick={onOpenMeat} aria-label="Calcular carne para esta receta">Calcular carne</SheetAction>
          <SheetAction className="action-neutral" onClick={onOpenFuel}>Calcular combustible</SheetAction>
          {!lab ? <SheetAction className="action-neutral" onClick={onPersonalize}
            aria-describedby="recipe-flavor-help">Ajustar sabor</SheetAction>
            : mix && <SheetAction className="action-neutral" onClick={event => {
              focusSheetSection(event.currentTarget.closest("dialog"), ".recipe-lab-mix");
            }}>{mix.dose ? "Ver mezcla y dosis" : "Ver mi mezcla"}</SheetAction>}
        </div>
        {!lab && <small className="hide-in-print recipe-flavor-help" id="recipe-flavor-help">En el Laboratorio puedes adaptar el sazonador de esta receta.</small>}
      </section>
      <nav className="recipe-jump-links hide-in-print" aria-label="En esta receta">
        {[["recipe-ingredients-heading", "Ingredientes"], ["recipe-steps-heading", "Preparación"], ["recipe-sides-heading", "Acompañamientos"]]
          .filter(([id]) => id !== "recipe-sides-heading" || sides.length > 0).map(([id, label]) => (
          <a key={id} href={`#${id}`} onClick={event => {
            event.preventDefault();
            focusSheetSection(event.currentTarget.closest("dialog"), `#${id}`);
          }}>{label}</a>
        ))}
      </nav>
      <section className="recipe-content-note"><h3>Antes de empezar</h3>
        {sample && <p>Ingredientes ajustados a {formatWeight(rawGrams)}, sin acompañamientos.
          {cook.wholePiece ? " Los pasos y tiempos de la pieza completa no aplican a un recorte."
            : " Los tiempos de la receta base no se reducen en proporción al peso."}</p>}
        {seafoodCaution && <p className="recipe-lab-warning">Si ya está cocido, omite los tiempos y pasos de cocción. El peso y las instrucciones de esta ficha son para producto crudo.</p>}
        <p>{oven ? `Horno doméstico a ${PORK_RIB_OVEN_PROFILE.tempC} °C, con charola con borde. ${PORK_RIB_OVEN_WINDOW_LABEL} es una referencia para costillares de 0.9–1.8 kg; comprueba la temperatura interna y que esté tierno.` : preparation.fire}</p>
        {oven && <p>La opción de asador usa calor indirecto y tiene un tiempo distinto (4–5 h). Su tiempo y presupuesto de combustible no se aplican al horno.</p>}
        {prepNote && <p>{prepNote}</p>}
      </section>
      <section className="recipe-ingredients"><h3 id="recipe-ingredients-heading" tabIndex={-1}>Ingredientes</h3>
        <ul>{preparation.ingredients.map(ingredient => {
          const isSeasoning = blend && ingredient.startsWith(`Sazonador Lumbre ${cook.productCode}`);
          return isSeasoning ? <li key={ingredient} className="recipe-blend">
            {mix ? <div className="recipe-lab-mix" tabIndex={-1} role="group" aria-labelledby="recipe-mix-applied">
              <div className="recipe-mix-confirmation hide-in-print" id="recipe-mix-applied" role="status">
                <span aria-hidden="true">✓</span> Mezcla aplicada · {cook.label}
              </div>
              {!automaticTitle && <strong>{mix.title}</strong>}
              {mix.salted && <p className="recipe-lab-warning">{seafoodCaution
                ? SEAFOOD_SEASONING_CAUTION
                : "El alimento ya tiene sal o marinada. Cocina sin añadir más sal ni mezcla."} Prueba una porción ya cocida.</p>}
              {!mix.salted && mix.dose && <p className="recipe-lab-dose"><strong>{mix.dose}</strong></p>}
              {mix.warnings?.map(warning => <p className="recipe-lab-warning" key={warning}>{warning}</p>)}
              {mix.rawGrams !== undefined && mix.rawGrams < MIN_RAW_GRAMS ?
                <p className="recipe-lab-warning">El calculador de carne acepta pesos desde {MIN_RAW_GRAMS} g. Al continuar se usará el peso de la receta base, no el de la prueba.</p>
                : !mix.salted && mix.dose && mix.rawGrams && mix.rawGrams !== rawGrams &&
                  <p className="recipe-lab-warning">La dosis es solo para el peso de prueba. Las cantidades de la receta no se han escalado.</p>}
              {!mix.salted && <p>{mix.dose ? "Usa tu mezcla" : "Prueba tu mezcla en una porción pequeña"} en lugar de <span className="recipe-blend-code">{cook.productCode}</span>. No combines los dos sazonadores.</p>}
              <p><strong>Lote de prueba de 100 g</strong> (no es la dosis para esta receta): {mix.ingredients.join(" · ")}.</p>
            </div> : <>{blend.name} Lumbre <span className="recipe-blend-code">{cook.productCode}</span>{ingredient.slice(`Sazonador Lumbre ${cook.productCode}`.length)}</>}
            <div className="recipe-blend-actions hide-in-print">
              <SheetAction className="recipe-blend-link action-outline" aria-label={mix ? undefined : `Ver ficha del sazonador ${blend.details.productCode}`}
                onClick={event => onOpenBlend(cook.productCode, event.currentTarget.closest("dialog")?.scrollTop ?? 0)}>
                {mix ? <>Ver producto original · <span className="recipe-blend-code">{cook.productCode}</span></> : "Ver ficha del sazonador"}
              </SheetAction>
              {!lab && <SheetAction className="action-neutral" onClick={onPersonalize}>Personalizar sazonador</SheetAction>}
            </div>
          </li> : <li key={ingredient}>{ingredient}</li>;
        })}</ul>
      </section>
      <section className="recipe-method"><h3 id="recipe-steps-heading" tabIndex={-1}>Preparación paso a paso{seafoodCaution && " · Solo para producto crudo"}</h3>
        <ol>{preparation.steps.map((step, index) => <li key={step}>
          {oven && index === 1 ? "Coloca el costillar con el hueso hacia abajo en una charola con borde y mételo al horno precalentado."
            : mix ? step.replaceAll(cook.productCode, "tu mezcla") : step}
        </li>)}</ol>
      </section>
      <section><h3>Cómo saber que está listo</h3><p>{preparation.doneness}</p></section>
      {marinade && <section className="recipe-addons">
        <h3>Marinado opcional</h3>
        <RecipeAddon title={marinade.label} batch={`Para ${formatWeight(marinade.meatGrams)} de carne cruda`}
          ingredients={mix ? marinade.ingredients.map(item => item.includes(cook.productCode)
            ? "Usa tu mezcla en lugar de sal, sin volver a sazonar al cocinar" : item) : marinade.ingredients}
          steps={marinade.steps} source={marinade.source} />
      </section>}
      {sides.length > 0 && <section className="recipe-addons">
        <h3 id="recipe-sides-heading" tabIndex={-1}>{personal ? "Acompañamientos para tu grupo" : "Acompañamientos habituales"}</h3>
        <div className="recipe-addons-grid">
          {sides.map(side => {
            const recipe = getQuickSideRecipe(side.id, servings);
            const quantity = personal?.list?.sides.find(row => row.id === side.id)?.quantity;
            return recipe && <RecipeAddon key={side.id} title={recipe.label + (side.optional && !personal ? " (opcional)" : "")}
              batch={`Para ${recipe.servings} ${recipe.servings === 1 ? "persona" : "personas"}${quantity ? " · Para servir: " + quantity : ""}`}
              ingredients={recipe.ingredients} steps={recipe.steps} source={recipe.source} />;
          })}
        </div>
      </section>}
      <section className="recipe-safety"><h3>Manejo seguro</h3><p>{recipeSafetyNote}</p></section>
      <section className="recipe-sources"><h3>Notas y fuentes</h3>
        <p>{recipeEditorialNote.replace("revisión 1", "revisión 2").replace(" La imagen es ilustrativa.", "")}</p>
        <ul>{sources.map(source => <li key={source.title}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a><span> — {source.scope}</span></li>)}</ul>
      </section>
    </div>
  </PrintableSheet>;
}
