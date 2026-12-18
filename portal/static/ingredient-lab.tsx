"use client";

import Image from "./image";
import PrintIcon from "./print-icon";
import SheetMark from "./sheet-mark";
import ModalBackdrop from "./modal-backdrop";
import AsyncBoundary from "./async-boundary";
import { importWithRecovery } from "./import-with-recovery";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ingredients, ingredientFamilies } from "../data/ingredients";
import { ingredientObservations } from "../data/ingredient-observations";
import { ingredientTones } from "../data/ingredient-tones";
import { familyLabel, orderIngredientFamilies } from "./ingredient-family-presentation";
import { productionProducts, productionArchiveRecord } from "../data/production-products";
import { buildExpectedProfile, buildFormulaEvidence } from "../data/flavor-formulas";
import type { ExperimentProtocol, Ingredient } from "../data/ingredients";
import {
  styles, validAmounts, validStoredAmounts, formulaSignature, labGramTotal,
  recoverLabEditorDraft, readLabIntent, type LabIntent, type LabDraft, type LabSelection, type LabEditorDraft,
} from "./lab-formula";
import LabDesigner from "./lab-designer";
import { labPreset } from "./lab-presets";
import { recipeDraft, matchesBase } from "./lab-preset-editor";
import LabRadar from "./lab-radar";
import { fitsScale, labSteps } from "./lab-scale";
import LabKitchenPanel, { type KitchenTrial } from "./lab-kitchen-panel";
import { clearTrialMeasurements, emptyTrial, recipeSeasoning } from "./lab-kitchen";
import { QUICK_COOKS } from "../data/quick-cooks";
import type { AppliedMix } from "./recipe-sheet";
import { LabCompareDialog, LabJournal, LabReplaceDialog, type LabVersion } from "./lab-tools";
import { openLabStorage, libraryKey, editorKey, readTastings, type LabStorage, type LabTasting } from "./lab-storage";
import LabHeading from "./lab-heading";
import { productionMatches } from "./lab-product-matches";
import "./lab-formula.css";

const families = orderIngredientFamilies(ingredientFamilies);
const ingredientIds = new Set(ingredients.map(item => item.id));
const ProductSheet = lazy(() => importWithRecovery("product-sheet", () => import("./product-sheet")));
const inkFilterId = ({ ink, swatch }: (typeof ingredientTones)[string]) =>
  `ingredient-ink-${ink.slice(1).toLowerCase()}-${swatch.slice(1).toLowerCase()}`;
const inks = [...new Map(Object.values(ingredientTones).map(tone => [inkFilterId(tone), tone])).values()];

function IngredientInkDefinitions() {
  return <svg className="ingredient-ink-definitions" aria-hidden="true" focusable="false" width="0" height="0">
    <defs>{inks.map(tone => {
      const { ink, swatch } = tone;
      const [r, g, b] = [1, 3, 5].map(start => Number.parseInt(ink.slice(start, start + 2), 16) / 255);
      const id = inkFilterId(tone);
      return <filter key={id} id={id} x="0%" y="0%" width="100%" height="100%" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
        <feComponentTransfer in="SourceGraphic" result="drawing">
          <feFuncR type="linear" slope={1 - r} intercept={r} />
          <feFuncG type="linear" slope={1 - g} intercept={g} />
          <feFuncB type="linear" slope={1 - b} intercept={b} />
        </feComponentTransfer>
        {/* Subtract luminance from alpha so white paper and transparent padding both stay unpainted. */}
        <feColorMatrix in="SourceGraphic" type="matrix"
          values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -0.2126 -0.7152 -0.0722 1 0" result="trace" />
        <feComponentTransfer in="trace" result="strongTrace">
          <feFuncA type="linear" slope="2.6" intercept="-0.25" />
        </feComponentTransfer>
        <feMorphology in="strongTrace" operator="dilate" radius="0.016 0.024" result="spread" />
        <feMorphology in="spread" operator="erode" radius="0.004 0.006" result="insetWash" />
        <feGaussianBlur in="insetWash" stdDeviation="0.0018 0.0027" result="softSpread" />
        <feFlood floodColor={swatch} floodOpacity={0.59} result="pigment" />
        <feComposite in="pigment" in2="softSpread" operator="in" result="wash" />
        <feBlend in="wash" in2="drawing" mode="multiply" />
      </filter>;
    })}</defs>
  </svg>;
}

function IngredientToneSwatch({ ingredient }: { ingredient: Ingredient }) {
  return <span className="ingredient-observation-swatch" style={{ backgroundColor: ingredientTones[ingredient.id].swatch }} aria-hidden="true" />;
}

function IngredientIllustration({ ingredient, overview = false }: { ingredient: Ingredient; overview?: boolean }) {
  return <Image
    className="ingredient-observation-image"
    src={`/editorial/ingredient-illustrations/observation-r001/${ingredient.id}.jpg`}
    alt={`${overview ? "Vista general" : "Lámina de observación"} de ${ingredient.nombre}`}
    width={900}
    height={600}
    decoding="async"
    style={{ filter: `url("#${inkFilterId(ingredientTones[ingredient.id])}")` }}
  />;
}

function IngredientObservationPlate({ ingredient }: { ingredient: Ingredient }) {
  const observation = ingredientObservations[ingredient.id];
  const anchor = observation.anchor;
  const leader = anchor && (ingredient.id === "romero" ? `M${anchor[0] + 6} ${anchor[1] + 3}l10 7h16`
    : ingredient.id === "chile_pasilla" ? `M${anchor[0] + 6} ${anchor[1]}h10l10-4h10`
    : `M${anchor[0] + 7} ${anchor[1]}l23-10h13`);

  return <figure className="ingredient-observation-plate">
    <div className="ingredient-observation-field">
      <IngredientIllustration ingredient={ingredient} />
      <svg className="ingredient-observation-guides" viewBox="0 0 300 200" fill="none" aria-hidden="true" focusable="false">
        <path className="ingredient-observation-divider" d="M174 8V192" />
        {anchor && <><circle className="ingredient-observation-target" cx={anchor[0]} cy={anchor[1]} r={ingredient.id === "chile_pasilla" ? 6 : 7} /><path className="ingredient-observation-leader" d={leader} /></>}
      </svg>
      <span className="ingredient-observation-station observation-station-a" aria-hidden="true">A</span>
      <span className="ingredient-observation-station observation-station-b" aria-hidden="true">B</span>
    </div>
    <figcaption>
      <dl className="ingredient-observation-legend">
        <div><dt><span>A</span> · Vista general</dt><dd>{observation.overview}</dd></div>
        <div><dt><span>B</span> · Detalle</dt><dd>{observation.detail}</dd></div>
      </dl>
      <small className="ingredient-observation-scale">
        <span>Esquema sin escala</span>
        <span className="ingredient-observation-tone"><IngredientToneSwatch ingredient={ingredient} />Tono orientativo: {ingredientTones[ingredient.id].label}</span>
      </small>
    </figcaption>
  </figure>;
}

type SessionBlend = {
  id: string;
  title: string;
  protocol: ExperimentProtocol;
  draft?: LabDraft;
  tastings?: LabTasting[];
};

const SESSION_BLEND_LIMIT = 20;
// Two profiles can produce the same grams. Keep one formula and let the
// author update its design choices without renaming it or losing tastings.
function profileKey(intent?: LabIntent) {
  return JSON.stringify([
    intent?.recipeId, intent?.food ?? "res", intent?.step ?? 1, !!intent?.noHeat, !!intent?.noSalt, !!intent?.onlySelected, !!intent?.freeBase,
    intent?.heatSource, intent?.citrusSource, [...(intent?.priorities ?? [])].sort(),
    [...(intent?.banned ?? [])].sort(), Object.entries(intent?.targets ?? {}).sort(),
  ]);
}
const formatGrams = (value: number) => value.toLocaleString("es-MX", { maximumFractionDigits: 20 });

const objectives = [
  "Costra para res",
  "Bark para cocción lenta",
  "Vegetales a las brasas",
  "Pollo al fuego directo",
  "Fuego directo · Salado simple",
  "Fuego indirecto · Salado simple",
  "Fuego indirecto · BBQ dulce",
  "Fuego indirecto · Bark para res",
  "Fuego directo · Fórmula propia",
  "Fuego indirecto · Fórmula propia",
];

function readSessionBlends(stored: string | null): SessionBlend[] {
  try {
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) throw new Error("Session blend storage is not a collection");
    return parsed.filter(
      (item): item is SessionBlend =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as SessionBlend).id === "string" &&
        typeof (item as SessionBlend).title === "string" &&
        typeof (item as SessionBlend).protocol?.firma === "string",
    ).slice(0, SESSION_BLEND_LIMIT).flatMap(item => {
      const stored = item as SessionBlend;
      if (!/^SES-\d+$/.test(stored.id) || stored.title.length < 3 || stored.title.length > 80 ||
        !objectives.includes(stored.protocol.objetivo) || !Array.isArray(stored.protocol.componentes)) return [];
      const ids = stored.protocol.componentes.map(component => component?.id);
      const components = [...new Set(ids)].map(id => ingredients.find(item => item.id === id)).filter(item => item !== undefined);
      if (components.length < 2 || components.length > 12 || components.length !== ids.length) return [];
      const draft = stored.draft && { ...stored.draft, intent: readLabIntent(stored.draft.intent, ingredientIds) };
      if (draft && (!styles.some(style => style.id === draft.baseId) || !validStoredAmounts(ids, draft.amounts, draft.unit) || (draft.unit !== undefined && draft.unit !== "g") || (draft.unit === "g" && !styles.find(style => style.id === draft.baseId)?.heats.includes(draft.heat ?? "")))) return [];
      const signature = draft ? formulaSignature(stored.protocol.objetivo, draft) : `SESSION:${stored.protocol.objetivo}:${[...ids].sort().join("+")}`;
      const rebuilt = buildSessionProtocol(stored.id, signature, components, stored.protocol.objetivo, draft);
      if (typeof stored.protocol.creado_en !== "string" || !Number.isFinite(Date.parse(stored.protocol.creado_en))) return [];
      return [{ id: stored.id, title: stored.title, draft, tastings: readTastings(stored.tastings), protocol: { ...rebuilt, creado_en: stored.protocol.creado_en } }];
    });
  } catch {
    return [];
  }
}

function sessionBlendId(blends: SessionBlend[]) {
  const sequence = blends.reduce((highest, blend) => {
    const match = /^SES-(\d+)$/.exec(blend.id);
    return Math.max(highest, match ? Number(match[1]) : 0);
  }, 0) + 1;
  return `SES-${String(sequence).padStart(3, "0")}`;
}

function buildSessionProtocol(
  id: string,
  signature: string,
  selectedIngredients: Ingredient[],
  objective: string,
  draft?: LabDraft,
): ExperimentProtocol {
  const formula = buildFormulaEvidence(selectedIngredients, objective);
  return {
    schema_version: 5,
    id,
    firma: signature,
    objetivo: objective,
    componentes: selectedIngredients.map(({ id: ingredientId, nombre, familia }) => ({
      id: ingredientId,
      nombre,
      familia,
    })),
    hipotesis: draft ? "Variación de usuario pendiente de probar. Las cantidades registradas no certifican el balance ni la dosis de aplicación." : formula.conclusion,
    formula: draft ? undefined : formula,
    perfil_esperado: draft ? [] : buildExpectedProfile(selectedIngredients),
    metodo: [
      "Preparar una muestra control sin sazonador.",
      draft ? "Preparar una muestra con la mezcla registrada y compararla con el control." : formula.level === "referenced"
        ? `Preparar una segunda muestra con la estructura de referencia ${formula.formula_name}.`
        : "Preparar una segunda muestra con la fórmula de referencia más cercana cuando exista.",
      draft?.unit === "g" ? "Pesar cada ingrediente según los gramos registrados. El lote no es la dosis de aplicación al alimento." : draft ? "Medir las cantidades registradas con cucharaditas rasas de 5 ml." : "Moler y pesar cada componente por separado; registrar la proporción exacta.",
      "Aplicar cada mezcla en muestras equivalentes y registrar temperatura y tiempo.",
      "Comparar aroma, color, costra, balance y los perfiles esperados contra el control y la referencia.",
    ],
    estado: "borrador",
    tipo_registro: "hipotesis_usuario",
    contador_repeticiones: 0,
    creado_en: new Date().toISOString(),
  };
}

function statusLabel(status: string) {
  if (status === "producto_en_produccion") return "Producto en producción";
  if (status === "documentado_sin_validar") return "Documentado · por validar";
  if (status === "recomendado_sin_validar") return "Recomendación investigada · por validar";
  return status.replaceAll("_", " ");
}

function evidenceLabel(level?: "referenced" | "close" | "experimental") {
  if (level === "referenced") return "Fórmula respaldada";
  if (level === "close") return "Variación cercana";
  return "Experimental";
}

function objectiveLabel(objective: string) {
  return objective.replaceAll("Bark", "Corteza");
}

function visibleText(value: string) {
  return value
    .replaceAll("low and slow", "cocción lenta")
    .replaceAll("low-and-slow", "cocción lenta")
    .replaceAll("Lemon pepper", "Limón con pimienta")
    .replaceAll("lemon pepper", "limón con pimienta")
    .replaceAll("Steak rub", "Mezcla seca para carne")
    .replaceAll("steakhouse", "casa de cortes")
    .replaceAll("medley", "mezcla")
    .replaceAll("alliums", "ajo y cebolla")
    .replaceAll("allium", "ajo y cebolla")
    .replaceAll("Allium", "Ajo y cebolla")
    .replaceAll("Bark", "Corteza")
    .replaceAll("bark", "corteza")
    .replaceAll("Rub", "Mezcla seca")
    .replaceAll("rub", "mezcla seca");
}

function formulaNameLabel(name: string) {
  if (name === "SPG clásico") return "Sal, pimienta y ajo (SPG) clásico";
  return visibleText(name);
}

const hypotheses = productionProducts.map(product => productionArchiveRecord({ ...product, active: true, createdAt: "2026-09-30T00:00:00Z" }));

export type IngredientLabProps = {
  cookContextLabel?: string;
  cookContextActions?: ReactNode;
  onOpenCookRecipe: (id: number) => void;
  presetRequest?: { recipeId: number; requestId: number; heat?: "directo" | "indirecto" };
  onPresetHandled: () => void;
  onOpenPresetRecipe: (id: number, mix?: AppliedMix, trigger?: HTMLElement) => void;
  plannedWeight?: { recipeId: number; grams: number; trimmed: boolean };
};

export default function IngredientLab({ cookContextLabel, cookContextActions, onOpenCookRecipe, presetRequest,
  onPresetHandled, onOpenPresetRecipe, plannedWeight }: IngredientLabProps) {
  const loadingHypotheses = false;
  const hypothesisError = "";
  const [selection, setSelection] = useState<LabSelection>({ ids: [], amounts: {} });
  const [deletedBlend, setDeletedBlend] = useState<{ blend: SessionBlend; index: number } | null>(null);
  const deletedBlendUndo = useRef<HTMLButtonElement>(null);
  const sessionLibraryTitle = useRef<HTMLHeadingElement>(null);
  const editorStart = useRef<HTMLDivElement>(null);
  const savedBlendAction = useRef<HTMLButtonElement>(null);
  const [hypothesisReturnFocus, setHypothesisReturnFocus] = useState<RefObject<HTMLElement | null>>();
  const { ids: selectedIds, amounts } = selection;
  const [heat, setHeat] = useState<"directo" | "indirecto">("directo");
  const baseId = "manual";
  const objective = `Fuego ${heat} · ${styles.find(style => style.id === baseId)!.name}`;
  const [blendTitle, setBlendTitle] = useState("Mi primera mezcla");
  const [sessionBlends, setSessionBlends] = useState<SessionBlend[]>([]);
  const [inspectedHypothesis, setInspectedHypothesis] = useState<ExperimentProtocol | null>(null);
  const sheetBlend = sessionBlends.find(blend => blend.id === inspectedHypothesis?.id);
  const sheetDraft = sheetBlend?.draft;
  const sheetTotal = sheetDraft ? labGramTotal(Object.values(sheetDraft.amounts)) : 0;
  const [recommendedProduct, setRecommendedProduct] = useState<typeof productionProducts[number] | null>(null);
  const matchingProducts = inspectedHypothesis?.tipo_registro === "hipotesis_usuario"
    ? productionMatches(inspectedHypothesis.componentes.map(item => item.id)) : [];
  const [creating, setCreating] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [draftStorageAvailable, setDraftStorageAvailable] = useState(true);
  const storage = useRef<LabStorage | null>(null);
  const [previous, setPrevious] = useState<LabEditorDraft>();
  const [editorRevision, setEditorRevision] = useState(0);
  const [pending, setPending] = useState<{ next: LabEditorDraft; origin?: string; warning?: string }>();
  const [compare, setCompare] = useState<[string, string]>();
  const [intent, setIntent] = useState<LabIntent>();
  const [dose, setDose] = useState(false);
  const [presetError, setPresetError] = useState("");
  const handled = useRef<number | undefined>(undefined);
  const step = intent?.step && fitsScale(selection, intent.step)
    ? intent.step : labSteps.find(unit => fitsScale(selection, unit)) ?? 0.01;
  const [trial, setTrial] = useState<KitchenTrial>();
  const [originId, setOriginId] = useState<string>();
  const [journalId, setJournalId] = useState<string>();
  const journal = sessionBlends.find(item => item.id === journalId);
  const [error, setError] = useState("");
  const [libraryError, setLibraryError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");

  function openRecipeFromProduct(id: number) {
    setRecommendedProduct(null);
    setInspectedHypothesis(null);
    onOpenCookRecipe(id);
  }

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      storage.current = openLabStorage(window);
      setSessionBlends(readSessionBlends(storage.current.read(libraryKey)));
      const raw = storage.current.read(editorKey);
      try {
        if (raw) {
          const parsed = JSON.parse(raw);
          const recovered = recoverLabEditorDraft(parsed, ingredientIds);
          if (recovered) {
            setSelection(recovered.selection);
            setBlendTitle(recovered.title);
            setHeat(recovered.heat);
            setIntent(recovered.intent);
            setPrevious(recoverLabEditorDraft(parsed.previous, ingredientIds));
            if (typeof parsed.originId === "string") setOriginId(parsed.originId);
          }
        }
      } catch {
        // Corrupt drafts never prevent using the editor.
      }
      setHydrated(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      storage.current!.write(editorKey, JSON.stringify({ selection, heat, title: blendTitle, intent, previous, originId }));
      setDraftStorageAvailable(true);
    } catch {
      setDraftStorageAvailable(false);
    }
  }, [hydrated, selection, heat, blendTitle, intent, previous, originId]);

  const selectedIngredients = selectedIds
    .map((id) => ingredients.find((ingredient) => ingredient.id === id))
    .filter((ingredient) => ingredient !== undefined);

  const currentAmounts = Object.fromEntries(selectedIds.map(id => [id, amounts[id]]));
  const quantitiesValid = validAmounts(selectedIds, currentAmounts, "g") && styles.find(style => style.id === baseId)!.heats.includes(heat);
  const title = blendTitle.trim();
  const aliasValid = title.length >= 3 && title.length <= 80;
  const draft = quantitiesValid ? { baseId, amounts: currentAmounts, unit: "g", heat, referencePolicy: "manual-v1", intent } as const : null;
  const signature = draft && formulaSignature(objective, draft);
  const existingBlend = signature ? sessionBlends.find(blend => blend.protocol.firma === signature) : undefined;
  const editor = { selection, heat, title: blendTitle, intent };
  const profileChanged = existingBlend && profileKey(intent) !== profileKey(existingBlend.draft?.intent);
  const preset = labPreset(intent?.recipeId);
  const cook = preset && QUICK_COOKS.find(row => row.recipeId === preset.recipeId);
  const plan = preset && plannedWeight?.recipeId === preset.recipeId ? plannedWeight : undefined;
  const recipeWeight = plan?.grams ?? cook?.recipeBatch.rawGrams;
  // Whole brisket is weighed before trimming; a dose needs the trimmed weight.
  const initialWeight = cook?.trimmedYield && !plan?.trimmed ? undefined : recipeWeight;
  const kitchenFood = preset?.food ?? intent?.food ?? "res";
  useEffect(() => { setTrial(undefined); }, [editorRevision, kitchenFood, heat]);
  useEffect(() => {
    setTrial(last => last && { ...last, target: initialWeight ? String(initialWeight) : "" });
  }, [initialWeight]);
  const application = preset && recipeSeasoning(selection, ingredients, trial, preset.food, step, preset.recipeId);
  const untouched = preset && !intent?.priorities?.length && heat === preset.heat &&
    title === "Mi mezcla · " + preset.title &&
    matchesBase(selection, { ids: Object.keys(preset.amounts), amounts: preset.amounts });
  const dirty = untouched ? false : selectedIds.length > 0
    ? !existingBlend || title !== existingBlend.title || profileChanged
    : !!intent?.priorities?.length || Object.values(intent?.targets ?? {}).some(value => value > 0);
  const versions: LabVersion[] = sessionBlends.flatMap(({ id, title, draft }) =>
    draft?.unit === "g" && draft.heat ? [{ id, title, amounts: draft.amounts, heat: draft.heat, intent: draft.intent }] : []);
  if (draft && !existingBlend) versions.push({ id: "editor", title: title || "Sin nombre", heat, amounts: currentAmounts, intent });
  const currentId = existingBlend?.id ?? "editor";
  const reference = versions.find(v => v.id === originId && v.id !== currentId) ?? versions.find(v => v.id !== currentId);
  const storageLabel = !draftStorageAvailable || storage.current?.scope === "unavailable"
    ? "No cierres esta pestaña: no se pudo conservar tu borrador."
    : storage.current?.scope === "session"
    ? "Solo en esta pestaña hasta cerrarla: el navegador no permite guardar entre visitas."
    : "En este navegador, sin cuenta. Si borras los datos del sitio, perderás las mezclas y sus notas.";

  function focusEditor(node: HTMLElement | null, block: ScrollLogicalPosition = "nearest") {
    if (!node) return;
    node.focus({ preventScroll: true });
    node.scrollIntoView({ behavior: "instant", block });
  }

  useLayoutEffect(() => {
    if (deletedBlend) focusEditor(deletedBlendUndo.current);
  }, [deletedBlend]);

  function inspectHypothesis(hypothesis: ExperimentProtocol, returnTarget?: HTMLElement | RefObject<HTMLElement | null>) {
    setHypothesisReturnFocus(returnTarget instanceof HTMLElement ? { current: returnTarget } : returnTarget);
    setInspectedHypothesis(hypothesis);
  }

  function openSavedBlend(blend: SessionBlend, returnTarget?: HTMLElement | RefObject<HTMLElement | null>) {


    inspectHypothesis(blend.protocol, returnTarget);
  }

  function updateSavedBlend(blend: SessionBlend, field: "title" | "profile") {
    if (!blend.draft || (field === "title" && (!aliasValid || title === blend.title))) return;
    const updated = field === "title" ? { ...blend, title } : { ...blend, draft: { ...blend.draft, intent } };
    const nextBlends = sessionBlends.map(item => item.id === blend.id ? updated : item);
    try {
      storage.current!.write(libraryKey, JSON.stringify(nextBlends));
      setError("");
      setSessionBlends(nextBlends);
      setSaveNotice(field === "title" ? "Alias actualizado. La fórmula de la ficha no cambió." : "Perfil actualizado. Los gramos y las notas no cambiaron.");
      openSavedBlend(updated, savedBlendAction);
    } catch {
      setError("No se pudo actualizar la ficha. Revisa los permisos de almacenamiento del navegador.");
    }
  }

  function createProtocol() {
    if (!aliasValid || !draft || !signature || existingBlend) return;
    setCreating(true);
    setError("");
    setSaveNotice("");
    try {
      if (sessionBlends.length >= SESSION_BLEND_LIMIT) {
        setError(`Ya tienes ${SESSION_BLEND_LIMIT} mezclas. Elimina una para guardar otra.`);
        return;
      }
      // Don't reuse the most recently deleted ID while the user can restore it.
      const id = sessionBlendId(deletedBlend ? [...sessionBlends, deletedBlend.blend] : sessionBlends);
      const createdProtocol = buildSessionProtocol(id, signature, selectedIngredients, objective, draft);
      const createdBlend = { id, title, protocol: createdProtocol, draft };
      const nextBlends = [...sessionBlends, createdBlend];
      storage.current!.write(libraryKey, JSON.stringify(nextBlends));
      setSessionBlends(nextBlends);


      // Saving replaces the trigger; restore focus to its new action, not the removed button.
      inspectHypothesis(createdProtocol, savedBlendAction);
    } catch {
      setError("No se pudo guardar la ficha. Revisa los permisos de almacenamiento del navegador.");
    } finally {
      setCreating(false);
    }
  }

  function removeSessionBlend(blend: SessionBlend) {
    const index = sessionBlends.findIndex(candidate => candidate.id === blend.id);
    if (index < 0) return;
    const nextBlends = sessionBlends.filter((candidate) => candidate.id !== blend.id);
    try {
      storage.current!.write(libraryKey, JSON.stringify(nextBlends));
    } catch {
      setLibraryError("No se pudo eliminar la mezcla. Revisa los permisos de almacenamiento del navegador.");
      return;
    }
    setLibraryError("");
    setSessionBlends(nextBlends);
    setDeletedBlend({ blend, index });
  }

  function undoBlendDeletion() {
    if (!deletedBlend || sessionBlends.length >= SESSION_BLEND_LIMIT) return;
    const { blend, index } = deletedBlend;
    if (sessionBlends.some(item => item.id === blend.id || item.protocol.firma === blend.protocol.firma)) {
      setLibraryError("Ya hay una ficha de esa fórmula. No se restauró otra copia.");
      return;
    }
    const nextBlends = [...sessionBlends.slice(0, index), blend, ...sessionBlends.slice(index)];
    try {
      storage.current!.write(libraryKey, JSON.stringify(nextBlends));
    } catch {
      setLibraryError("No se pudo restaurar la ficha. Revisa los permisos de almacenamiento del navegador.");
      return;
    }
    setLibraryError("");
    setSessionBlends(nextBlends);
    setDeletedBlend(null);
    window.requestAnimationFrame(() => focusEditor(sessionLibraryTitle.current));
  }

  function loadEditor(next: LabEditorDraft, origin?: string, warning = "") {
    setPending(undefined);
    setPresetError("");
    setIntent(next.intent);
    setEditorRevision(current => current + 1);
    setOriginId(origin);
    setHeat(next.heat);
    setSelection(next.selection);
    setBlendTitle(next.title);
    setSaveNotice("");
    setError(warning);
    window.requestAnimationFrame(() => focusEditor(editorStart.current, "start"));
  }

  function requestLoad(next: LabEditorDraft, origin?: string, warning?: string) {
    if (dirty) setPending({ next, origin, warning });
    else loadEditor(next, origin, warning);
  }

  function choosePreset(recipeId: number, requestedHeat?: LabEditorDraft["heat"]) {
    const next = labPreset(recipeId);
    if (!next) return;
    setPresetError("");
    if (recipeId === preset?.recipeId) {
      // Returning from the same recipe must not reset a tuned or saved batch.
      window.requestAnimationFrame(() => focusEditor(editorStart.current, "start"));
      return;
    }
    const result = recipeDraft(next, ingredients, { ...intent, step }, selectedIds, requestedHeat);
    if ("error" in result) {
      setPresetError(result.error);
      window.requestAnimationFrame(() => focusEditor(editorStart.current, "start"));
      return;
    }
    requestLoad(result.draft);
  }

  // Lazy loading and storage hydration can finish in either order. Wait for
  // both before deciding whether the visitor needs a draft-replacement dialog.
  useEffect(() => {
    if (!hydrated || !presetRequest || handled.current === presetRequest.requestId) return;
    handled.current = presetRequest.requestId;
    choosePreset(presetRequest.recipeId, presetRequest.heat);
    onPresetHandled();
  }, [hydrated, presetRequest, onPresetHandled]);

  function createVariant(blend: SessionBlend) {
    if (blend.draft?.unit !== "g" || !blend.draft.heat) return;
    requestLoad({
      heat: blend.draft.heat, title: `${blend.title.slice(0, 69)} · variante`, intent: blend.draft.intent,
      selection: { ids: Object.keys(blend.draft.amounts), amounts: { ...blend.draft.amounts } },
    }, blend.id, blend.draft.baseId !== "manual" ? "Importaste cantidades de un preset retirado. Revísalas antes de guardar; no se consideran recomendadas." : "");
  }

  function saveTastings(blend: SessionBlend, tastings: LabTasting[]) {
    const next = sessionBlends.map(item => item.id === blend.id ? { ...item, tastings } : item);
    try {
      storage.current!.write(libraryKey, JSON.stringify(next));
      setSessionBlends(next);
      return true;
    } catch { return false; }
  }

  if (!hydrated) return <div className="ingredient-lab" aria-busy="true"><LabHeading /></div>;

  const heatControl = <label className="design-fire"><span id="lab-heat-label">Tipo de fuego</span>
    <select aria-labelledby="lab-heat-label" value={heat} onChange={event => {
      setHeat(event.target.value as LabEditorDraft["heat"]); setSaveNotice("");
    }}>
      <option value="directo">Directo</option><option value="indirecto">Indirecto</option>
    </select>
  </label>;

  return (
    <div className="ingredient-lab">
      <IngredientInkDefinitions />
      <div className="lab-intro">
        <LabHeading />
        <div className="lab-shortcuts">
        {previous && <button type="button" className="action-red action-inverse" onClick={() => {
          setPrevious(dirty ? editor : undefined);
          loadEditor(previous);
        }}>Recuperar borrador</button>}
        {sessionBlends.length > 0 && <button type="button" className="action-red action-inverse"
          onClick={() => focusEditor(sessionLibraryTitle.current, "start")}>Mis mezclas ({sessionBlends.length})</button>}
        <details className="lab-manifesto">
          <summary>Acerca del laboratorio</summary>
          <p>
            Una base abierta para observar cómo sales, especias, chiles y aromáticos
            responden al calor. Aquí una intuición se convierte en una prueba repetible.
          </p>
          <dl>
            <div><dt>Componentes</dt><dd>{ingredients.length || "—"}</dd></div>
            <div><dt>Familias</dt><dd>{families.length || "—"}</dd></div>
            <div><dt>Estado</dt><dd>Pendiente de prueba</dd></div>
          </dl>
          <a className="registry-jump action-red action-inverse" href="#hipotesis">
            Ver hipótesis registradas
            <span>{loadingHypotheses ? "—" : hypotheses.length}</span>
          </a>
        </details>
        </div>
      </div>

      {pending && <LabReplaceDialog current={blendTitle} backup={previous?.title} onClose={() => setPending(undefined)}
        onConfirm={() => { setPrevious(editor); loadEditor(pending.next, pending.origin, pending.warning); }} />}
      {dose && <LabKitchenPanel selection={selection} heat={heat} trial={trial} onTrialChange={setTrial} recipeId={preset?.recipeId}
        food={kitchenFood} step={step} onClose={() => setDose(false)} />}
      {compare && <LabCompareDialog versions={versions} initial={compare} onClose={() => setCompare(undefined)} />}
      {journal && <LabJournal title={journal.title} entries={journal.tastings ?? []} intent={journal.draft?.intent}
        onSave={entries => saveTastings(journal, entries)} onClose={() => setJournalId(undefined)} />}

      {cookContextLabel && <div className="lab-cook-context">
        <p>Preparación: <strong>{cookContextLabel}</strong></p>
        {cookContextActions}
      </div>}

      {!draftStorageAvailable && <p className="lab-error" role="alert">No se pudo guardar el borrador en este navegador.</p>}
      <div ref={editorStart} id="design-start" tabIndex={-1}>
        <LabDesigner key={editorRevision} heat={heat} selection={selection} intent={intent} step={step}
          heatControl={heatControl} doseSummary={application?.dose} trial={trial} onDose={() => {
            if (!trial && initialWeight) setTrial({ ...emptyTrial, target: String(initialWeight) });
            setDose(true);
          }}
          hydrated={hydrated} onPreset={choosePreset} presetError={presetError}
          onRecipe={(mode, trigger) => {
            if (!preset || (mode === "apply" && !quantitiesValid)) return;
            const mix = mode === "apply" ? {
              title: title || preset.title,
              ...application,
              ingredients: selectedIngredients.map(item => formatGrams(amounts[item.id]) + " g de " + item.nombre),
            } : undefined;
            onOpenPresetRecipe(preset.recipeId, mix, trigger);
          }}
          onClear={() => requestLoad({
            selection: { ids: [], amounts: {} }, heat, title: "Mi primera mezcla",
            intent: { food: intent?.food, banned: intent?.banned, noSalt: intent?.noSalt, noHeat: intent?.noHeat, step },
          })}
          illustration={item => <IngredientIllustration ingredient={item} overview />}
          plate={item => <IngredientObservationPlate ingredient={item} />}
          onChange={(next, preferences) => {
            if (!matchesBase(next, selection)) setTrial(last => last && clearTrialMeasurements(last));
            setSelection(next); setIntent(preferences); setPresetError(""); setError(""); setSaveNotice("");
            if (existingBlend) setOriginId(existingBlend.id);
          }}
          nameField={<>
            <label className="experiment-objective">
              <span>Nombre de tu mezcla</span>
              <input
                type="text"
                minLength={3}
                maxLength={80}
                value={blendTitle}
                aria-describedby={!aliasValid ? "lab-alias-help" : undefined}
                aria-invalid={!aliasValid || undefined}
                placeholder="Ej. Corteza dulce de la casa"
                onChange={(event) => { setBlendTitle(event.target.value); setSaveNotice(""); }}
              />
            </label>
            {!aliasValid && <small className="lab-alias-help" id="lab-alias-help">Escribe al menos 3 caracteres.</small>}
          </>}
          save={<>
            {existingBlend ? <div className="lab-duplicate-actions">
              <p role="status">{profileChanged ? "Los mismos gramos están guardados" : "Esta mezcla ya está guardada"} como «{existingBlend.title}».</p>
              {profileChanged && <button type="button" className="action-red action-ink" onClick={() => updateSavedBlend(existingBlend, "profile")}>Actualizar perfil guardado</button>}
              <button ref={savedBlendAction} type="button" className="action-red action-ink" onClick={event => openSavedBlend(existingBlend, event.currentTarget)}>Abrir ficha guardada</button>
              {aliasValid && title !== existingBlend.title && <button type="button" className="action-red action-neutral" onClick={() => updateSavedBlend(existingBlend, "title")}>Renombrar ficha guardada</button>}
            </div> : <button
              className="button create-protocol action-red action-ink"
              type="button"
              disabled={!hydrated || !quantitiesValid || creating || !aliasValid}
              aria-describedby={preset ? "lab-save-help lab-storage-help" : "lab-storage-help"}
              onClick={createProtocol}
            >
              {creating
                ? "Documentando..."
                : "Guardar mezcla"}
            </button>}
            {error && <p className="lab-error" role="alert">{error}</p>}
            {saveNotice && <p role="status">{saveNotice}</p>}
            {preset && !existingBlend && <small id="lab-save-help">Al guardar se abre la ficha de la mezcla. Para imprimir el platillo con tu sazonador, elige «Usar en mi receta».</small>}
            <small id="lab-storage-help">{dirty && <strong>Borrador sin guardar. </strong>}{storageLabel}</small>
            {reference && <button type="button" className="action-red action-neutral"
              onClick={() => setCompare([reference.id, currentId])}>Comparar mezclas</button>}
          </>} />
      </div>

      {(
        <section className="session-blend-library" aria-labelledby="session-blends-title">
          <div className="registry-heading">
            <div>
              <h3 id="session-blends-title" ref={sessionLibraryTitle} tabIndex={-1}>Mis mezclas</h3>
            </div>
            <span aria-live="polite">{sessionBlends.length} / {SESSION_BLEND_LIMIT} mezclas</span>
          </div>
          {sessionBlends.length > 0 && <div className="lab-library-tools">
            <p>{storage.current?.scope === "unavailable" ? "Almacenamiento no disponible." : storageLabel}</p>
            {versions.length >= 2 && <button type="button" className="action-red action-paper"
              onClick={() => setCompare([versions[0].id, versions[1].id])}>Comparar mezclas</button>}
          </div>}
          {deletedBlend && <div className="lab-undo-row">
            <p role="status">Eliminaste «{deletedBlend.blend.title}» y sus notas.</p>
            <button type="button" className="lab-secondary-action" ref={deletedBlendUndo} disabled={sessionBlends.length >= SESSION_BLEND_LIMIT} onClick={undoBlendDeletion}>Deshacer eliminación</button>
          </div>}
          {libraryError && <p className="lab-error" role="alert">{libraryError}</p>}
          {sessionBlends.length === 0 ? (
            <div className="registry-empty">
              <strong>Aún no hay mezclas guardadas.</strong>
              <p>Guarda tu primera mezcla para crear variantes y anotar cómo te quedó.</p>
            </div>
          ) : (
            <div className="session-blend-grid" data-testid="session-blends">
              {sessionBlends.map((blend) => (
                <article className="session-blend-card" key={blend.id}>
                  <span>{blend.id}</span>
                  <h4>{blend.title}</h4>
                  <p>{objectiveLabel(blend.protocol.objetivo)}</p>
                  <ul>
                    {blend.protocol.componentes.map((component) => (
                      <li key={component.id}>{component.nombre}{blend.draft ? ` · ${blend.draft.amounts[component.id]} ${blend.draft.unit ?? "cdta."}` : " · cantidad no registrada"}</li>
                    ))}
                  </ul>
                  <div>
                    {blend.draft?.unit === "g" && <button type="button" className="action-red action-inverse" onClick={() => createVariant(blend)}>Crear variante</button>}
                    <button type="button" className="action-red action-paper" onClick={event => inspectHypothesis(blend.protocol, event.currentTarget)}>
                      Abrir ficha
                    </button>
                    <button type="button" className="action-red action-inverse" onClick={() => setJournalId(blend.id)}>Bitácora ({blend.tastings?.length ?? 0})</button>
                    <button type="button" className="lab-secondary-action" onClick={() => removeSessionBlend(blend)} aria-label={`Eliminar mezcla ${blend.title}`}>
                      Eliminar
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      <section
        className="hypothesis-registry"
        id="hipotesis"
        aria-labelledby="hypothesis-registry-title"
      >
        <div className="registry-heading">
          <div>
            <p className="section-index">
              {"ARCHIVO PÚBLICO DE EXPERIMENTOS"}
            </p>
            <h3 id="hypothesis-registry-title">Fichas técnicas registradas</h3>
          </div>
          <span aria-live="polite">
            {loadingHypotheses ? "Consultando archivo..." : `${hypotheses.length} fichas`}
          </span>
        </div>

        {hypothesisError && <p className="lab-error" role="alert">{hypothesisError}</p>}
        {!loadingHypotheses && !hypothesisError && hypotheses.length === 0 && (
          <div className="registry-empty">
            <strong>Todavía no hay hipótesis registradas.</strong>
            <p>Modifica la base y guarda tu fórmula para generar una ficha técnica.</p>
          </div>
        )}
        <div className="hypothesis-grid" data-testid="hypothesis-registry">
          {hypotheses.map((hypothesis) => (
            <article className="hypothesis-card" key={hypothesis.id}>
              <div className="hypothesis-card-heading">
                <strong>{hypothesis.id}</strong>
                <span>{statusLabel(hypothesis.estado)}</span>
              </div>
              <p className="hypothesis-objective">{objectiveLabel(hypothesis.objetivo)}</p>
              {hypothesis.producto && (
                <p className="formula-badge formula-production">Archivo de producto · {hypothesis.producto.nombre}</p>
              )}
              {hypothesis.recomendacion && (
                <p className="formula-badge formula-referenced">
                  Recomendada · {visibleText(hypothesis.recomendacion.nombre)}
                </p>
              )}
              {hypothesis.formula && !hypothesis.recomendacion && (
                <p className={`formula-badge formula-${hypothesis.formula.level}`}>
                  {evidenceLabel(hypothesis.formula.level)} · {formulaNameLabel(hypothesis.formula.formula_name)}
                </p>
              )}
              <ul aria-label={`Componentes de ${hypothesis.id}`}>
                {hypothesis.componentes.map((component) => (
                  <li key={component.id}>{component.nombre}</li>
                ))}
              </ul>
              <div className="hypothesis-card-footer">
                <time dateTime={hypothesis.creado_en}>
                  {new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" }).format(
                    new Date(hypothesis.creado_en),
                  )}
                </time>
                <button type="button" className="action-red action-inverse" onClick={event => inspectHypothesis(hypothesis, event.currentTarget)}>
                  Abrir ficha
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <AsyncBoundary key={recommendedProduct?.details.productCode ?? inspectedHypothesis?.id ?? "closed"}
        onDismiss={() => recommendedProduct ? setRecommendedProduct(null) : setInspectedHypothesis(null)}
        returnFocus={hypothesisReturnFocus}><Suspense fallback={<p role="status">Cargando ficha…</p>}>
      {inspectedHypothesis && productionProducts.some(product => product.details.productCode === inspectedHypothesis.id) && (
        <ProductSheet product={productionProducts.find(product => product.details.productCode === inspectedHypothesis.id)!} onClose={() => setInspectedHypothesis(null)} onOpenRecipe={openRecipeFromProduct} />
      )}
      {recommendedProduct && <ProductSheet product={recommendedProduct} onClose={() => setRecommendedProduct(null)} onBack={() => setRecommendedProduct(null)} backLabel="Volver a la ficha técnica" onOpenRecipe={openRecipeFromProduct} />}
      </Suspense></AsyncBoundary>
      {inspectedHypothesis && !recommendedProduct && !productionProducts.some(product => product.details.productCode === inspectedHypothesis.id) && (
        <ModalBackdrop
          className="modal-backdrop hypothesis-print-backdrop"
          labelledBy="hypothesis-sheet-title"
          onClose={() => setInspectedHypothesis(null)}
          returnFocus={hypothesisReturnFocus}
        >
          <section
            className="modal hypothesis-sheet hypothesis-print-region"
            data-testid="hypothesis-print-preview"
          >
            <div className="hypothesis-sheet-toolbar" role="group" aria-label="Acciones de la ficha técnica">
              <span>Ficha de mezcla · Vista previa · formato A4</span>
              <button type="button" className="action-red action-neutral" onClick={() => window.print()}>
                <PrintIcon /> Imprimir ficha
              </button>
              <button
                className="modal-close"
                type="button"
                onClick={() => setInspectedHypothesis(null)}
                aria-label="Cerrar ficha técnica"
                autoFocus
              >
                ×
              </button>
            </div>
            <div className="hypothesis-sheet-body" role="region" aria-labelledby="hypothesis-sheet-title" tabIndex={0}>
              <header className="hypothesis-print-header">
                <div>
                  <SheetMark preview />
                  <span>Laboratorio<br />Ficha técnica de experimentación</span>
                </div>
                <dl>
                  <div><dt>Documento</dt><dd>{inspectedHypothesis.id}</dd></div>
                  {sheetBlend && <div><dt>Alias</dt><dd>{sheetBlend.title}</dd></div>}
                  <div><dt>Estado</dt><dd>{sheetBlend ? "Guardada en este navegador" : statusLabel(inspectedHypothesis.estado)}</dd></div>
                </dl>
              </header>
              <p className="section-index">FICHA TÉCNICA · {sheetBlend ? "Mezcla personal" : statusLabel(inspectedHypothesis.estado)}</p>
              <h2 id="hypothesis-sheet-title">{sheetBlend?.title ?? inspectedHypothesis.id}</h2>
              <span className="hypothesis-sheet-objective">{objectiveLabel(inspectedHypothesis.objetivo)}</span>
              {sheetDraft?.unit === "g" && <section className="lab-sheet-quantities" aria-labelledby="sheet-quantities-title">
                <h3 id="sheet-quantities-title">Cantidades para preparar tu mezcla</h3>
                <p>Fórmula guardada: reproduce las cantidades registradas, no una recomendación validada.</p>
                <table>
                  <thead><tr><th scope="col">Ingrediente</th><th scope="col">Cantidad</th></tr></thead>
                  <tbody>{inspectedHypothesis.componentes.map(component => <tr key={component.id}>
                    <th scope="row">{component.nombre}</th>
                    <td>{formatGrams(sheetDraft.amounts[component.id])} g</td>
                  </tr>)}</tbody>
                  <tfoot><tr><th scope="row">Total del lote</th><td>{formatGrams(sheetTotal)} g</td></tr></tfoot>
                </table>
                <small>{sheetTotal === 100 ? "Lote de 100 g · 1 g = 1 %." : "Registro anterior, conservado sin convertir."} Estas cantidades son para preparar el sazonador, no la dosis que debes aplicar a una porción de alimento.</small>
              </section>}
              {matchingProducts.length > 0 && <section className="lab-product-recommendations" aria-labelledby="lab-matches-title">
                <h3 id="lab-matches-title">Tu mezcla se acerca a estos blends Lumbre</h3>
                <p>Te recomendamos conocer estos rubs de producción: comparten al menos el 80% de los ingredientes de la comparación.</p>
                {matchingProducts.map(match => <article key={match.product.id}>
                  <h4>{match.product.name}</h4>
                  <p><strong>{Math.round(match.score * 100)}% de similitud por ingredientes</strong> · {match.product.details.productCode} · {match.product.details.netContent}</p>
                  <p>En común: {match.product.details.components.filter(item => match.shared.includes(item.id)).map(item => item.nombre).join(", ")}.</p>
                  {match.missing.length > 0 && <p>El producto también incluye: {match.product.details.components.filter(item => match.missing.includes(item.id)).map(item => item.nombre).join(", ")}.</p>}
                  {match.extra.length > 0 && <p>Tu mezcla añade: {inspectedHypothesis.componentes.filter(item => match.extra.includes(item.id)).map(item => item.nombre).join(", ")}.</p>}
                  <button className="lab-product-link action-red action-outline" type="button" onClick={() => setRecommendedProduct(match.product)}>Ver ficha de {match.product.details.productCode}</button>
                </article>)}
                <small>Comparamos ingredientes idénticos del catálogo: coincidencias divididas entre todos los ingredientes distintos de ambas mezclas. Los ingredientes añadidos y los faltantes reducen la similitud. No conocemos las proporciones de producción: este porcentaje no equivale a sabor, dosificación ni fórmula iguales; distintas sales o chiles no se consideran idénticos.</small>
              </section>}
              {inspectedHypothesis.producto && (
                <section className="production-record">
                  <Image
                    src={inspectedHypothesis.producto.imagen}
                    alt={`Fotografía de ${inspectedHypothesis.producto.nombre}`}
                    width={320}
                    height={320}
                    unoptimized
                  />
                  <div>
                    <span>PRODUCTO EN PRODUCCIÓN</span>
                    <h3>{inspectedHypothesis.producto.nombre}</h3>
                    <p>{inspectedHypothesis.producto.descripcion}</p>
                    <small>Contenido neto: {inspectedHypothesis.producto.contenido_neto}</small>
                  </div>
                </section>
              )}
              {sheetDraft && sheetDraft.unit !== "g" && <section className="lab-sheet-quantities">
                <h3>Cantidades guardadas</h3>
                <p>Registro anterior en cucharaditas rasas de 5 ml; no convertido a gramos.</p>
                <ul>{inspectedHypothesis.componentes.map(component => <li key={component.id}>{component.nombre}: {sheetDraft.amounts[component.id]} cdta.</li>)}</ul>
              </section>}
              <p>{visibleText(inspectedHypothesis.hipotesis)}</p>
              <LabRadar items={ingredients.filter(item => inspectedHypothesis.componentes.some(component => component.id === item.id))}
                amounts={sheetDraft?.unit === "g" ? sheetDraft.amounts : undefined} intent={sheetDraft?.intent} />
              {inspectedHypothesis.formula && !inspectedHypothesis.recomendacion && (
                <section className={`formula-evidence formula-${inspectedHypothesis.formula.level}`}>
                  <span>{evidenceLabel(inspectedHypothesis.formula.level)}</span>
                  <h3>{formulaNameLabel(inspectedHypothesis.formula.formula_name)}</h3>
                  <dl>
                    <div>
                      <dt>Roles cubiertos</dt>
                      <dd>{inspectedHypothesis.formula.matched_roles.map(visibleText).join(" · ") || "Ninguno"}</dd>
                    </div>
                    {inspectedHypothesis.formula.missing_roles.length > 0 && (
                      <div>
                        <dt>Roles faltantes</dt>
                        <dd>{inspectedHypothesis.formula.missing_roles.map(visibleText).join(" · ")}</dd>
                      </div>
                    )}
                  </dl>
                  {inspectedHypothesis.formula.additional_profiles.length > 0 && (
                    <div className="additional-profiles">
                      <h4>Aportes fuera de la fórmula estándar</h4>
                      {inspectedHypothesis.formula.additional_profiles.map((profile) => (
                        <p key={profile.role}>
                          <strong>{visibleText(profile.role)}:</strong> {profile.ingredients.join(", ")} — {visibleText(profile.contribution)}.
                        </p>
                      ))}
                    </div>
                  )}
                </section>
              )}
              <h3>{inspectedHypothesis.producto ? "Ingredientes declarados" : "Componentes de la fórmula"}</h3>
              <ol className="hypothesis-components">
                {inspectedHypothesis.componentes.map((component) => (
                  <li key={component.id}>
                    <strong>{component.nombre}</strong>
                    <span>{familyLabel(component.familia)} · {component.id}</span>
                  </li>
                ))}
              </ol>
              <h3>{inspectedHypothesis.producto ? "Alcance del registro" : "Método propuesto"}</h3>
              <ol className="hypothesis-method">
                {inspectedHypothesis.metodo.map((step) => <li key={step}>{visibleText(step)}</li>)}
              </ol>
              {inspectedHypothesis.formula && !inspectedHypothesis.recomendacion && inspectedHypothesis.formula.sources.length > 0 && (
                <section className="formula-sources">
                  <h3>Referencias de la fórmula</h3>
                  <ul>
                    {inspectedHypothesis.formula.sources.map((source, index) => (
                      <li key={source.url}>
                        <a href={source.url} target="_blank" rel="noreferrer">Referencia externa {index + 1}</a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <small>
                Registrada el {new Intl.DateTimeFormat("es-MX", {
                  dateStyle: "long",
                  timeStyle: "short",
                }).format(new Date(inspectedHypothesis.creado_en))}
              </small>
            </div>
          </section>
        </ModalBackdrop>
      )}
    </div>
  );
}
