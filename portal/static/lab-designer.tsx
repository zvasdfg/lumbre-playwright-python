import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ingredients, type Ingredient } from "../data/ingredients";
import { familyLabel } from "./ingredient-family-presentation";
import { createLabSearch, sensoryAxes, validAmounts, type LabIntent, type LabSelection } from "./lab-formula";
import { excludedIngredient, type BalanceOptions } from "./lab-adjust";
import { compareExclusion, exclusionGaps, recoverExclusion, type SourceFilter, type ExclusionPreview } from "./lab-exclusion";
import { foods } from "./lab-bases";
import { labPreset, labPresets } from "./lab-presets";
import { recipeDraft } from "./lab-preset-editor";
import { sensoryProfile } from "./lab-sensory";
import { toBatch } from "./lab-scale";
import { addToMix, designMix, designStarter, initialGoals, removeFromMix, simplifyMix, withinBlendLimits, type Goals } from "./lab-design";
import LabGoals from "./lab-goals";
import LabImpact from "./lab-impact";
import { inGoal } from "./lab-goal-status";
import { culinaryReview } from "./lab-culinary";
import { batchChanges } from "./lab-saturation";
import { alternatives, comparePriorities, reformulate, sourceChecks } from "./lab-alternatives";
import LabReformulation, { type ComparisonHandle } from "./lab-reformulation";
import { hasFirstUseDose, suggestionDose, type KitchenTrial } from "./lab-kitchen";
import LabScalePanel from "./lab-scale-panel";
import ModalBackdrop from "./modal-backdrop";
import "./lab-designer.css";

const catalog = new Map(ingredients.map(item => [item.id, item]));
const search = createLabSearch(ingredients, familyLabel);
const empty: LabSelection = { ids: [], amounts: {} };
const grams = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
type Snapshot = { selection: LabSelection; intent?: LabIntent };
type Props = Snapshot & {
  step: number; heat: "directo" | "indirecto"; heatControl: ReactNode; nameField: ReactNode; save: ReactNode;
  illustration: (item: Ingredient) => ReactNode; plate: (item: Ingredient) => ReactNode;
  onChange: (next: LabSelection, intent?: LabIntent) => void;
  onClear: () => void; onDose: () => void; doseSummary?: string; trial?: KitchenTrial;
  hydrated: boolean; presetError: string;
  onPreset: (id: number) => void;
  onRecipe: (mode: "original" | "apply", trigger: HTMLElement) => void;
};

function filtered(source: LabSelection, options: BalanceOptions) {
  const ids = source.ids.filter(id => !excludedIngredient(catalog.get(id)!, options));
  if (!ids.length) return empty;
  if (ids.length === 1) return { ids, amounts: { [ids[0]]: 100 } };
  return toBatch({ ids, amounts: source.amounts }, options.step);
}

export default function LabDesigner({ selection, intent, step, heat, heatControl, nameField, save, illustration, plate, onChange, onClear, onDose,
  hydrated, presetError, onPreset, onRecipe, doseSummary, trial }: Props) {
  const food = foods.find(f => f.value === intent?.food) ?? foods[0];
  const preset = labPreset(intent?.recipeId);
  const baseline = useMemo(() => preset && sensoryProfile(
    ingredients.filter(item => item.id in preset.amounts), preset.amounts), [preset]);
  const { banned, onlySelected, noHeat, noSalt, freeBase, heatSource, citrusSource } = intent ?? {};
  const options = useMemo(() => ({ step, banned, onlySelected, noHeat, noSalt, freeBase, heatSource, citrusSource, recipeId: preset?.recipeId, food: food.value }),
    [step, banned, onlySelected, noHeat, noSalt, freeBase, heatSource, citrusSource, preset, food.value]);
  const { ids, amounts } = selection;
  const ready = validAmounts(ids, amounts, "g");
  const legacy = ids.length > 1 && !ready;
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [inspected, setInspected] = useState<Ingredient>();
  const [notice, setNotice] = useState("");
  const [restoreError, setRestoreError] = useState("");
  const [undo, setUndo] = useState<Snapshot>();
  const gesture = useRef<{ axis: string; base: Snapshot } | null>(null);
  const plots = useRef<HTMLDivElement>(null);
  const [focusRequest, setFocusRequest] = useState<{ axis: string }>();
  const output = useRef<HTMLDivElement>(null);
  const suggestions = useRef<HTMLDivElement>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  const comparison = useRef<ComparisonHandle>(null);
  const applied = useRef(false);
  // The accepted card is removed. Move focus to a stable confirmation
  // instead of leaving the next keystroke at the top of the document.
  useLayoutEffect(() => {
    if (!applied.current) return;
    applied.current = false;
    confirmation.current?.focus({ preventScroll: true });
    confirmation.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [selection]);
  function jump(node: HTMLElement | null) {
    node?.focus({ preventScroll: true });
    node?.scrollIntoView({ block: "start", behavior: "instant" });
  }
  function jumpToSuggestions() {
    jump(suggestions.current);
    // Keep the heading and warnings in view when they fit. On short screens
    // reveal the full first offer, not just its illustration above the fold.
    const card = suggestions.current?.querySelector<HTMLElement>(".design-suggestion");
    if (!card || card.getBoundingClientRect().bottom <= window.innerHeight) return;
    // "nearest" aligns the bottom even if that hides the ingredient behind
    // the fixed header. On short screens start at the title, not the button.
    card.scrollIntoView({ block: "start", behavior: "instant" });
  }
  const results = useMemo(() => search(query), [query]);
  const goals = intent?.targets ?? initialGoals(ingredients, ready ? selection : empty);
  // Older drafts stored ten numeric targets but no neutral state.
  const priorities = intent?.priorities ?? (intent?.targets ? sensoryAxes : []);
  const hasTarget = priorities.length > 0;
  const canEstimate = ready && hasFirstUseDose(selection, ingredients, food.value);
  const actual = useMemo(() => ready ? sensoryProfile(ids.map(id => catalog.get(id)!), amounts) : [], [selection, ready]);
  const result = useMemo(() => designMix(ingredients, legacy ? empty : selection, goals,
    { ...options, priorities, heat, keepWeights: true }, food.value),
    [selection, goals, options, priorities, heat, food.value, legacy]);
  const review = ready ? culinaryReview(ingredients, selection, goals, priorities, food.value, heat, baseline) : undefined;
  const canApply = ready && !review?.weak && withinBlendLimits(ingredients, selection, goals, { ...options, priorities, heat });
  const reached = ready && !review?.weak && result.reached;
  const proposed = useMemo(() => alternatives(ingredients, selection, goals,
    { ...options, priorities, heat, trial }, result.suggestions), [selection, goals, options, priorities, heat, result, trial]);
  const proposals = proposed.filter(s => (!reached || s.kind === "balance") &&
    !ids.includes(s.id) && !excludedIngredient(catalog.get(s.id)!, options));
  const labels = comparePriorities(ingredients, proposals, baseline, goals, priorities);
  const declined = !reached && !proposals.length && result.suggestions.length > 0;
  const checkSources = (mix: LabSelection) => sourceChecks(ingredients, mix, goals, { ...options, priorities });
  const pendingSources = ready ? checkSources(selection).filter(c => !c.matches) : [];
  const needsSource = pendingSources.length > 0;
  const sourceProposal = needsSource && proposals.find(({ next }) => checkSources(next).every(c => c.matches));
  const note = proposals.length ? result.guidance ?? result.note : declined
    ? [result.guidance, "El cambio afectaría demasiado otros sabores para la mejora que aporta."].filter(Boolean).join(" ")
    : result.note;
  const gaps = actual.filter(row => priorities.includes(row.axis) && row.score !== null &&
    !inGoal(row.score, goals[row.axis]))
    .sort((a, b) => Math.abs(b.score! - goals[b.axis]) - Math.abs(a.score! - goals[a.axis]));
  const displaced = preset && ready && Object.entries(preset.amounts)
    .filter(([id, g]) => amounts[id] > 0 && catalog.get(id)?.familia !== "Sal" && amounts[id] <= g * .6 && g - amounts[id] >= 5)
    .sort(([a, ga], [b, gb]) => (gb - amounts[b]) - (ga - amounts[a]))[0];
  const changes = useMemo(() => {
    const base = preset ? { ids: Object.keys(preset.amounts), amounts: preset.amounts } : undo?.selection;
    if (!base || !ready) return;
    return batchChanges(ingredients, base, selection, { food: food.value, recipeId: preset?.recipeId, trial, step });
  }, [selection, preset, undo, food.value, trial, step, ready]);
  const { saltDelta, capped = [] } = changes ?? {};
  const simpler = ready && simplifyMix(ingredients, selection, goals, { ...options, priorities });
  const simplerDose = simpler ? suggestionDose(selection, simpler.next, ingredients, trial, food.value, step, preset?.recipeId, priorities) : undefined;
  const showGuidance = !legacy && (hasTarget || ids.length > 0);
  const canCompare = !onlySelected && ready && (gaps.length > 0 || needsSource) && priorities.some(k => goals[k] > 0);
  // A cheaper ingredient swap has precedence. Search for a different base
  // only after the pointer settles, never while dragging a radar handle.
  const searchKey = JSON.stringify([selection, goals, priorities, options, heat, trial]);
  type Choice = ReturnType<typeof reformulate>;
  const [found, setFound] = useState<{ key: string; best?: Choice; noSalt?: Choice; noHeat?: Choice }>();
  useEffect(() => {
    if (!canCompare) return;
    const timer = setTimeout(() => {
      const context = { ...options, priorities, heat, trial };
      const hits = proposals.some(({next}) => !exclusionGaps(ingredients, next, goals, priorities).length &&
        checkSources(next).every(c => c.matches));
      const best = hits ? undefined : reformulate(ingredients, selection, goals, context);
      const without = (axis: string, key: SourceFilter) => priorities.includes(axis) && goals[axis] === 0
        ? compareExclusion(ingredients, selection, goals, context, key) : undefined;
      setFound({ key: searchKey, best: best?.hits === priorities.length ? best : undefined,
        noSalt: without("salado", "noSalt"), noHeat: without("picante", "noHeat") });
    }, 120);
    return () => clearTimeout(timer);
  }, [canCompare, searchKey]);
  const matches = canCompare && found?.key === searchKey ? found : undefined;
  const best = matches?.best;
  const bestDose = best && suggestionDose(selection, best.next, ingredients, trial, food.value, step, preset?.recipeId, priorities);
  const showSuggestions = showGuidance && !onlySelected && (ids.length < 12 || proposals.length > 0) && (!simpler || proposals.length > 0);
  // Preview a complete batch without mutating the user's tray. Only explicit
  // acceptance makes it a draft. No automatic counterpoint once a pair exists.
  const starter = useMemo(() => {
    if (ids.length) return;
    const best = designStarter(ingredients, goals, { ...options, priorities, heat }, food.value);
    if (!best) return;
    const check = culinaryReview(ingredients, best, goals, priorities, food.value, heat);
    if (check.weak) return;
    return { batch: best, caution: check.caution, readings: sensoryProfile(best.ids.map(id => catalog.get(id)!), best.amounts)
      .filter(row => priorities.includes(row.axis)) };
  }, [ids.length, priorities, goals, options, heat, food.value]);
  const current: LabIntent = { ...options, priorities, axis: intent?.axis, targets: goals, food: food.value };
  const sample = filtered({ ids: Object.keys(food.amounts), amounts: food.amounts }, options);

  function commit(next: LabSelection, preferences: LabIntent, message = "") {
    gesture.current = null;
    setUndo({ selection, intent });
    setRestoreError("");
    setNotice(message);
    onChange(next, preferences);
  }

  function restore() {
    if (!preset) return;
    const result = recipeDraft(preset, ingredients, options, ids, heat);
    if ("error" in result) return setRestoreError(result.error);
    commit(result.draft.selection, result.draft.intent!,
      result.omitted.length ? "Base restaurada sin " + result.omitted.join(", ") + "." : "Base original restaurada.");
  }

  function toggleBase(protect: boolean) {
    const prefs = { ...current, freeBase: !protect };
    const next = ready && hasTarget ? designMix(ingredients, selection, goals,
      { ...prefs, priorities, onlySelected: true, heat }, food.value).mix : selection;
    commit(next, prefs, protect ? "Se protege la base sin reponer ingredientes retirados."
      : "Más margen para ajustar las proporciones. Se mantienen tus restricciones.");
  }

  function move(axis: string, value: number | null) {
    const nextGoals = { ...goals, [axis]: value ?? 0 };
    const active = sensoryAxes.filter(k => k === axis ? value !== null : priorities.includes(k));
    if (value === null || !priorities.includes(axis)) gesture.current = null;
    // Always solve from the start of the gesture. Intermediate pointer events
    // must not compound rounding, reselect a spice or overwrite another goal.
    if (gesture.current?.axis !== axis) {
      const base = { selection, intent };
      gesture.current = { axis, base };
      setUndo(base);
    }
    const base = gesture.current.base.selection;
    const next = ready ? designMix(ingredients, base, nextGoals, { ...options, priorities: active, onlySelected: true }, food.value).mix : selection;
    const sameSet = next.ids.length === ids.length && ids.every(id => next.ids.includes(id));
    setNotice("");
    setRestoreError("");
    onChange(sameSet && validAmounts(next.ids, next.amounts, "g") ? next : selection,
      { ...current, axis: value === null ? active.at(-1) : axis, priorities: active, targets: nextGoals });
  }

  function restrictedGoals(next: BalanceOptions) {
    const targets = { ...goals };
    if (next.noSalt) targets.salado = 0;
    if (next.noHeat) targets.picante = 0;
    const kept = priorities.filter(k => !(k === "salado" && next.noSalt || k === "picante" && next.noHeat));
    return { targets, kept };
  }

  function previewExclusion(key: SourceFilter): ExclusionPreview | undefined {
    const next = { ...options, [key]: true };
    const { targets, kept } = restrictedGoals(next);
    const plan = recoverExclusion(ingredients, selection, targets, { ...next, priorities: kept, heat });
    if (!ready) return;
    const batch = plan ?? filtered(selection, next);
    const pending = batch && plan !== null ? exclusionGaps(ingredients, batch, targets, kept) : [];
    const axis = key === "noSalt" ? "salado" : "picante";
    const compare = canCompare && priorities.includes(axis) && goals[axis] === 0 &&
      (plan === null || pending.some(r => !(next.noHeat && r.axis === "ahumado")))
      ? () => comparison.current?.compare(key) : undefined;
    if (plan === undefined && !pending.length) return;
    const added = plan?.ids.filter(id => !ids.includes(id)) ?? [];
    const change = plan === null ? "Al excluir no se podrán completar 100 g dentro de los límites recomendados. Podrás seguir editando el lote."
      : !plan ? "" : added.length ? "Para completar 100 g, al excluir también añadirás " +
        added.map(id => catalog.get(id)!.nombre + " (" + grams.format(plan.amounts[id]) + " g)").join(", ") + "."
      : "Se ajustarán los gramos de los ingredientes restantes para respetar sus límites.";
    const effect = pending.map(r => r.label + " quedará en " + grams.format(r.score) +
      " (meta " + grams.format(targets[r.axis]) + ").").join(" ");
    const other = compare && matches?.[key];
    const comparisonDetail = other && "Otra base sin " + (key === "noSalt" ? "sal" : "picante") + ": " +
      other.hits + " de " + priorities.length + " metas en rango. " +
      pending.map(r => r.label + " " + grams.format(other.scores[r.axis]) + " (meta " + grams.format(targets[r.axis]) + ").").join(" ");
    return { detail: [change, effect].filter(Boolean).join(" "), apply: () => configure(next, plan ?? undefined), compare, comparisonDetail };
  }

  function configure(next: BalanceOptions, recovery?: LabSelection) {
    const revised = recovery ?? filtered(selection, next);
    if (!revised) return setNotice("Adapta el borrador a 100 g antes de cambiar las restricciones.");
    const removed = ids.filter(id => !revised.ids.includes(id)).map(id => catalog.get(id)!.nombre);
    const added = revised.ids.filter(id => !ids.includes(id)).map(id => catalog.get(id)!.nombre);
    const { targets, kept } = restrictedGoals(next);
    commit(revised, { ...current, ...next, targets, priorities: kept,
      axis: current.axis && kept.includes(current.axis) ? current.axis : kept.at(-1) },
      (removed.length ? "Se excluyó: " + removed.join(", ") + "." : "") +
      (added.length ? " Para completar 100 g se añadió: " + added.join(", ") + ". Puedes deshacer el cambio." : "") +
      (removed.length && revised.ids.length < 2 ? " Con estas restricciones faltan ingredientes para completar 100 g dentro de los límites recomendados." : ""));
  }

  function add(id: string, proposal?: LabSelection, doseChange?: string) {
    const next = proposal ?? addToMix(ingredients, selection, id, options);
    if (!next || excludedIngredient(catalog.get(id)!, options) || ids.includes(id) || next.ids.length > 12) return;
    setQuery("");
    const fitted = !proposal && hasTarget
      ? designMix(ingredients, next, goals, { ...options, priorities, onlySelected: true }, food.value).mix : next;
    applied.current = Boolean(proposal);
    const removed = selection.ids.find(key => !fitted.ids.includes(key));
    const additions = fitted.ids.filter(key => !ids.includes(key)).map(key => catalog.get(key)!.nombre);
    commit(fitted, current, (removed ? "Sustituiste " + catalog.get(removed)!.nombre + " por " : "Añadiste ") +
      additions.join(" y ") + "." + (doseChange ? " " + doseChange : ""));
  }

  function remove(id: string) {
    const next = ids.length === 1 ? empty : removeFromMix(selection, id, step);
    if (next) commit(next, current, "Retiraste " + catalog.get(id)!.nombre + ".");
  }

  function adapt() {
    const repaired = Object.fromEntries(ids.map(id => [id, amounts[id] > 0 && amounts[id] <= 200 ? amounts[id] : 1]));
    const next = toBatch({ ids, amounts: repaired }, step);
    if (next) commit(next, current, "Borrador adaptado. La ficha original no cambió.");
  }

  const canAdd = (item: Ingredient) => !legacy && !ids.includes(item.id) && ids.length < 12 && !excludedIngredient(item, options);
  const art = (item: Ingredient) => <button type="button" className="design-art"
    aria-label={"Ver ficha de " + item.nombre} onClick={() => setInspected(item)}>
    <span aria-hidden="true">{illustration(item)}</span>
  </button>;

  const excluded = preset ? Object.keys(preset.amounts).filter(id => excludedIngredient(catalog.get(id)!, options)) : [];
  return <section className="lab-designer" aria-label="Diseñador de sazonadores" data-preset-id={preset?.recipeId}>
    <div className="design-controls">
      <label className="design-preset">Receta de partida
        <select value={preset?.recipeId ?? ""} disabled={!hydrated}
          onChange={event => event.target.value ? onPreset(Number(event.target.value)) : onClear()}>
          <option value="">Crear desde cero</option>
          {labPresets.map(item => <option key={item.recipeId} value={item.recipeId}>{item.title}</option>)}
        </select>
      </label>
      {!preset && <label>¿Qué vas a cocinar?
        <select value={food.value} onChange={event => {
          commit(selection, { ...current, food: event.target.value });
        }}>{foods.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}</select>
      </label>}
      {heatControl}
      {preset ? <button type="button" className="action-red action-inverse"
        onClick={event => onRecipe("original", event.currentTarget)}>Ver receta original</button>
      : !ids.length && !hasTarget ? <button type="button" className="action-red action-inverse"
        disabled={onlySelected || !sample || sample.ids.length < 2} onClick={() => {
          if (!sample) return;
          // Removing a vetoed ingredient can push the remaining example
          // above its design range. Fit it before deriving displayed goals.
          const fitted = designMix(ingredients, sample, initialGoals(ingredients, sample),
            { ...options, priorities: sensoryAxes, onlySelected: true }, food.value).mix;
          const targets = initialGoals(ingredients, fitted);
          commit(fitted, { ...current, axis: food.axis, targets, priorities: sensoryAxes.filter(k => targets[k] > 0) },
            "Ejemplo de " + food.label.toLowerCase() + ". Personaliza las barras o quita ingredientes.");
        }}>Usar ejemplo</button> : <button type="button" className="action-red action-inverse" onClick={onClear}>Empezar de nuevo</button>}
      {/* Keep this row until a batch exists: removing it at the first
          nonzero pointer sample would move the radar under the pointer. */}
      {!preset && !ids.length && (onlySelected || !sample || sample.ids.length < 2) &&
        <small>El ejemplo de {food.label.toLowerCase()} no está disponible con estas restricciones.</small>}
    </div>
    {presetError && <p className="design-preset-error" role="alert">{presetError}</p>}
    <div className="design-canvas">
      {preset && <div className="design-base">
        <div><strong>Base original: {preset.profile}</strong>
          <small>Base experimental de 100 g · No es la fórmula comercial.</small>
          <label className="design-preserve"><input type="checkbox" checked={!freeBase}
            aria-describedby="base-scope" onChange={e => toggleBase(e.target.checked)} />
            Conservar la sazón base</label>
          <small id="base-scope">Limita los cambios de sal y condimentos. Tus metas de sal y exclusiones tienen prioridad.</small>
          {restoreError && <small role="alert">{restoreError}</small>}
          {excluded.length > 0 && <small>Se excluyó: {excluded.map(id => catalog.get(id)!.nombre).join(", ")}.</small>}
        </div>
        <button type="button" className="action-red action-neutral" onClick={restore}>Restaurar original</button>
      </div>}
      <div className="design-settings lab-mixer">
        <LabScalePanel selectedIds={ids} options={options} onChange={configure} previewExclusion={previewExclusion} />
      </div>
      <div className="design-layout">
        <div className="design-plots" ref={plots} tabIndex={-1}
          onPointerUp={() => { gesture.current = null; }}
          onPointerCancel={() => { gesture.current = null; }}
          onKeyUp={() => { gesture.current = null; }}
          onBlur={() => { gesture.current = null; }}>
          <LabGoals goals={goals} actual={actual} baseline={baseline} priorities={priorities} onChange={move} focusRequest={focusRequest}
            previewExclusion={previewExclusion}
            onExclude={(axis, enabled) => configure({ ...options, ...(axis === "salado" ? { noSalt: enabled } : { noHeat: enabled }) })}
            onHeatSource={source => commit(selection, { ...current, heatSource: source })}
            onCitrusSource={source => commit(selection, { ...current, citrusSource: source })}
            suggestions={ready && showSuggestions ? proposals : []}
            selection={selection} options={options} lastAxis={intent?.axis} />
          {best && <button type="button" className="action-red action-neutral design-other" onClick={() => comparison.current?.compare()}>
            Comparar otra fórmula · {best.hits}/{priorities.length} en rango ↓
          </button>}
          <div className="design-hops">
            <button type="button" className="design-hop design-go-mix action-red action-ink" onClick={() => jump(output.current)}>
              {ready ? "Ver mezcla" : starter ? "Ver propuesta" : "Elegir ingredientes"} ↓
            </button>
            {showSuggestions && proposals.length > 0 && <button type="button"
              className="design-hop design-go-suggestions action-red action-neutral" onClick={jumpToSuggestions}>
              Ver sugerencias ({proposals.length}) ↓
            </button>}
          </div>
        </div>
        <div className="design-output" ref={output} tabIndex={-1} role="region" aria-label="Tu sazonador">
          <div className="design-output-head"><h3>Tu sazonador</h3>
            {undo && <button type="button" className="design-link" onClick={() => {
              gesture.current = null; setRestoreError(""); onChange(undo.selection, undo.intent); setUndo(undefined); setNotice("Cambio deshecho.");
            }}>Deshacer</button>}
          </div>
          {legacy && <div className="design-warning">
            <p>Este borrador aún no suma 100 g. Puedes adaptar las proporciones sin modificar la ficha guardada. Los campos sin peso válido parten de 1 g.</p>
            <button type="button" className="action-red action-ink" onClick={adapt}>Adaptar a 100 g</button>
          </div>}
          {starter && <section className="design-starter" aria-label="Propuesta de 100 g">
            <h4>Propuesta · 100 g</h4>
            {starter.batch.ids.map(id => <div key={id}>
              <span>{catalog.get(id)!.nombre}</span><strong>{grams.format(starter.batch.amounts[id])} g</strong>
            </div>)}
            <p>Estimación: {starter.readings.map(row => row.label + " " + row.score + "/5").join(" · ")}</p>
            {starter.caution && <p className="design-warning">{starter.caution}</p>}
            {checkSources(starter.batch).filter(c => !c.matches).map(c =>
              <p key={c.label} className="design-warning">{c.label} en esta propuesta.</p>)}
            {result.note && <p className="design-warning">{result.note}</p>}
            <button type="button" className="action-red action-ink"
              onClick={() => commit(starter.batch, current, "Propuesta aceptada. Sigue ajustando las barras.")}>Usar esta propuesta</button>
          </section>}
          {!ids.length && !starter && <p className="design-empty">{onlySelected
            ? "Usa «Buscar ingrediente» para elegir los que tienes. No sugeriremos otros ingredientes."
            : hasTarget
            ? "Elige al menos dos ingredientes. Solo añadiremos los que aceptes."
            : "Elige una receta de partida o mueve una barra para ver sugerencias."}</p>}
          {ready && <div className="design-name">{nameField}</div>}
          {ids.length > 0 && <table className="design-recipe" aria-label="Ingredientes elegidos">
            <tbody>{ids.map(id => {
              const item = catalog.get(id)!;
              return <tr key={id} data-ingredient-id={id}>
                <th scope="row"><span>{art(item)}{item.nombre}</span></th>
                <td data-grams={ready ? amounts[id] : undefined}>{ids.length === 1 ? "—" : Number.isFinite(amounts[id]) ? grams.format(amounts[id]) + " g" : "—"}</td>
                <td><button type="button" className="design-remove" disabled={legacy} aria-label={"Retirar " + item.nombre} onClick={() => remove(id)}>×</button></td>
              </tr>;
            })}</tbody>
            {ready && <tfoot><tr><th scope="row">Total del lote</th><td>100 g</td><td /></tr></tfoot>}
          </table>}
          {ready && <div className="design-save">{save}</div>}
          {review?.caution && <p className="design-warning design-kitchen-check">{review.caution}</p>}
          {capped.length > 0 && <div className="design-saturation">
            <strong>5/5 es el tope de la gráfica.</strong> {preset ? "Original" : "Anterior"} → actual:
            {capped.map(({ axis, label, changes: [first, ...others] }) => <div key={axis}>
              <b>{label}</b> · {first.text}
              {others.length > 0 && <details>
                <summary>Otros cambios en {label.toLowerCase()} ({others.length})</summary>
                {others.map(row => <div key={row.id}>{row.text}</div>)}
              </details>}
            </div>)}
          </div>}
          {(saltDelta || displaced) && <p className="design-delta">{saltDelta}
            {displaced && <span> Baja frente a la base: {catalog.get(displaced[0])?.nombre}{" "}
              {grams.format(displaced[1])} → {grams.format(amounts[displaced[0]])} g por lote.</span>}
          </p>}
          {ids.length === 1 && <p>Elige otro ingrediente para repartir los 100 g.</p>}
          {preset && ready && !canApply && <p className="design-warning" role="status">
            No puedes usar este lote en la receta hasta completar 100 g dentro de los límites recomendados.
            {onlySelected ? " Revisa «Solo mis ingredientes» o elige otra base." : " Ajusta los ingredientes o revisa las restricciones."}
          </p>}
          {ready && <div className="design-dose">
            <button className="action-red action-neutral" type="button" onClick={() => {
              setNotice("");
              onDose();
            }}>Calcular dosis</button>
            {doseSummary ? <strong className="design-dose-summary" role="status">{doseSummary}</strong> : <small>{canEstimate
              ? "100 g es el lote. Calcula cuánto usar según el peso del alimento."
              : "Sin dosis automática. Te guiamos para probar una porción con tu báscula."}</small>}
            {preset && canApply && <button className="action-red action-ink design-use-recipe" type="button"
              onClick={event => onRecipe("apply", event.currentTarget)}>Usar en mi receta</button>}
          </div>}
          <div role="status" className="design-note" tabIndex={-1} ref={confirmation}>{notice}</div>
          {simpler && <details key={simpler.item.id} className="design-simplify">
            <summary>Simplificar: retirar {grams.format(amounts[simpler.item.id])} g de {simpler.item.nombre}</summary>
            <LabImpact current={selection} next={simpler.next} goals={goals} active={priorities} dose={simplerDose} />
            <button type="button" className="action-red action-neutral" aria-describedby={"impact-" + simpler.item.id}
              onClick={() => {
                applied.current = true;
                commit(simpler.next, current, "Retiraste " + simpler.item.nombre + ". Se redistribuyeron los 100 g." +
                  (simplerDose ? " " + simplerDose.text : ""));
              }}>Aplicar sin {simpler.item.nombre}</button>
          </details>}
          {showGuidance && (showSuggestions || result.note || reached || gaps.length > 0 || canCompare) && <div className="design-suggestions" tabIndex={-1} ref={suggestions}
            role="region" aria-label="Sugerencias">
            {reached && !needsSource && <p className="design-reached" role="status"><strong>Tu mezcla ya está en la meta.</strong>{" "}
              Margen de 0.1 sobre 5; el cero debe ser exacto. Puedes guardarla, {canEstimate ? "calcular la dosis" : "probar una porción"} o seguir ajustando.</p>}
            {needsSource && <p className="design-warning" role="status">
              <strong>{reached ? "Intensidad lograda, fuente pendiente." : "Fuente pendiente."}</strong>{" "}
              {pendingSources.map(c => c.label + ". ").join("")}
              {sourceProposal ? "Para cambiar la fuente, revisa la propuesta con " + catalog.get(sourceProposal.id)!.nombre + "."
                : onlySelected ? "«Solo mis ingredientes» limita las opciones."
                : best ? "Revisa la otra fórmula antes de cambiar tu lote."
                : "Puedes conservar el lote o revisar tus restricciones."}
            </p>}
            {showSuggestions && (!reached || proposals.length > 0) &&
              <h4>{starter ? "Sugerencias individuales" : reached && !needsSource ? "Contraste opcional" : "Sugerencias"}</h4>}
            {best && <div className="design-best">
              <strong>Otra fórmula · {best.hits} de {priorities.length} metas en rango</strong>
              <p>{actual.filter(r => priorities.includes(r.axis)).map(r => `${r.label} ${grams.format(r.score ?? 0)} → ${grams.format(best.scores[r.axis])} (meta ${grams.format(goals[r.axis])})`).join(" · ")}</p>
              <p>{best.next.ids.map(id => catalog.get(id)!.nombre + " " + grams.format(best.next.amounts[id]) + " g").join(" · ")}</p>
              {bestDose && <p>{bestDose.text}</p>}
              <button type="button" className="design-link" onClick={() => comparison.current?.compare()}>
                Ver qué cambia antes de reemplazar el lote ↓
              </button>
            </div>}
            {!reached && gaps.length > 0 && (priorities.length > 1 || !proposals.length || goals[gaps[0].axis] === 0) && <div className="design-next">
              <strong>{gaps.length === 1 ? "Meta pendiente" : gaps.length + " metas pendientes"} · </strong>
              {gaps[0].label} {grams.format(gaps[0].score!)} (meta {grams.format(goals[gaps[0].axis])}).
              {priorities.length > 1 && " Son valores de tu lote actual, no de las propuestas."}
              {gaps.some(row => goals[row.axis] === 0) && <div>
                «Mínimo» conserva los ingredientes. Para llegar a cero, retira o excluye las fuentes de ese rasgo.
              </div>}
              {gaps.length > 1 && <details>
                <summary>Ver las demás metas pendientes</summary>
                {gaps.slice(1).map(r => <div key={r.axis}>{r.label} {grams.format(r.score!)} (meta {grams.format(goals[r.axis])})</div>)}
              </details>}
              {!best && !proposals.length && !simpler && <div>
                {onlySelected ? "«Solo mis ingredientes» limita las opciones. " : "Sin sugerencias individuales para este lote. "}
                Puedes conservar la mezcla o ajustar la barra.
                {" "}
                <button className="design-link" type="button" onClick={() => setFocusRequest({ axis: gaps[0].axis })}>
                  Ajustar {gaps[0].label} ↑
                </button>
              </div>}
            </div>}
            {!starter && note && <p className="design-warning">{note}
              {ready && priorities.includes("terroso") && goals.terroso === 0 && goals.ahumado > 0 && <strong> Terroso en la mezcla: {actual.find(a => a.axis === "terroso")?.score ?? "sin dato"}/5.</strong>}
            </p>}
            {showSuggestions && <>
              {proposals.map(({ id, reason, next, kind }) => {
                const item = catalog.get(id)!;
                const sources = next.ids.length > 1 ? checkSources(next).map(c => c.label) : [];
                const summary = [labels[id], ...sources].filter(Boolean).join(" · ");
                const dose = suggestionDose(selection, next, ingredients, trial, food.value, step, preset?.recipeId, priorities);
                const caution = next.ids.length >= 2 && culinaryReview(ingredients, next, goals, priorities, food.value, heat, baseline).caution;
                return <div className="design-suggestion" data-ingredient-id={id} key={id}>
                  {art(item)}
                  <div><strong>{item.nombre}{next.ids.length > 1 ? " · " + grams.format(next.amounts[id]) + " g" : ""}</strong>
                    {summary && <p><b>{summary}</b></p>}
                    <p>{kind === "balance" && !needsSource ? "Para equilibrar: " : ""}{reason}</p>
                    {caution && caution !== review?.caution && <p className="design-warning">{caution}</p>}
                  </div>
                  <LabImpact current={selection} next={next} goals={goals} active={priorities} dose={dose} />
                  <button className="action-red action-neutral" type="button"
                    aria-label={(ready ? "Aplicar cambio: " : "Añadir ") + item.nombre}
                    aria-describedby={next.ids.length > 1 ? "impact-" + id : undefined}
                    onClick={() => add(id, next, dose?.text)}>{ready ? "Aplicar cambio" : "Añadir"}</button>
                </div>;
              })}
              {!reached && !gaps.length && !proposals.length && !simpler && !note && !canCompare && <p>{result.minorOnly
                ? "No hay un cambio que justifique añadir otro ingrediente. Puedes conservar tu mezcla o ajustar las barras."
                : preset && !freeBase && hasTarget && ready ? "Para dar más margen a las proporciones, desmarca «Conservar la sazón base»."
                : "No hay otra sugerencia compatible. Puedes cambiar las restricciones o buscar un ingrediente."}</p>}
            </>}
            {canCompare && <LabReformulation ref={comparison} key={searchKey} recommended={best}
              selection={selection} goals={goals} options={{ ...options, priorities, heat, trial }} trial={trial}
              accept={(next, doseText, filter) => {
                applied.current = true;
                if (filter) {
                  const prefs = { ...options, [filter]: true, freeBase: true };
                  const { targets, kept } = restrictedGoals(prefs);
                  commit(next, { ...current, ...prefs, targets, priorities: kept,
                    axis: current.axis && kept.includes(current.axis) ? current.axis : kept.at(-1) },
                    "Fórmula aplicada " + (filter === "noSalt" ? "sin sal." : "sin picante.") + (doseText ? " " + doseText : ""));
                  return;
                }
                commit(next, { ...current, freeBase: true }, "Reformulación aplicada. Conservamos tus metas y restricciones." +
                  (doseText ? " " + doseText : ""));
              }} />}
          </div>}
          {ids.length === 12 && <p role="status">Límite de 12 ingredientes. Retira uno para añadir otro.</p>}
          <details className="design-search" onToggle={event => setSearchOpen(event.currentTarget.open)}>
            <summary>Buscar ingrediente</summary>
            <input aria-label="Buscar ingrediente" placeholder="Ej. paprika, ajo, pimienta" type="search" value={query}
              onChange={event => setQuery(event.target.value)} />
            {!results.length && <p role="status">{/mascabado|mascavado|piloncillo/i.test(query)
              ? "No hay mascabado. Prueba buscar azúcar morena como alternativa."
              : "Sin coincidencias. Prueba otro nombre."}</p>}
            <div className="design-list">
              {searchOpen && results.map(item => <div className="design-option" data-ingredient-id={item.id} key={item.id}>
                {art(item)}
                <span>{item.nombre}</span>
                <button type="button" className="action-red action-neutral" disabled={!canAdd(item)}
                  aria-label={"Agregar " + item.nombre} onClick={() => add(item.id)}>
                  {ids.includes(item.id) ? "En uso" : excludedIngredient(item, options) ? "Excluido" : "Agregar"}
                </button>
              </div>)}
            </div>
          </details>
          <button type="button" className="design-hop design-link" onClick={() => jump(plots.current)}>Volver a las barras ↑</button>
        </div>
      </div>
    </div>
    {inspected && <ModalBackdrop className="modal-backdrop" labelledBy="ingredient-title" onClose={() => setInspected(undefined)}>
      <section className="modal ingredient-sheet">
        <button className="modal-close" type="button" onClick={() => setInspected(undefined)} aria-label="Cerrar ficha">×</button>
        <div className="ingredient-sheet-intro">
          <h2 id="ingredient-title">{inspected.nombre}</h2>
          <span className="ingredient-family">{familyLabel(inspected.familia)}</span>
        </div>
        {plate(inspected)}
        <p>{inspected.descripcion}</p>
        <button type="button" className="action-red action-ink" disabled={!canAdd(inspected) && !ids.includes(inspected.id)}
          onClick={() => { ids.includes(inspected.id) ? remove(inspected.id) : add(inspected.id); setInspected(undefined); }}>
          {ids.includes(inspected.id) ? "Retirar de la fórmula" : "Agregar a la fórmula"}
        </button>
      </section>
    </ModalBackdrop>}
  </section>;
}
