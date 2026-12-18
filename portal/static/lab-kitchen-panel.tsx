import { useId, useLayoutEffect, useRef } from "react";
import { ingredients } from "../data/ingredients";
import { LAB_BATCH_MAX_GRAMS, type LabSelection } from "./lab-formula";
import { foods } from "./lab-bases";
import { clearTrialMeasurements, emptyTrial, firstUseLimits, kitchenDose, repeatScaleWarning, smallDoseWarning,
  type JarField, type KitchenTrial, type WeightField } from "./lab-kitchen";
import { SEAFOOD_SEASONING_CAUTION } from "./meat-portion";
import { LabDialog } from "./lab-tools";
import "./lab-kitchen.css";

export type { KitchenTrial } from "./lab-kitchen";

type KitchenProps = {
  selection: LabSelection;
  heat: "directo" | "indirecto";
  food?: string;
  recipeId?: number;
  step?: number;
  trial: KitchenTrial | undefined;
  onTrialChange: (next: KitchenTrial) => void;
  onClose: () => void;
};

const weight = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
const grams = (value: number) => value < 0.01 ? "menos de 0.01 g" : `${weight.format(value)} g`;
const sampleWhy = {
  salted: "La sal de la marinada o del alimento ya cuenta. Cocina sin añadir más sal ni mezcla. Prueba una porción ya cocida.",
  unsalted: "Tu mezcla no lleva sal. La intensidad de las especias no se puede deducir del peso del alimento.",
  unknown: "Falta una referencia de cantidad o intensidad para algún ingrediente.",
  finish: "La referencia de la flor de sal es para el acabado, no para sazonar antes de cocinar.",
  strong: "Las especias intensas pueden dominar antes de llegar al punto de sal.",
  scale: smallDoseWarning,
  other: "La referencia de sal para carnes no se aplica a este alimento.",
  shellfish: "No usamos la dosis del camarón para pulpo, almejas u otros mariscos.",
  cut: "No tenemos una proporción de carne cruda para este corte. Pesa una pieza con hueso y úsala para tu prueba.",
  incomplete: "Completa el lote antes de calcular.",
};

export default function LabKitchenPanel({
  selection, heat, food = "", recipeId, step = 1, trial = emptyTrial, onTrialChange, onClose,
}: KitchenProps) {
  const id = useId();
  const nextFocus = useRef<"jarBefore" | "blend" | null>(null);
  const usingJar = Boolean(trial.jar);
  // Focus on commit, before a fast Tab or tap can move to the next field.
  useLayoutEffect(() => {
    const key = nextFocus.current;
    if (!key) return;
    nextFocus.current = null;
    document.getElementById(id + "-" + key)?.focus();
  }, [id, usingJar, trial.repeat]);
  const { batch, errors, coverage, required, consumedGrams, targetGrams, dish, seafood, seafoodCaution, shellfish, cut, cuts, meat, reference,
    boneIn, cutLabel, edibleGrams, matchesRecipe, guide, grams: total } = kitchenDose(selection, ingredients, trial, food, step, recipeId);
  const label = foods.find(row => row.value === dish)?.label;
  const shrimp = shellfish === "camaron";
  const foodName = shrimp ? "camarón pelado" : cutLabel?.toLowerCase() ?? label?.toLowerCase();
  const mild = selection.ids.every(id => ingredients.find(item => item.id === id)?.perfil_sensorial.picante === 0);
  const limits = firstUseLimits(dish, shellfish);
  const portion = dish === "pescado" ? "un trozo de filete sin espinas"
    : dish === "mariscos" ? "una porción sin concha ni caparazón"
    : dish === "vegetales" ? "unas rebanadas del mismo grosor" : boneIn ? "una pieza con hueso" : "una porción pequeña";
  const noAddedSalt = selection.ids.every(id => {
    const item = ingredients.find(row => row.id === id);
    return item?.familia !== "Sal" && item?.perfil_sensorial.salado === 0;
  });
  const repeat = Boolean(trial.repeat);
  const scaleWarning = !trial.salted && repeatScaleWarning(required, step);
  const comparison = repeat ? required : total;
  const manualTrial = trial.jar ? { ...trial, jar: undefined, blend: consumedGrams === null ? "" : String(consumedGrams) } : trial;
  function measureWithJar() {
    nextFocus.current = "jarBefore";
    onTrialChange({ ...trial, repeat: true, blend: "", jar: trial.jar ?? { jarBefore: "", jarAfter: "" } });
  }
  const saltControl = <label className="lab-kitchen-salted">
    <input type="checkbox" checked={Boolean(trial.salted)}
      onChange={event => onTrialChange({ ...manualTrial, salted: event.target.checked })} />
    Ya tiene sal o marinada{seafood && ", viene en salmuera o ya está cocido"}
  </label>;
  const saltWarning = seafoodCaution ? "La guía es para producto crudo sin sazonar. " + SEAFOOD_SEASONING_CAUTION
    : (noAddedSalt ? "Tu mezcla ya es sin sal añadida. " : "") + sampleWhy.salted;
  const cutPicker = meat && <label>¿Qué pesaste?
    <select name="cut" value={cut} onChange={event => onTrialChange({ ...clearTrialMeasurements(trial), cut: event.target.value })}>
      <option value="neto">Carne sin hueso</option>
      {cuts.map(row => <option key={row.id} value={row.id}>{row.label}</option>)}
      <option value="otro">Otro corte con hueso</option>
    </select>
  </label>;

  function field(key: WeightField | JarField, text: string) {
    const input = `${id}-${key}`;
    const jarField = key === "jarBefore" || key === "jarAfter";
    return <div className="lab-kitchen-field">
      <label htmlFor={input}>{text} (g)</label>
      <input id={input} name={key} inputMode="decimal" autoComplete="off" value={jarField ? trial.jar?.[key] : trial[key]}
        placeholder={key === "target" ? "Ej. 1000" : undefined}
        aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? input + "-error" : undefined}
        onChange={event => onTrialChange(jarField && trial.jar
          ? { ...trial, jar: { ...trial.jar, [key]: event.target.value } }
          : { ...trial, [key]: event.target.value })} />
      {errors[key] && <span id={input + "-error"} role="alert">{errors[key]}</span>}
    </div>;
  }

  return <LabDialog title="¿Cuánta mezcla usar?" onClose={onClose}>
    <div className="lab-kitchen">
      {batch === null ? <p role="alert">Completa el lote de {grams(LAB_BATCH_MAX_GRAMS)} antes de calcular.</p> : <>
        <div role="group" aria-label="Tipo de cálculo" className="lab-kitchen-pair">
          {[false, true].map(value => <button type="button" key={String(value)} aria-pressed={repeat === value}
            className={`action-red ${repeat === value ? "action-ink" : "action-neutral"}`}
            onClick={() => onTrialChange({ ...trial, repeat: value })}>{value ? "Repetir mi prueba" : "Primera vez"}</button>)}
        </div>
        {repeat ? <>
          {cutPicker}
          {saltControl}
          {trial.salted ? <p role="status" className={seafoodCaution ? "lab-kitchen-result" : undefined}>{saltWarning}</p>
            : <p>Usa los pesos de una prueba que te gustó, con la misma mezcla, alimento y fuego {heat}.
            {boneIn ? " Usa el mismo corte y pesa ambas piezas crudas con hueso. No descontamos el hueso otra vez."
              : seafood ? " Compara solo pesos netos, escurridos y en el mismo estado."
              : meat && " Compara solo pesos crudos sin hueso."}</p>}
          {trial.jar && <>
            <p>Pesa el mismo frasco con tapa antes y después de sazonar la porción. La diferencia es la mezcla usada.</p>
            <div className="lab-kitchen-pair">
              {field("jarBefore", "Frasco antes")}
              {field("jarAfter", "Frasco después")}
            </div>
            <div className="lab-kitchen-measure">
              <span className="lab-kitchen-consumed" role="status">{consumedGrams !== null && <>Mezcla usada: <strong>{grams(consumedGrams)}</strong></>}</span>
              <button type="button" className="action-red action-neutral" onClick={() => {
                nextFocus.current = "blend";
                onTrialChange(manualTrial);
              }}>Ingresar mezcla usada</button>
            </div>
          </>}
          <div className="lab-kitchen-pair">
            {!trial.jar && field("blend", "Mezcla usada")}
            {field("food", boneIn ? "Prueba con hueso" : seafood ? "Alimento neto en la prueba" : "Alimento crudo en la prueba")}
            {trial.jar && field("target", boneIn ? "Peso bruto con hueso" : "Alimento por cocinar")}
          </div>
          {!trial.jar && field("target", boneIn ? "Peso bruto con hueso" : seafoodCaution ? "Peso del alimento" : "Alimento por cocinar")}
          {!seafoodCaution && <div role="status">
            {coverage === null ? <p>{trial.jar ? "Anota ambos pesos del frasco y el peso de la porción para calcular el rendimiento."
              : "Ingresa los dos pesos de tu prueba para ver cuánto rinde el lote."}</p> :
              <p>El lote de {grams(batch)} alcanza para <strong>{grams(coverage)} de alimento{boneIn && " con hueso"}</strong> aproximadamente.</p>}
            {required !== null && <p className="lab-kitchen-result">
              {trial.salted ? "Equivalencia de tu prueba: " : "Mezcla total estimada: "}<strong>{grams(required)}</strong>.
              {trial.salted && " Solo como referencia, no es una dosis para añadir."}</p>}
            {scaleWarning && <p>{scaleWarning}</p>}
          </div>}
        </> : <>
          <div className="lab-kitchen-pair">
            <label>Alimento
              <select value={dish} onChange={event => onTrialChange({ ...clearTrialMeasurements(trial), dish: event.target.value,
                cut: undefined, shellfish: undefined })}>
                <option value="">Elige uno</option>
                {foods.map(row => <option key={row.value} value={row.value}>{row.value === "pollo" ? "Pollo o pavo" : row.label}</option>)}
              </select>
            </label>
            {field("target", boneIn ? "Peso bruto con hueso" : meat ? "Peso crudo sin hueso" : seafoodCaution ? "Peso del alimento" : "Alimento por cocinar")}
          </div>
          {cutPicker}
          {dish === "mariscos" && <label>Tipo de marisco
            <select name="shellfish" value={shellfish ?? ""}
              onChange={event => onTrialChange({ ...clearTrialMeasurements(trial), shellfish: event.target.value === "camaron" ? "camaron"
                : event.target.value === "otro" ? "otro" : "" })}>
              <option value="">Elige uno</option>
              <option value="camaron">Camarón crudo y pelado</option>
              <option value="otro">Otros mariscos</option>
            </select>
          </label>}
          {!seafoodCaution && <p>{dish === "pescado" ? "Pesa el filete crudo y escurrido, sin espinas."
            : dish === "mariscos" ? "Pesa solo la parte comestible, escurrida y sin concha ni caparazón."
            : dish === "vegetales" ? "Pesa la parte que vas a cocinar."
            : boneIn ? cut === "pollo-entero" || cut === "pavo-entero"
              ? "Pesa el ave cruda con hueso, sin cuello, relleno ni menudencias."
              : "Pesa la pieza cruda completa. No necesitas quitar ni descontar el hueso."
            : meat ? "Pesa solo la carne cruda. Si la pieza tiene hueso, elige el corte arriba."
            : "Pesa el alimento en crudo."} 1 kg = 1000 g.</p>}
          {mild && <p>Sin picante según el perfil de los ingredientes de esta mezcla.</p>}
          {saltControl}
          <div role="status">
            {reference && edibleGrams !== null && <p className="lab-kitchen-edible">
              De {grams(targetGrams!)} con hueso estimamos <strong>{grams(edibleGrams)} de carne cruda comestible</strong>
              {" "}(aprox. {reference.percent} %). La proporción varía según la pieza.
            </p>}
            {!label ? <p>Elige el alimento para ver cómo empezar.</p> :
              guide.reason === "shellfish" && !shellfish ? <p>Elige el tipo de marisco para ver cómo empezar.</p> :
              guide.reason === "weight" ? <p>Escribe el peso del alimento para calcular la cantidad de mezcla.</p> :
              guide.reason === "estimate" ? <>
                <p className="lab-kitchen-result">Para {grams(targetGrams!)} de {foodName}, empieza con
                  {" "}<strong>{grams(guide.grams)} de mezcla</strong> en total.</p>
                <p>Sal incluida: {grams(guide.saltGrams)} aprox. No la agregues por separado.</p>
                <p>Referencia que limita la dosis: {guide.limit.name} ({grams(guide.limit.gramsPerKg)}/kg).</p>
              </> : guide.reason === "scale" ? <p className="lab-kitchen-result">{sampleWhy.scale}</p>
              : guide.reason === "salted" ? <p className="lab-kitchen-result">{saltWarning}</p>
              : <p className="lab-kitchen-result"><strong>Prueba en una porción.</strong>{" "}{sampleWhy[guide.reason]}
                {!!targetGrams && !errors.target && <> Para los {grams(targetGrams)} de {foodName}, usa «Repetir mi prueba» con los pesos que anotes.</>}
              </p>}
          </div>
          {label && guide.reason !== "weight" && guide.reason !== "scale" && !trial.salted &&
            !(guide.reason === "shellfish" && !shellfish) && <section>
            <h3>Primera prueba a fuego {heat}</h3>
            <p>{guide.reason === "estimate"
              ? shrimp ? "Mezcla suavemente para cubrir los camarones con una capa fina."
                : "Reparte una capa fina por ambos lados. Puedes reservar parte de la mezcla para ajustar después."
              : guide.reason === "finish"
                ? `Pesa ${portion} y cocina sin añadir mezcla. Prueba una vez cocido y ajusta solo si hace falta.`
                : `Pesa ${portion}. Espolvorea una capa ligera y cocina. Prueba ya cocido antes de agregar más.`}
              {" "}{heat === "directo" ? "Vigila el dorado sobre la fuente de calor." : "Cocina fuera del calor directo."}
              {guide.reason === "estimate" && " Prueba una vez cocido antes de ajustar."}</p>
            {guide.reason !== "estimate" && <>
              <p>Para repetirlo, pesa el frasco antes y después de sazonar.
                Si tu báscula de {grams(step)} no detecta la diferencia, no añadas más para poder pesarla.
                Usa una báscula más precisa o mide el consumo de varias porciones iguales y anota su peso total.</p>
              <button type="button" className="action-red action-ink lab-kitchen-jar" onClick={measureWithJar}>Medir con el frasco</button>
            </>}
          </section>}
          {guide.reason === "estimate" && limits && <details>
            <summary>¿Cómo se calculó?</summary>
            {reference && <p>Estimación prudente en crudo: {reference.note} La cocción no entra en este cálculo.
              {" "}<a href="https://fdc.nal.usda.gov/download-datasets/" target="_blank" rel="noreferrer">
                USDA SR28 · {reference.ndb}</a>{cut === "pollo-hueso" && <> y <a
                  href="https://open.canada.ca/data/en/dataset/089885f9-ed53-44e6-854a-14d21a1ec2e0"
                  target="_blank" rel="noreferrer">Health Canada · 853</a></>}.</p>}
            <p>Para la primera prueba, Lumbre sugiere hasta {grams(limits.blendPerKg)} de mezcla por kilo de {boneIn ? "carne cruda comestible" : foodName}.
              Si esa cantidad aporta más de {grams(limits.saltPerKg)} de sal por kilo, reducimos la mezcla.
              También reducimos la cantidad si algún ingrediente supera el máximo orientativo de su ficha por kilo de alimento.
              Usamos la menor de estas cantidades y redondeamos hacia abajo según tu báscula ({grams(step)}).
              Es una orientación, no una dosis validada.</p>
            {shrimp ? <p>Para el salado inicial, <a href="https://www.bonappetit.com/recipe/shrimp-stir-fry-with-garlic-chives-and-chiles"
              target="_blank" rel="noreferrer">Bon Appétit</a> usa ¼ de cucharadita de sal kosher por libra de camarón pelado.
              Con <a href="https://www.mortonsalt.com/shop/kosher-salt/morton-coarse-kosher-salt/"
              target="_blank" rel="noreferrer">Morton</a> son 1.2 g por 454 g. Redondeamos esa proporción hacia abajo.</p>
              : dish === "pescado" ? <p><a href="https://www.kikkoman.co.jp/homecook/tsushin/tips0071/"
                target="_blank" rel="noreferrer">Kikkoman</a> usa 1 % de sal en salmón fresco.
                Para probar en filetes empezamos con la mitad de esa proporción.</p>
              : <p>Referencias de sal: <a href="https://amazingribs.com/tested-recipes/spice-rubs-and-pastes/poultry-seasoning-recipe/"
              target="_blank" rel="noreferrer">Meathead</a> y <a href="https://www.chefsteps.com/guides-tools/brining-guide"
              target="_blank" rel="noreferrer">ChefSteps</a>.</p>}
          </details>}
        </>}
        {recipeId && total !== null && !matchesRecipe && <p role="status">Esta dosis no se pasará a la receta: el alimento o el corte no coinciden.</p>}
        {comparison !== null && comparison > batch && <p role="status">No alcanza un solo lote de {grams(batch)} para todo el alimento.</p>}
        <button type="button" className="action-red action-neutral lab-kitchen-clear"
          disabled={!trial.jar && !trial.blend && !trial.food && !trial.target && trial.dish === undefined && !trial.salted && trial.shellfish === undefined && !trial.cut}
          onClick={() => onTrialChange({ ...emptyTrial, repeat })}>Limpiar datos</button>
      </>}
    </div>
  </LabDialog>;
}
