import { useId } from "react";
import { ingredients } from "../data/ingredients";
import { LAB_BATCH_MAX_GRAMS, type LabSelection } from "./lab-formula";
import { foods } from "./lab-bases";
import { emptyTrial, firstUse, firstUseLimits, kitchenEstimate, type KitchenTrial, type WeightField } from "./lab-kitchen";
import { LabDialog } from "./lab-tools";
import "./lab-kitchen.css";

export type { KitchenTrial } from "./lab-kitchen";

type KitchenProps = {
  selection: LabSelection;
  heat: "directo" | "indirecto";
  food?: string;
  step?: number;
  trial: KitchenTrial | undefined;
  onTrialChange: (next: KitchenTrial) => void;
  onClose: () => void;
};

const weight = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
const grams = (value: number) => value < 0.01 ? "menos de 0.01 g" : `${weight.format(value)} g`;
const sampleWhy = {
  salted: "La sal de la marinada o del alimento ya cuenta. Prueba primero sin añadir más y valora una mezcla sin sal.",
  unsalted: "Tu mezcla no lleva sal. La intensidad de las especias no se puede deducir del peso del alimento.",
  unknown: "Falta una referencia de cantidad o intensidad para algún ingrediente.",
  finish: "La referencia de la flor de sal es para el acabado, no para sazonar antes de cocinar.",
  strong: "Las especias intensas pueden dominar antes de llegar al punto de sal.",
  scale: "La cantidad calculada es menor que la división de tu báscula. No redondees hacia arriba: usa una más precisa o calcula para una porción mayor.",
  other: "La referencia de sal para carnes no se aplica a este alimento.",
  shellfish: "No usamos la dosis del camarón para pulpo, almejas u otros mariscos.",
  incomplete: "Completa el lote antes de calcular.",
};

export default function LabKitchenPanel({
  selection, heat, food = "", step = 1, trial = emptyTrial, onTrialChange, onClose,
}: KitchenProps) {
  const id = useId();
  const { batch, errors, coverage, required, targetGrams } = kitchenEstimate(selection, trial);
  const dish = trial.dish ?? food;
  const label = foods.find(row => row.value === dish)?.label;
  const seafood = dish === "pescado" || dish === "mariscos";
  const shrimp = dish === "mariscos" && trial.shellfish === "camaron";
  const foodName = shrimp ? "camarón pelado" : label?.toLowerCase();
  const mild = selection.ids.every(id => ingredients.find(item => item.id === id)?.perfil_sensorial.picante === 0);
  const limits = firstUseLimits(dish, trial.shellfish);
  const portion = dish === "pescado" ? "un trozo de filete sin espinas"
    : dish === "mariscos" ? "una porción sin concha ni caparazón"
    : dish === "vegetales" ? "unas rebanadas del mismo grosor" : "una porción pequeña";
  const guide = firstUse(selection, ingredients, dish, targetGrams, Boolean(trial.salted), step, trial.shellfish);
  const noAddedSalt = selection.ids.every(id => {
    const item = ingredients.find(row => row.id === id);
    return item?.familia !== "Sal" && item?.perfil_sensorial.salado === 0;
  });
  const repeat = Boolean(trial.repeat);
  const total = repeat ? required : guide.reason === "estimate" ? guide.grams : null;

  function field(key: WeightField, text: string) {
    const input = `${id}-${key}`;
    return <div className="lab-kitchen-field">
      <label htmlFor={input}>{text} (g)</label>
      <input id={input} name={key} inputMode="decimal" autoComplete="off" value={trial[key]}
        placeholder={key === "target" ? "Ej. 1000" : undefined}
        aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? input + "-error" : undefined}
        onChange={event => onTrialChange({ ...trial, [key]: event.target.value })} />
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
          <p>Usa los pesos de una prueba que te gustó, con la misma mezcla, alimento y fuego {heat}.
            {seafood && " Compara solo pesos netos, escurridos y en el mismo estado."}</p>
          <div className="lab-kitchen-pair">
            {field("blend", "Mezcla usada")}
            {field("food", seafood ? "Alimento neto en la prueba" : "Alimento crudo en la prueba")}
          </div>
          {field("target", "Alimento por cocinar")}
          <div role="status">
            {coverage === null ? <p>Ingresa los dos pesos de tu prueba para ver cuánto rinde el lote.</p> :
              <p>El lote de {grams(batch)} alcanza para <strong>{grams(coverage)} de alimento</strong> aproximadamente.</p>}
            {required !== null && <p className="lab-kitchen-result">Mezcla total estimada: <strong>{grams(required)}</strong>.</p>}
            {required !== null && (required < step || Math.round(required * 100) % Math.round(step * 100) !== 0) &&
              <p>Tu báscula mide de {grams(step)} en {grams(step)}. Para repetir esa proporción, usa una más precisa.</p>}
          </div>
        </> : <>
          <div className="lab-kitchen-pair">
            <label>Alimento
              <select value={dish} onChange={event => onTrialChange({ ...trial, dish: event.target.value, shellfish: undefined })}>
                <option value="">Elige uno</option>
                {foods.map(row => <option key={row.value} value={row.value}>{row.label}</option>)}
              </select>
            </label>
            {field("target", "Alimento por cocinar")}
          </div>
          {dish === "mariscos" && <label>Tipo de marisco
            <select name="shellfish" value={trial.shellfish ?? ""}
              onChange={event => onTrialChange({ ...trial, shellfish: event.target.value === "camaron" ? "camaron"
                : event.target.value === "otro" ? "otro" : undefined })}>
              <option value="">Elige uno</option>
              <option value="camaron">Camarón crudo y pelado</option>
              <option value="otro">Otros mariscos</option>
            </select>
          </label>}
          <p>{dish === "pescado" ? "Pesa el filete crudo y escurrido, sin espinas."
            : dish === "mariscos" ? "Pesa solo la parte comestible, escurrida y sin concha ni caparazón."
            : dish === "vegetales" ? "Pesa la parte que vas a cocinar."
            : "Usa el peso en crudo, sin hueso. Si pesaste la pieza completa, descuenta el hueso."} 1 kg = 1000 g.</p>
          {mild && <p>Sin picante según el perfil de los ingredientes de esta mezcla.</p>}
          <label className="lab-kitchen-salted">
            <input type="checkbox" checked={Boolean(trial.salted)}
              onChange={event => onTrialChange({ ...trial, salted: event.target.checked })} />
            Ya tiene sal o marinada{seafood && ", viene en salmuera o ya está cocido"}
          </label>
          <div role="status">
            {!label ? <p>Elige el alimento para ver cómo empezar.</p> :
              guide.reason === "shellfish" && !trial.shellfish ? <p>Elige el tipo de marisco para ver cómo empezar.</p> :
              guide.reason === "weight" ? <p>Escribe el peso del alimento para calcular la cantidad de mezcla.</p> :
              guide.reason === "estimate" ? <>
                <p className="lab-kitchen-result">Para {grams(targetGrams!)} de {foodName}, empieza con
                  {" "}<strong>{grams(guide.grams)} de mezcla</strong> en total.</p>
                <p>Sal incluida: {grams(guide.saltGrams)} aprox. No la agregues por separado.</p>
                <p>Referencia que limita la dosis: {guide.limit.name} ({grams(guide.limit.gramsPerKg)}/kg).</p>
              </> : guide.reason === "scale" ? <p className="lab-kitchen-result">{sampleWhy.scale}</p>
              : <p className="lab-kitchen-result"><strong>Prueba en una porción.</strong>{" "}
                {guide.reason === "salted" && seafood
                  ? "La guía es para producto crudo sin sazonar. Prueba una porción ya cocida antes de añadir mezcla."
                  : guide.reason === "salted" && noAddedSalt
                  ? "Tu mezcla ya es sin sal añadida. Ten en cuenta la sal de la marinada o del alimento."
                  : sampleWhy[guide.reason]}
                {!!targetGrams && !errors.target && <> Para los {grams(targetGrams)} de {foodName}, usa «Repetir mi prueba» con los pesos que anotes.</>}
              </p>}
          </div>
          {label && guide.reason !== "weight" && guide.reason !== "scale" && !(seafood && trial.salted) &&
            !(guide.reason === "shellfish" && !trial.shellfish) && <section>
            <h3>Primera prueba a fuego {heat}</h3>
            <p>{guide.reason === "estimate"
              ? shrimp ? "Mezcla suavemente para cubrir los camarones con una capa fina."
                : "Reparte una capa fina por ambos lados. Puedes reservar parte de la mezcla para ajustar después."
              : guide.reason === "finish" || trial.salted
                ? `Pesa ${portion} y cocina sin añadir mezcla. Prueba una vez cocido y ajusta solo si hace falta.`
                : `Pesa ${portion}. Espolvorea una capa ligera y cocina. Prueba ya cocido antes de agregar más.`}
              {" "}{heat === "directo" ? "Vigila el dorado sobre la fuente de calor." : "Cocina fuera del calor directo."}
              {guide.reason === "estimate" && " Prueba una vez cocido antes de ajustar."}</p>
            {guide.reason !== "estimate" && <p>Para repetirlo, pesa el frasco antes y después de sazonar.
              Si tu báscula de {grams(step)} no detecta la diferencia, no añadas más para poder pesarla.
              Usa una báscula más precisa o mide el consumo de varias porciones iguales y anota su peso total.</p>}
          </section>}
          {guide.reason === "estimate" && limits && <details>
            <summary>¿Cómo se calculó?</summary>
            <p>Para la primera prueba, Lumbre sugiere hasta {grams(limits.blendPerKg)} de mezcla por kilo de {foodName}.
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
        {total !== null && total > batch && <p role="status">No alcanza un solo lote de {grams(batch)} para todo el alimento.</p>}
        <button type="button" className="action-red action-neutral lab-kitchen-clear"
          disabled={!trial.blend && !trial.food && !trial.target && !trial.dish && !trial.salted && !trial.shellfish}
          onClick={() => onTrialChange({ ...emptyTrial, repeat })}>Limpiar datos</button>
      </>}
    </div>
  </LabDialog>;
}
