"use client";
import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import PrintableSheet from "./printable-sheet";
import PrintIcon from "./print-icon";
import SheetMark from "./sheet-mark";
import PlanGuide from "./fire-plan-guide";
import { FuelAvailability } from "./fire-plan-fuel";
import { type Configuration, type Equipment, type FuelType, type Method, type Preset, type Stage, type PlanField, type PlanIssue, type TemperatureUnit, equipmentLabels, fuelLabels, methodLabels, compatibleFuels, initialConfiguration, requiresFuelCheck, needsCapability, capabilityLabel, fuelGuidance, issues, configurationIssues, convertTemperature, decodePresets, presetSchema, STORAGE_KEY } from "./fire-plan-model";
import { defaultTemperature, goalLabels, goalHelp, type Goal, capability, hasSmoke, surfaceLabels, type Surface, stageSchema } from "./fire-plan-model";
import "./fire-plan-sheet.css";
const quickPlans: Array<{
    name: string;
    description: string;
    configuration: Configuration;
}> = [
    { name: "Comida directa", description: "Parrilla con tapa · carbón · directo", configuration: initialConfiguration },
    { name: "Indirecto con humo", description: "Vertical · briquetas · indirecto y ahumado", configuration: { ...initialConfiguration, equipment: "ahumador", fuelType: "briquetas", cookingStyle: "indirecto", goal: "ahumar", temperature: defaultTemperature("ahumar", "indirecto"), smoking: false } },
    { name: "Dos zonas", description: "Parrilla con tapa · carbón · combinado", configuration: { ...initialConfiguration, cookingStyle: "dos_zonas", temperature: defaultTemperature("asar", "dos_zonas") } },
];
const fuelResetReasons: Partial<Record<keyof Configuration, string>> = {
    equipment: "el equipo", fuelType: "el combustible", goal: "el objetivo", cookingStyle: "el montaje", temperature: "la temperatura", stages: "las etapas", kettleDiameter: "el diámetro",
};
type CalculatorSource = { configuration: Configuration } | { unavailable: string };

function planLabel(c: Configuration) {
    return [c.cookLabel, equipmentLabels[c.equipment], fuelLabels[c.fuelType]].filter(Boolean).join(" · ");
}

export default function FirePlanner({ sectionId = "planificador", source }: { sectionId?: string; source?: CalculatorSource } = {}) {
    const outputRef = useRef<HTMLElement>(null), errorRef = useRef<HTMLDivElement>(null), formRef = useRef<HTMLFormElement>(null), storedRaw = useRef<string | null>(null);
    const protectedDraft = useRef(false);
    // Indexed with the stage list (move/remove update both). Not included in a
    // Configuration: a pause must never carry a temperature into a saved plan.
    const pauseTemperatureDraft = useRef<string[]>([]);
    const [configuration, setConfiguration] = useState<Configuration>(initialConfiguration);
    const [incomingLink, setIncomingLink] = useState<CalculatorSource | null>(null), [linkedNotice, setLinkedNotice] = useState<"loaded" | "kept" | null>(null);
    const [generated, setGenerated] = useState(false), [errors, setErrors] = useState<PlanIssue[]>([]), [customize, setCustomize] = useState(false);
    const [unitNotice, setUnitNotice] = useState("");
    const [fuelNotice, setFuelNotice] = useState<{ rate: boolean; startup: boolean; reason: string } | null>(null);
    const [presetName, setPresetName] = useState(""), [editingId, setEditingId] = useState<string | null>(null);
    const [presets, setPresets] = useState<Preset[]>([]), [message, setMessage] = useState("");
    const [ready, setReady] = useState(false), [blocked, setBlocked] = useState(false);
    const [printPreset, setPrintPreset] = useState<Preset | null>(null), [replacement, setReplacement] = useState<Preset | null>(null);
    const [deleted, setDeleted] = useState<{
        preset: Preset;
        index: number;
    } | null>(null);
    useEffect(() => {
        const timer = window.setTimeout(() => {
            try {
                storedRaw.current = localStorage.getItem(STORAGE_KEY);
                setPresets(decodePresets(storedRaw.current));
            }
            catch {
                setBlocked(true);
                setMessage("No pudimos leer todos tus planes. No modificaremos el almacenamiento para evitar perder datos. Conserva una copia antes de repararlo.");
            }
            setReady(true);
        }, 0);
        return () => window.clearTimeout(timer);
    }, []);
    // A link into an edited plan is a choice, never an overwrite. The imported
    // settings are a starting point and do not generate or save a plan by themselves.
    useLayoutEffect(() => {
        if (!source) {
            setIncomingLink(null);
            setLinkedNotice(null);
            return;
        }
        if (protectedDraft.current) setIncomingLink(source);
        else loadLinkedConfiguration("configuration" in source ? source.configuration : initialConfiguration);
    }, [source]);

    function loadLinkedConfiguration(next: Configuration) {
        protectedDraft.current = false;
        pauseTemperatureDraft.current = [];
        setConfiguration(next);
        setPresetName("");
        setEditingId(null);
        setReplacement(null);
        setGenerated(false);
        setErrors([]);
        setUnitNotice("");
        setFuelNotice(null);
        setCustomize(false);
        if (!blocked) setMessage("");
        setIncomingLink(null);
        setLinkedNotice(next.cookLabel ? "loaded" : null);
    }
    function resolveLinkedChoice(load: boolean) {
        if (load && incomingLink && "configuration" in incomingLink) loadLinkedConfiguration(incomingLink.configuration);
        else { setIncomingLink(null); setLinkedNotice("kept"); }
        window.requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("select")?.focus());
    }
    function update<Key extends keyof Configuration>(key: Key, value: Configuration[Key]) {
        protectedDraft.current = true;
        setLinkedNotice(null);
        const reason = fuelResetReasons[key];
        if (reason && value !== configuration[key] && (configuration.fuelRate || configuration.fuelStartup))
            setFuelNotice({ rate: Boolean(configuration.fuelRate), startup: Boolean(configuration.fuelStartup), reason });
        if (key === "fuelRate" || key === "fuelStartup")
            setFuelNotice(current => current && { ...current, [key === "fuelRate" ? "rate" : "startup"]: false });
        if (key === "temperature" || key === "stages" || key === "equipment" || key === "goal" || key === "cookingStyle") setUnitNotice("");
        setConfiguration(current => {
            const next = { ...current, [key]: value };
            if (reason && value !== current[key]) { next.fuelRate = ""; next.fuelStartup = ""; }
            if (key === "equipment" || key === "fuelType")
                next.fuelVerified = false;
            if (key === "equipment" || key === "cookingStyle" || key === "stages" || key === "goal")
                next.capabilityVerified = false;
            if (key === "equipment" || key === "smoking" || key === "stages" || key === "goal")
                next.smokeVerified = false;
            if (key === "equipment" && compatibleFuels[next.equipment].length && !compatibleFuels[next.equipment].includes(next.fuelType))
                next.fuelType = compatibleFuels[next.equipment][0];
            if (key === "goal" && !next.stages.length) {
                next.cookingStyle = next.goal === "asar" && next.equipment !== "pellets" ? "directo" : "indirecto";
                next.smoking = false;
            }
            if (key === "equipment" && next.equipment === "pellets" && !next.stages.length) next.cookingStyle = "indirecto";
            if (key === "stages") {
                const methods = [...new Set(next.stages.filter(s => s.kind !== "pausa").map(s => s.method))];
                if (methods.length) next.cookingStyle = methods.length > 1 ? "dos_zonas" : methods[0];
            }
            if (key === "temperature") next.temperatureSuggested = false;
            if (["goal", "cookingStyle", "equipment", "stages"].includes(key) && (current.temperatureSuggested || !current.temperature)) {
                next.temperature = defaultTemperature(next.goal, next.cookingStyle, next.unit);
                next.temperatureSuggested = true;
            }
            return next;
        });
        setGenerated(false);
        setErrors([]);
        setReplacement(null);
        setMessage("");
    }

    function changeUnit(unit: TemperatureUnit) {
        if (unit === configuration.unit) return;
        const problems: PlanIssue[] = [];
        function convert(value: string, field: PlanField, label: string) {
            const result = convertTemperature(value, configuration.unit, unit);
            if (result === null)
                problems.push({ field, message: `No se cambió la unidad. Revisa ${label}: debe ser un valor o rango válido en ambas unidades.` });
            return result ?? value;
        }
        const temperature = convert(configuration.temperature, "temperature", "la temperatura del asador");
        const drafts = [...pauseTemperatureDraft.current];
        const stages = configuration.stages.map((stage, i) => {
            if (stage.kind === "pausa") {
                if (drafts[i]) drafts[i] = convert(drafts[i], `stage-${i}-kind`, `la temperatura de la etapa ${i + 1} al volver a Cocción`);
                // A legacy pause with a real temperature is already invalid. Do
                // not relabel its malformed stored value with a different unit.
                if (stage.temperature) problems.push({ field: `stage-${i}-kind`, message: `No se cambió la unidad. La pausa de la etapa ${i + 1} tiene una temperatura guardada; cambia el tipo de etapa para corregirla.` });
                return stage;
            }
            return { ...stage, temperature: convert(stage.temperature, `stage-${i}-temperature`, `la temperatura de la etapa ${i + 1}`) };
        });
        setErrors(problems);
        if (problems.length) {
            setUnitNotice("");
            window.requestAnimationFrame(() => errorRef.current?.focus());
            return;
        }
        pauseTemperatureDraft.current = drafts;
        protectedDraft.current = true;
        setConfiguration({ ...configuration, unit, temperature, stages });
        setGenerated(false);
        setReplacement(null);
        setMessage("");
        setUnitNotice(`Temperaturas convertidas a °${unit}, incluidas las de las etapas. El ajuste de calor no cambió.`);
    }

    function fieldId(field: PlanField) { return `${sectionId}-${field}`; }
    function errorId(index: number) { return `${sectionId}-issue-${index}`; }
    function fieldProps(field: PlanField, hint?: string) {
        const linked = errors.flatMap((error, i) => error.field === field ? [errorId(i)] : []);
        return { id: fieldId(field), "aria-invalid": linked.length ? true : undefined, "aria-describedby": [hint, ...linked].filter(Boolean).join(" ") || undefined };
    }
    function focusField(field: PlanField) {
        const target = formRef.current?.querySelector<HTMLElement>(`#${CSS.escape(fieldId(field))}`);
        if (!target) return;
        for (let node = target.parentElement; node && node !== formRef.current; node = node.parentElement)
            if (node instanceof HTMLDetailsElement) node.open = true;
        window.requestAnimationFrame(() => {
            target.focus({ preventScroll: true });
            target.scrollIntoView({ block: "center", behavior: "instant" });
        });
    }

    function validate() { const problems = configurationIssues(configuration); setErrors(problems); if (problems.length) {
        setGenerated(false);
        window.requestAnimationFrame(() => errorRef.current?.focus());
        return false;
    } return true; }
    function build(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (validate()) {
        protectedDraft.current = true;
        setGenerated(true);
        window.requestAnimationFrame(() => { outputRef.current?.focus({ preventScroll: true }); outputRef.current?.scrollIntoView({ behavior: "instant", block: "start" }); });
    } }
    function previewCurrentPlan() {
        if (!generated || incomingLink || !validate()) return;
        setPrintPreset({ id: "unsaved-print-preview", name: presetName.trim() || "Mi plan de fuego", configuration });
    }
    function apply(next: Configuration, name = "", id: string | null = null) {
        protectedDraft.current = true;
        setIncomingLink(null);
        setLinkedNotice(null);
        pauseTemperatureDraft.current = [];
        setConfiguration(next);
        setPresetName(name);
        setEditingId(id);
        setReplacement(null);
        const problems = configurationIssues(next);
        setErrors(problems);
        setGenerated(problems.length === 0);
        setUnitNotice("");
        setFuelNotice(null);
        setCustomize(false);
        setMessage(id ? "Editando " + name + ". Los cambios se guardan sólo cuando lo confirmes." : "Punto de partida cargado. Revisa objetivo, equipo y combustible.");
        window.requestAnimationFrame(() => { formRef.current?.scrollIntoView({ behavior: "instant", block: "start" }); formRef.current?.querySelector<HTMLElement>("select")?.focus({ preventScroll: true }); });
    }
    function persist(next: Preset[]) {
        if (!ready || blocked)
            return false;
        try {
            if (localStorage.getItem(STORAGE_KEY) !== storedRaw.current) {
                setBlocked(true);
                setMessage("Los planes cambiaron en otra pestaña. Recarga antes de guardar para no sobrescribirlos.");
                return false;
            }
            if (storedRaw.current !== null && localStorage.getItem(STORAGE_KEY + ".before-editor-v2") === null)
                localStorage.setItem(STORAGE_KEY + ".before-editor-v2", storedRaw.current);
            const raw = JSON.stringify(next);
            localStorage.setItem(STORAGE_KEY, raw);
            storedRaw.current = raw;
            setPresets(next);
            return true;
        }
        catch {
            setMessage("No se pudo guardar. Comprueba el espacio y permisos del navegador; tus cambios siguen en el formulario.");
            return false;
        }
    }
    function commit(candidate: Preset) {
        if (issues(candidate.configuration).length || !presetSchema.safeParse(candidate).success) {
            setMessage("Revisa los datos del plan antes de guardar.");
            return;
        }
        const exists = presets.some(p => p.id === candidate.id);
        if (!exists && presets.length >= 50) {
            setMessage("Llegaste a 50 planes. Elimina uno que no necesites antes de crear otro.");
            return;
        }
        if (!persist(exists ? presets.map(p => p.id === candidate.id ? candidate : p) : [...presets, candidate]))
            return;
        protectedDraft.current = true;
        setReplacement(null);
        setEditingId(candidate.id);
        setPresetName(candidate.name);
        setMessage("Plan " + candidate.name + " guardado en este navegador.");
    }
    function copyName(name: string) { let i = 1, result = name.slice(0, 65) + " · copia " + i; while (presets.some(p => p.name.toLocaleLowerCase("es") === result.toLocaleLowerCase("es")))
        result = name.slice(0, 65) + " · copia " + (++i); return result; }
    function save() {
        if (!validate())
            return;
        const name = presetName.trim();
        if (!name || name.length > 80) {
            setMessage("Pon un nombre de hasta 80 caracteres.");
            return;
        }
        const existing = presets.find(p => p.name.toLocaleLowerCase("es") === name.toLocaleLowerCase("es")) || presets.find(p => p.id === editingId);
        const candidate: Preset = { ...existing, id: existing?.id || crypto.randomUUID(), name, configuration };
        if (existing)
            setReplacement(candidate);
        else
            commit(candidate);
    }
    function undo() {
        if (!deleted)
            return;
        if (presets.length >= 50 || presets.some(p => p.id === deleted.preset.id || p.name.toLocaleLowerCase("es") === deleted.preset.name.toLocaleLowerCase("es"))) {
            setMessage("No se puede restaurar: hay otro plan con ese nombre o alcanzaste el límite de 50. Cambia el nombre del nuevo plan o libera un espacio.");
            return;
        }
        const next = [...presets];
        next.splice(deleted.index, 0, deleted.preset);
        if (persist(next)) {
            setMessage("Plan " + deleted.preset.name + " restaurado.");
            setDeleted(null);
        }
    }
    function stage(index: number, key: keyof Stage, value: string) { update("stages", configuration.stages.map((s, i) => i === index ? { ...s, [key]: value } : s)); }
    function changeStageKind(index: number, kind: "coccion" | "pausa") {
        update("stages", configuration.stages.map((item, i) => {
            if (i !== index) return item;
            if (kind === "pausa") {
                pauseTemperatureDraft.current[i] = item.temperature;
                return { ...item, kind, temperature: "" };
            }
            const temperature = pauseTemperatureDraft.current[i] ?? item.temperature;
            delete pauseTemperatureDraft.current[i];
            return { ...item, kind, temperature };
        }));
    }
    function moveStageUp(index: number) {
        if (!index) return;
        const next = [...configuration.stages];
        [next[index - 1], next[index]] = [next[index], next[index - 1]];
        const drafts = pauseTemperatureDraft.current;
        [drafts[index - 1], drafts[index]] = [drafts[index], drafts[index - 1]];
        update("stages", next);
    }
    function removeStage(index: number) {
        pauseTemperatureDraft.current.splice(index, 1);
        update("stages", configuration.stages.filter((_, i) => i !== index));
    }
    function equipmentText(value: Equipment) {
        const status = capability(value, configuration.goal);
        const note = status === "condicionado" ? " · verificar montaje"
            : status === "no_compatible" && value !== "no_soportado" ? " · no compatible" : "";
        return equipmentLabels[value] + note;
    }
    const fuels = compatibleFuels[configuration.equipment];
    const fuelText = (value: FuelType) => fuelLabels[value] + (requiresFuelCheck(configuration.equipment, value) ? " · verificar modelo" : "");
    return <section className="fire-planner-section" id={sectionId} aria-labelledby="fire-planner-title" data-testid="fire-planner">
    <div className="planner-heading"><div><h2 id="fire-planner-title">Personaliza<br />tu plan de fuego.</h2></div><p>Configura el montaje y las etapas. Puedes guardar o imprimir tu plan.</p></div>
    {source && "unavailable" in source && <p className="planner-fuel-notice" role="status">No se puede importar {source.unavailable}. El editor funciona por separado para equipos compatibles.</p>}
    {incomingLink && <div className="planner-fuel-notice planner-linked-choice" role="group" aria-label="Ajustes del calculador de combustible">
      <p>Plan abierto: <strong>{planLabel(configuration)}</strong>.</p>
      {"configuration" in incomingLink && <p>Calculador: <strong>{planLabel(incomingLink.configuration)}</strong>. Cargar sus ajustes reemplaza el borrador abierto, pero no modifica tus planes guardados.</p>}
      <div>
        {"configuration" in incomingLink && <button className="action-red action-paper" type="button" onClick={() => resolveLinkedChoice(true)}>Cargar ajustes del calculador</button>}
        <button className="action-red action-inverse" type="button" onClick={() => resolveLinkedChoice(false)}>Conservar borrador</button>
      </div>
    </div>}
    <div className="quick-plans" inert={!!incomingLink} role="group" aria-label="Planes rápidos"><span>PUNTO DE PARTIDA</span>{quickPlans.map(p => <button className="action-red action-inverse" key={p.name} type="button" onClick={() => apply(p.configuration)}>{p.name}<small>{p.description}</small></button>)}</div>
    <div className="planner-workspace" inert={!!incomingLink}><form className="planner-controls" ref={formRef} onSubmit={build}>
      <div className="planner-panel-heading"><span>01</span><strong>PREPARA TU EQUIPO</strong></div>
      {!incomingLink && (configuration.cookLabel || linkedNotice) && <p className="planner-help" role="status">
        <strong>Plan abierto: {planLabel(configuration)}.</strong>{" "}
        {linkedNotice === "loaded" && "Punto de partida del calculador cargado. Ajusta el tiempo si necesitas varias tandas."}
        {linkedNotice === "kept" && "Se conservó tu borrador. No se aplicaron los ajustes del calculador."}
      </p>}
      <div className="planner-form-grid">
        <label>¿Qué quieres hacer?<select {...fieldProps("goal")} aria-label="Objetivo de cocción" name="goal" value={configuration.goal} onChange={e => update("goal", e.target.value as Goal)}>{Object.entries(goalLabels).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
        <label>Equipo
          <select {...fieldProps("equipment")} aria-label="Equipo" name="equipment" value={configuration.equipment} onChange={e => update("equipment", e.target.value as Equipment)}>
            {(Object.keys(equipmentLabels) as Equipment[]).map(value =>
              <option key={value} value={value} disabled={value !== "no_soportado" && capability(value, configuration.goal) === "no_compatible"}>{equipmentText(value)}</option>)}
          </select>
          <span className="planner-choice" aria-hidden="true">{equipmentText(configuration.equipment)}</span>
        </label>
        <label>Combustible
          <select {...fieldProps("fuelType")} aria-label="Combustible principal" name="fuelType" disabled={fuels.length <= 1} value={configuration.fuelType} onChange={e => update("fuelType", e.target.value as FuelType)}>
            {!fuels.includes(configuration.fuelType) && <option value={configuration.fuelType}>Revisar combustible</option>}
            {fuels.map(value => <option key={value} value={value}>{fuelText(value)}</option>)}
          </select>
          <span className="planner-choice" aria-hidden="true">{fuels.includes(configuration.fuelType) ? fuelText(configuration.fuelType) : "Revisar combustible"}</span>
        </label>
        <label>Montaje del calor
          <select disabled={configuration.goal !== "asar" || configuration.stages.some(s => s.kind !== "pausa")} aria-label="Tipo de cocción" name="cookingStyle" value={configuration.cookingStyle} onChange={e => update("cookingStyle", e.target.value as Method)}>
            {Object.entries(methodLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <span className="planner-choice" aria-hidden="true">{methodLabels[configuration.cookingStyle]}</span>
        </label>
        <label>Horas de cocción<input {...fieldProps("durationHours")} aria-label="Horas de cocción" name="durationHours" type="number" min="0.1" max="48" step="any" placeholder="Ej. 2" value={configuration.durationHours} onChange={e => update("durationHours", e.target.value)}/><small>Tiempo previsto cocinando; no incluye encendido ni precalentamiento.</small></label>
        <div className="planner-temperature-field" role="group" aria-label="Temperatura del asador">
          <label>Temperatura del asador (°{configuration.unit})<input {...fieldProps("temperature", `${sectionId}-temperature-note`)} aria-label="Temperatura de trabajo" name="temperature" maxLength={40} value={configuration.temperature} onChange={e => update("temperature", e.target.value)}/><small id={`${sectionId}-temperature-note`}>{configuration.temperatureSuggested ? "Punto de partida sugerido, editable." : "Temperatura personalizada; se conserva al cambiar de método."}</small></label>
          <button className="action-red action-inverse planner-temperature-reset" type="button" onClick={() => { update("temperature", defaultTemperature(configuration.goal, configuration.cookingStyle, configuration.unit)); update("temperatureSuggested", true); }}>Usar sugerida</button>
        </div>
      </div>
      {unitNotice && <p className="planner-help" role="status">{unitNotice}</p>}
      <p className="planner-help">La temperatura corresponde al asador, no al interior del alimento. En combinado es una referencia de trabajo, no una temperatura idéntica en ambas zonas. {configuration.stages.length > 0 && "Este plan tiene etapas guardadas; revisa sus temperaturas en Detalles del plan."}</p>
      <p className="planner-help" role="status">{goalHelp[configuration.goal]} {capability(configuration.equipment, configuration.goal) === "no_compatible" && "Elige otro equipo para este objetivo; no se ha cambiado tu selección."}</p><p className="planner-help">Directo: calor bajo el alimento. Indirecto: calor separado, con tapa. Combinado: ambas zonas o etapas. En parrilla abierta, la zona sin brasas sólo es de retirada.</p><p className="planner-help" role="status">{fuelGuidance(configuration.equipment)}</p>
      {requiresFuelCheck(configuration.equipment, configuration.fuelType) && <label className="planner-check"><input {...fieldProps("fuelVerified")} type="checkbox" name="fuelVerified" checked={configuration.fuelVerified} onChange={e => update("fuelVerified", e.target.checked)}/>Mi manual admite este combustible principal, no sólo como complemento aromático.</label>}
      <details className="planner-customize" open={customize} onToggle={e => setCustomize(e.currentTarget.open)}><summary>Detalles del plan · opcional{configuration.stages.length > 0 ? ` · ${configuration.stages.length} etapas` : ""}</summary>
        <div className="planner-form-grid"><label>Unidad de tus temperaturas<select aria-label="Unidad de temperatura" aria-describedby={`${sectionId}-unit-help`} value={configuration.unit} onChange={e => changeUnit(e.target.value as TemperatureUnit)}><option value="C">°C</option><option value="F">°F</option></select><small id={`${sectionId}-unit-help`}>Convierte las temperaturas y rangos del asador y de cada etapa sin cambiar el ajuste de calor.</small></label><label>Soporte del alimento<select aria-label="Soporte del alimento" name="surface" value={configuration.surface} onChange={e => update("surface", e.target.value as Surface)}>{Object.entries(surfaceLabels).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label><label>Accesorios / montaje<input name="accessory" maxLength={160} placeholder="Ej. deflector, plancha, rotisserie…" value={configuration.accessory} onChange={e => update("accessory", e.target.value)}/></label></div>
        <label className="planner-check"><input type="checkbox" name="smoking" checked={configuration.smoking} onChange={e => update("smoking", e.target.checked)}/>Añadir aporte de humo (opcional, además del objetivo)</label>
        {hasSmoke(configuration) && <label>{configuration.equipment === "pellets" ? "Variedad de pellets (opcional)" : "Madera aromática (opcional)"}<input name="smokeWood" maxLength={120} value={configuration.smokeWood} onChange={e => update("smokeWood", e.target.value)} placeholder="Tipo y presentación permitidos por el modelo"/></label>}

        <label>Enlace a tu receta<input {...fieldProps("recipeUrl")} name="recipeUrl" type="url" maxLength={1000} value={configuration.recipeUrl} placeholder="https://…" onChange={e => update("recipeUrl", e.target.value)}/></label>
        <section className="planner-stage-editor" aria-label="Etapas del fuego"><h3>Etapas / en el orden que las usarás</h3><p className="planner-help">Puedes cambiar el objetivo por etapa. El montaje general se ajusta a tu secuencia: directo, indirecto o combinado. Si sólo hay una fase, no necesitas añadir etapas.</p>
          {configuration.stages.length === 0 && <div className="planner-stage-actions"><button className="action-red action-inverse" type="button" onClick={() => { update("stages", [stageSchema.parse({ name: "Cocinar con calor indirecto", goal: configuration.goal, method: "indirecto" }), stageSchema.parse({ name: "Sellar con calor directo", goal: "asar", method: "directo" })]); update("cookingStyle", "dos_zonas"); }}>Crear secuencia: indirecto → sellado</button><button className="action-red action-inverse" type="button" onClick={() => update("stages", [stageSchema.parse({ name: "Primera cocción", method: configuration.cookingStyle === "directo" ? "directo" : "indirecto" }), stageSchema.parse({ name: "Continuar cubierto", method: configuration.cookingStyle === "directo" ? "directo" : "indirecto", surface: "bandeja" })])}>Crear secuencia: cocinar → cubrir</button><small>Sin temperaturas ni tiempos inventados. Completa los datos de tu receta.</small></div>}
          {configuration.stages.map((s, i) => <fieldset key={i}>
            <legend>Etapa {i + 1}</legend>
            <label>Tipo de etapa {i + 1}<select {...fieldProps(`stage-${i}-kind`, `${sectionId}-stage-${i}-kind-help`)} aria-label={"Tipo de etapa " + (i + 1)} value={s.kind || "coccion"} onChange={e => changeStageKind(i, e.target.value as "coccion" | "pausa")}><option value="coccion">Cocción</option><option value="pausa">Pausa fuera del fuego</option></select><small id={`${sectionId}-stage-${i}-kind-help`}>La pausa no usa temperatura de asador. Mientras editas, puedes recuperarla volviendo a Cocción.</small></label>
            <label>Nombre de etapa {i + 1}<input {...fieldProps(`stage-${i}-name`)} maxLength={80} value={s.name} onChange={e => stage(i, "name", e.target.value)}/></label>
            <label>Objetivo de etapa {i + 1}<select {...fieldProps(`stage-${i}-goal`)} aria-label={"Objetivo de etapa " + (i + 1)} disabled={s.kind === "pausa"} value={s.goal || ""} onChange={e => update("stages", configuration.stages.map((item, n) => n === i ? { ...item, goal: e.target.value ? e.target.value as Goal : undefined, method: e.target.value && e.target.value !== "asar" ? "indirecto" : item.method } : item))}><option value="">Usar objetivo general</option>{Object.entries(goalLabels).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
            <label>Método de etapa {i + 1}<select {...fieldProps(`stage-${i}-method`)} aria-label={"Método de etapa " + (i + 1)} disabled={s.kind === "pausa"} value={s.method} onChange={e => stage(i, "method", e.target.value)}><option value="directo">Directo</option><option value="indirecto">Indirecto</option></select></label>
            <label>Temperatura de etapa {i + 1} (°{configuration.unit})<input {...fieldProps(`stage-${i}-temperature`)} disabled={s.kind === "pausa"} maxLength={40} value={s.temperature} onChange={e => stage(i, "temperature", e.target.value)}/></label>
            <label>Soporte de etapa {i + 1}<select aria-label={"Soporte de etapa " + (i + 1)} disabled={s.kind === "pausa"} value={s.surface || ""} onChange={e => update("stages", configuration.stages.map((item, n) => n === i ? { ...item, surface: e.target.value ? e.target.value as Surface : undefined } : item))}><option value="">Usar soporte general</option>{Object.entries(surfaceLabels).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
            <label>Duración o señal para cambiar {i + 1}<input maxLength={80} placeholder="Ej. 30 min o señal indicada por tu receta" value={s.duration} onChange={e => stage(i, "duration", e.target.value)}/></label>
            <label>Notas de etapa {i + 1}<textarea maxLength={500} value={s.notes} onChange={e => stage(i, "notes", e.target.value)}/></label>
            <div className="planner-stage-actions"><button type="button" disabled={i === 0} onClick={() => moveStageUp(i)}>Subir etapa {i + 1}</button><button type="button" onClick={() => removeStage(i)}>Quitar etapa {i + 1}</button></div>
          </fieldset>)}
          <button className="action-red action-inverse" type="button" disabled={configuration.stages.length >= 12} onClick={() => update("stages", [...configuration.stages, { name: "", method: configuration.cookingStyle === "directo" ? "directo" : "indirecto", temperature: "", duration: "", notes: "" }])}>Añadir etapa</button><small>Hasta 12 etapas; sus datos proceden de tu receta.</small>
        </section><label>Notas y observaciones<textarea name="notes" rows={5} maxLength={3000} value={configuration.notes} onChange={e => update("notes", e.target.value)} placeholder="Combustible utilizado, recargas, montaje y qué cambiarías…"/></label>
      </details>
      {hasSmoke(configuration) && configuration.equipment === "gas" && <label className="planner-check"><input {...fieldProps("smokeVerified")} type="checkbox" name="smokeVerified" checked={configuration.smokeVerified} onChange={e => update("smokeVerified", e.target.checked)}/>Mi fabricante permite el accesorio de ahumado que voy a usar.</label>}
      {needsCapability(configuration) && <label className="planner-check"><input {...fieldProps("capabilityVerified")} type="checkbox" name="capabilityVerified" checked={configuration.capabilityVerified} onChange={e => update("capabilityVerified", e.target.checked)}/>{capabilityLabel(configuration)}</label>}
      {errors.length > 0 && <div className="planner-validation" role="alert" tabIndex={-1} ref={errorRef}><strong>Revisa antes de continuar</strong><ul>{errors.map((error, index) => <li id={errorId(index)} key={`${error.field}-${index}`}><a href={`#${fieldId(error.field)}`} onClick={event => { event.preventDefault(); focusField(error.field); }}>{error.message}</a></li>)}</ul></div>}
      {!generated && !errors.length && <FuelAvailability c={configuration}/>}
      {configuration.equipment === "kettle" && <p className="planner-help">Diámetro de referencia: {configuration.kettleDiameter} cm.</p>}
      {fuelNotice && (fuelNotice.rate || fuelNotice.startup) && <p className="planner-fuel-notice" role="status">
        {fuelNotice.rate && fuelNotice.startup ? "Se quitaron el consumo por hora y el arranque manuales" : fuelNotice.rate ? "Se quitó el consumo por hora manual" : "Se quitó el arranque manual"} al cambiar {fuelNotice.reason}. {" "}
        <a href={`#${fieldId(fuelNotice.rate ? "fuelRate" : "fuelStartup")}`} onClick={event => { event.preventDefault(); focusField(fuelNotice.rate ? "fuelRate" : "fuelStartup"); }}>Revisar el ajuste</a>
      </p>}
      <details className="planner-reference-settings"><summary>Ajustes de referencia (opcional)</summary>
      {configuration.equipment === "kettle" && <label>Diámetro de la parrilla<select aria-label="Diámetro de la parrilla" value={configuration.kettleDiameter} onChange={e => update("kettleDiameter", e.target.value as Configuration["kettleDiameter"])}><option value="47">47 cm</option><option value="57">57 cm · referencia inicial</option><option value="67">67 cm</option></select><small>Confirma el diámetro real. Para otro tamaño, utiliza el consumo medido de tu equipo.</small></label>}
      <fieldset className="planner-fuel-inputs"><legend>Consumo de combustible</legend><p>Si ingresas un consumo por hora, se usará en lugar de la referencia automática.</p><div className="planner-form-grid"><label>Consumo por hora ({configuration.fuelType === "gas_natural" ? "m³/h" : "kg/h"})<input {...fieldProps("fuelRate")} aria-label="Consumo por hora" inputMode="decimal" value={configuration.fuelRate} onChange={e => update("fuelRate", e.target.value)} placeholder="Del manual o de una sesión medida"/><small>Para gas LP introduce kg/h, no litros ni BTU/h. Usa una tasa para el equipo, combustible y montaje elegidos.</small></label><label>Precalentamiento (min)<input {...fieldProps("preheatMinutes")} aria-label="Precalentamiento" type="number" min="0" max="240" value={configuration.preheatMinutes} onChange={e => update("preheatMinutes", e.target.value)}/><small>30 min es un margen de tiempo editable, no una instrucción de encendido.</small></label></div><details><summary>Arranque adicional, si tu medición no lo incluye</summary><label>Combustible de arranque ({configuration.fuelType === "gas_natural" ? "m³" : "kg"})<input {...fieldProps("fuelStartup")} aria-label="Combustible de arranque" inputMode="decimal" value={configuration.fuelStartup} onChange={e => update("fuelStartup", e.target.value)}/><small>Déjalo vacío si ya queda incluido en el consumo horario durante el precalentamiento. No equivale a la capacidad de la cesta.</small></label></details></fieldset>
      </details>
      <button className="button planner-calculate action-red action-paper" type="submit">Construir plan de fuego</button>
    </form>
    <section className="planner-output" aria-label="Plan de fuego" ref={outputRef} tabIndex={-1}>
      <div className="planner-panel-heading"><span>02</span><strong>PLAN DE CAMPO</strong></div>
      {incomingLink ? <p>Elige qué plan conservar antes de continuar.</p> : generated ? <div className="planner-result">
        <p role="status" aria-label="Plan de fuego listo"><strong>{planLabel(configuration)}</strong>. Revisa los datos pendientes antes de encender.</p>
        <button className="button action-red action-neutral" type="button" onClick={previewCurrentPlan}><PrintIcon /> Imprimir / PDF</button>
        <p className="planner-help">No necesitas guardar el plan antes de imprimir.</p>
        <PlanGuide configuration={configuration}/>
      </div> : <div className="planner-empty"><span aria-hidden="true">↗</span><h3>Tu plan aparecerá aquí.</h3><p>Si cambias un dato, vuelve a construir el plan.</p></div>}
    </section></div>
    <section className="preset-library" inert={!!incomingLink} aria-labelledby="preset-title"><div className="preset-copy"><p className="section-index" data-testid="preset-storage-scope">MEMORIA LOCAL</p><h3 id="preset-title">Tus fuegos repetibles.</h3><p>Guarda, edita o duplica tu plan. Se conserva sólo en este navegador; no se sincroniza con otros dispositivos. Borrar los datos del navegador elimina los guardados.</p></div><div className="preset-create"><label>Nombre del plan<input maxLength={80} value={presetName} onChange={e => { protectedDraft.current = true; setPresetName(e.target.value); setReplacement(null); }} placeholder="Ej. Costillas del domingo"/></label><button className="action-red action-paper" type="button" onClick={save} disabled={!presetName.trim() || !ready || blocked}>Guardar plan</button></div>
      {message && <p className="preset-message" role="status">{message}</p>}
      {replacement && <div className="preset-confirm" role="group" aria-label="Confirmar reemplazo"><p>Ya existe un plan que se actualizará: <strong>{presets.find(p => p.id === replacement.id)?.name}</strong>. ¿Reemplazarlo o conservar ambos?</p><button type="button" onClick={() => commit(replacement)}>Confirmar reemplazo</button><button className="action-red action-inverse" type="button" onClick={() => commit({ ...replacement, id: crypto.randomUUID(), name: copyName(replacement.name) })}>Guardar como copia</button><button type="button" onClick={() => setReplacement(null)}>Cancelar</button></div>}
      {deleted && <div className="preset-undo"><span>Último eliminado: {deleted.preset.name}. Puedes recuperarlo mientras sigas en esta página.</span><button className="action-red action-inverse" type="button" onClick={undo}>Deshacer eliminación</button></div>}
      <div className="preset-list" data-testid="fire-presets">{presets.map(p => <article key={p.id}><span>{equipmentLabels[p.configuration.equipment]} · {p.configuration.durationHours ? p.configuration.durationHours + " h de fuego" : "Tiempo sin definir"}</span><h4>{p.name}</h4><p>{goalLabels[p.configuration.goal]} · {methodLabels[p.configuration.cookingStyle]} · {fuelLabels[p.configuration.fuelType]}</p>{issues(p.configuration).length > 0 && <p className="fire-plan-caution">Revisión necesaria antes de usar o imprimir.</p>}<div><button className="action-red action-inverse" type="button" onClick={() => apply(p.configuration, p.name, p.id)} aria-label={"Editar plan " + p.name}>Editar</button><button className="action-red action-inverse" type="button" onClick={() => apply(p.configuration, copyName(p.name))} aria-label={"Duplicar plan " + p.name}>Duplicar</button><button className="action-red action-inverse" type="button" onClick={() => { const problems = issues(p.configuration); if (problems.length) {
        setMessage("No se puede imprimir " + p.name + ": " + problems.join(" ") + " Abre Editar para corregirlo.");
        return;
    } setPrintPreset(p); }} aria-label={"Imprimir plan " + p.name}><PrintIcon /> Ver / imprimir</button><button type="button" onClick={() => { if (persist(presets.filter(item => item.id !== p.id))) {
        setDeleted({ preset: p, index: presets.indexOf(p) });
        setReplacement(null);
        setMessage("Plan " + p.name + " eliminado. Puedes deshacerlo.");
    } }} aria-label={"Eliminar plan " + p.name}>Eliminar</button></div></article>)}{!presets.length && <p className="preset-empty">Aún no hay planes guardados. Dale nombre al primero para conservarlo.</p>}</div>
    </section>
    {printPreset && <PrintableSheet titleId="fire-plan-title" closeLabel="Cerrar plan imprimible" onClose={() => setPrintPreset(null)}>
      <article className="fire-plan-print">
        <header><SheetMark preview /><div><p>PLAN DE FUEGO / GUÍA PERSONAL</p><h2 id="fire-plan-title">{printPreset.name}</h2>
          <p>{planLabel(printPreset.configuration)}</p>
        </div></header>
        <PlanGuide configuration={printPreset.configuration}/>
        <footer>REGISTRO EN CAMPO / Fecha: __________<br />Combustible utilizado: __________ Recargas: __________<br />Observaciones: __________________________________________________</footer>
      </article>
    </PrintableSheet>}
  </section>;
}
