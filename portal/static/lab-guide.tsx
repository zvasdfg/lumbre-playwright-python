import { useId, useState, type ReactNode } from "react";
import type { Ingredient } from "../data/ingredients";
import type { LabEditorDraft, LabSelection } from "./lab-formula";
import type { BalanceOptions } from "./lab-adjust";
import LabAdjustPanel from "./lab-adjust-panel";
import { foods } from "./lab-bases";
import LabKitchenPanel, { type KitchenTrial } from "./lab-kitchen-panel";
import "./lab-guide.css";

type LabGuideProps = {
  hasDraft: boolean;
  heat: LabEditorDraft["heat"];
  heatControl: ReactNode;
  onApply: (draft: LabEditorDraft, options: BalanceOptions) => void;
  onManual: () => void;
  onResume: () => void;
  illustration: (item: Ingredient) => ReactNode;
};

export default function LabGuide({ hasDraft, heat, heatControl, onApply, onManual, onResume, illustration }: LabGuideProps) {
  const id = useId();
  const [exploring, setExploring] = useState(false);
  const [food, setFood] = useState(foods[0]);
  const [dose, setDose] = useState<{ selection: LabSelection; step?: number; trial?: KitchenTrial }>();
  const open = !hasDraft || exploring;
  const intent = { axis: food.axis, food: food.value, before: food.amounts };
  const title = "Mezcla para " + food.label.toLowerCase();
  const manual = <button type="button" className="lab-guide-manual" onClick={onManual}>Crear desde cero</button>;

  return <section className="lab-guide" aria-label="Guía para crear un sazonador">
    {hasDraft && <div className="lab-guide-resume">
      <button type="button" className="action-red action-paper" onClick={() => {
        setExploring(false);
        // Measure the destination after the expanded guide has collapsed.
        window.requestAnimationFrame(onResume);
      }}>Retomar mi mezcla</button>
      <button type="button" className="lab-secondary-action" aria-expanded={open} aria-controls={id}
        onClick={() => setExploring(!exploring)}>{open ? "Cerrar guía" : "Abrir guía"}</button>
      {manual}
    </div>}
    <div id={id} hidden={!open}>
      {open && <div className="lab-guide-body">
        <div className="lab-guide-controls">
          <label className="lab-guide-food">¿Qué vas a cocinar?
            <select value={food.value} onChange={event =>
              setFood(foods.find(option => option.value === event.target.value) ?? foods[0])}>
              {foods.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          {!hasDraft ? heatControl : <span>Fuego {heat}</span>}
          {!hasDraft && manual}
        </div>
        <LabAdjustPanel key={food.value} selection={{ ids: Object.keys(food.amounts), amounts: food.amounts }}
          initial={{ step: 1 }} intent={intent} illustration={illustration}
          onDose={(selection, step) => setDose({ selection, step })}
          onApply={(selection, axis, options, levels) => onApply({
            selection, heat, title, intent: { ...intent, axis: axis ?? food.axis, banned: options.banned, step: options.step, levels },
          }, options)} />
      </div>}
    </div>
    {dose && <LabKitchenPanel selection={dose.selection} step={dose.step} heat={heat}
      food={food.value} trial={dose.trial} onTrialChange={trial => setDose({ ...dose, trial })}
      onClose={() => setDose(undefined)} />}
  </section>;
}
