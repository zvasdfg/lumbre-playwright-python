"use client";

import Image from "./image";
import PrintIcon from "./print-icon";
import SheetMark from "./sheet-mark";
import ModalBackdrop from "./modal-backdrop";
import AsyncBoundary from "./async-boundary";
import { importWithRecovery } from "./import-with-recovery";
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { ingredients, ingredientFamilies } from "../data/ingredients";
import { ingredientObservations } from "../data/ingredient-observations";
import { ingredientTones } from "../data/ingredient-tones";
import { familyLabel, orderIngredientFamilies } from "./ingredient-family-presentation";
import { productionProducts, productionArchiveRecord } from "../data/production-products";
import { buildExpectedProfile, buildFormulaEvidence } from "../data/flavor-formulas";
import type { ExperimentProtocol, Ingredient } from "../data/ingredients";
import {
  LAB_BATCH_MAX_GRAMS, styles, toggleLabSelection, familyGuidance, validAmounts,
  validStoredAmounts, formulaSignature, normalizeLabSearch, createLabSearch, parseLabGrams, hasGramPrecision, labGramTotal,
  labStarterPreview, dominantTraits, recoverLabEditorDraft, readLabIntent, type LabIntent, type LabDraft, type LabSelection, type LabEditorDraft,
} from "./lab-formula";
import LabRadar from "./lab-radar";
import LabGuide from "./lab-guide";
import { describeIntent } from "./lab-sensory";
import LabAdjustPanel from "./lab-adjust-panel";
import { fitsScale, labSteps, toBatch } from "./lab-scale";
import type { BalanceOptions } from "./lab-adjust";
import LabKitchenPanel, { type KitchenTrial } from "./lab-kitchen-panel";
import { LabCompareDialog, LabJournal, LabSwap, LabReplaceDialog, type LabVersion } from "./lab-tools";
import { openLabStorage, libraryKey, editorKey, readTastings, type LabStorage, type LabTasting } from "./lab-storage";
import LabHeading from "./lab-heading";
import { productionMatches } from "./lab-product-matches";
import "./lab-formula.css";

const families = orderIngredientFamilies(ingredientFamilies);
const ingredientIds = new Set(ingredients.map(item => item.id));
// A fifth of the public teaching exercise in plate 017. The catalog has
// granulated garlic and onion instead of the original powders.
const practiceGrams = { sal_mar_gruesa: 40, pimienta_negra: 20, ajo_granulado: 15, cebolla_granulada: 15, comino: 10 };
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
const formatGrams = (value: number) => value.toLocaleString("es-MX", { maximumFractionDigits: 20 });

function GramInput({ id, name, value, onChange, description }: {
  id: string; name: string; value: string; onChange: (raw: string) => void; description?: string;
}) {
  const grams = parseLabGrams(value);
  const invalid = value !== "" && !(grams > 0 && grams <= LAB_BATCH_MAX_GRAMS);
  const message = grams > LAB_BATCH_MAX_GRAMS
    ? `Máximo ${LAB_BATCH_MAX_GRAMS} g.`
    : "Usa una cantidad mayor que cero con hasta dos decimales. Ejemplo: 0,25 o 0.25.";
  return <>
    <input id={id} type="text" inputMode="decimal" role="spinbutton" autoComplete="off"
      aria-label={name} aria-valuemin={0.01} aria-valuemax={LAB_BATCH_MAX_GRAMS}
      aria-valuenow={Number.isFinite(grams) ? grams : undefined}
      aria-invalid={invalid || undefined} aria-describedby={invalid ? `${id}-error` : description}
      ref={field => field?.setCustomValidity(invalid ? message : "")}
      value={value} onChange={event => onChange(event.target.value)}
      onKeyDown={event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        if (invalid) return;
        const cents = value ? Math.round(grams * 100) : 0;
        const next = Math.min(LAB_BATCH_MAX_GRAMS * 100, Math.max(1, cents + (event.key === "ArrowUp" ? 1 : -1)));
        onChange(String(next / 100));
      }} />
    {invalid && <small id={`${id}-error`}>{message}</small>}
  </>;
}

function LabStarter({ selection, items, onApply }: {
  selection: LabSelection;
  items: Ingredient[];
  onApply: (amounts: LabSelection["amounts"]) => void;
}) {
  const preview = labStarterPreview(selection);
  if (!preview) return null;
  const traits = items.flatMap(item => {
    const dominant = dominantTraits(item);
    return dominant.length ? [`${item.nombre} (${dominant.join(", ")})`] : [];
  });
  return <div className="lab-starter">
    <strong>Completa los gramos que faltan</strong>
    <p>Reparte lo que falta para 100 g entre los campos vacíos, con una diferencia máxima de 0.01 g.</p>
    {traits.length > 0 && <p>Rasgos intensos según el catálogo: {traits.join(" · ")}.</p>}
    <p id="lab-starter-preview" aria-live="polite">
      {preview.amounts
        ? `${preview.count} ${preview.count === 1 ? "campo vacío" : "campos vacíos"} · Total previsto: ${formatGrams(preview.total)} g. Se conserva lo que anotaste.`
        : preview.error}
    </p>
    <button className="lab-secondary-action" type="button" disabled={!preview.amounts}
      onClick={() => { if (preview.amounts) onApply(preview.amounts); }}>Completar a igual peso</button>
  </div>;
}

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
};

export default function IngredientLab({ cookContextLabel, cookContextActions, onOpenCookRecipe }: IngredientLabProps) {
  const loading = false;
  const loadingHypotheses = false;
  const hypothesisError = "";
  const [search, setSearch] = useState("");
  const [family, setFamily] = useState("todas");
  const [openFamilies, setOpenFamilies] = useState<string[]>([]);
  const [selection, setSelection] = useState<LabSelection>({ ids: [], amounts: {} });
  const [removedIngredient, setRemovedIngredient] = useState<{ id: string; index: number; amount: number; typed?: string; fromBench: boolean } | null>(null);
  const [deletedBlend, setDeletedBlend] = useState<{ blend: SessionBlend; index: number } | null>(null);
  const pendingQuantity = useRef<string | null>(null);
  const restoreBenchFocus = useRef(false);
  const removedIngredientUndo = useRef<HTMLButtonElement>(null);
  const deletedBlendUndo = useRef<HTMLButtonElement>(null);
  const sessionLibraryTitle = useRef<HTMLHeadingElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const benchTitle = useRef<HTMLHeadingElement>(null);
  const savedBlendAction = useRef<HTMLButtonElement>(null);
  const [hypothesisReturnFocus, setHypothesisReturnFocus] = useState<RefObject<HTMLElement | null>>();
  const { ids: selectedIds, amounts } = selection;
  const [heat, setHeat] = useState<"directo" | "indirecto">("directo");
  const [baseId, setBaseId] = useState("manual");
  const objective = `Fuego ${heat} · ${styles.find(style => style.id === baseId)!.name}`;
  const [blendTitle, setBlendTitle] = useState("Mi primera mezcla");
  const [sessionBlends, setSessionBlends] = useState<SessionBlend[]>([]);
  const [inspectedIngredient, setInspectedIngredient] = useState<Ingredient | null>(null);
  const [inspectedHypothesis, setInspectedHypothesis] = useState<ExperimentProtocol | null>(null);
  const sheetBlend = sessionBlends.find(blend => blend.id === inspectedHypothesis?.id);
  const sheetDraft = sheetBlend?.draft;
  const sheetTotal = sheetDraft ? labGramTotal(Object.values(sheetDraft.amounts)) : 0;
  const [recommendedProduct, setRecommendedProduct] = useState<typeof productionProducts[number] | null>(null);
  const matchingProducts = inspectedHypothesis?.tipo_registro === "hipotesis_usuario"
    ? productionMatches(inspectedHypothesis.componentes.map(item => item.id)) : [];
  const [protocol, setProtocol] = useState<ExperimentProtocol | null>(null);
  const [protocolCreated, setProtocolCreated] = useState<boolean | null>(null);
  const [creating, setCreating] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [draftStorageAvailable, setDraftStorageAvailable] = useState(true);
  const storage = useRef<LabStorage | null>(null);
  const [previous, setPrevious] = useState<LabEditorDraft>();
  const [guideRevision, setGuideRevision] = useState(0);
  const [pending, setPending] = useState<{ next: LabEditorDraft; origin?: string; warning?: string; settings?: BalanceOptions }>();
  const [compare, setCompare] = useState<[string, string]>();
  const [swapping, setSwapping] = useState(false);
  const [intent, setIntent] = useState<LabIntent>();
  const [tool, setTool] = useState<{ name: "adjust" | "kitchen"; filters?: boolean }>();
  const [applied, setApplied] = useState<{ selection: LabSelection; settings: BalanceOptions }>();
  const settings = applied?.selection === selection ? applied.settings : intent?.banned?.length ? { banned: intent.banned } : undefined;
  const step = settings?.step ?? (intent?.step && fitsScale(selection, intent.step)
    ? intent.step : labSteps.find(unit => fitsScale(selection, unit)) ?? 0.01);
  const [trial, setTrial] = useState<KitchenTrial>();
  const [undo, setUndo] = useState<{ selection: LabSelection; intent?: LabIntent; settings?: BalanceOptions; result: LabSelection; label: string }>();
  // Never carry an application rate over to a different recipe or fire.
  useEffect(() => { setTrial(undefined); }, [selection, heat]);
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

  const searchIngredients = useMemo(() => createLabSearch(ingredients, familyLabel), []);
  const searchMatches = useMemo(() => searchIngredients(search), [searchIngredients, search]);
  const filteredIngredients = useMemo(() => searchMatches.filter(ingredient => family === "todas" || ingredient.familia === family), [family, searchMatches]);
  const familyHidesMatches = family !== "todas" && searchMatches.length > 0 && filteredIngredients.length === 0;
  // Related ingredients are not synonyms. Only offer to browse the family;
  // never add a different sugar to the user's blend.
  const offerSweeteners = /^(?:azucar\s+)?(?:mascabad[oa]|mascavad[oa]|piloncillo)$/.test(normalizeLabSearch(search))
    && families.includes("Endulzante");

  const groupedIngredients = useMemo(
    () =>
      families
        .map((familyName) => ({
          family: familyName,
          ingredients: filteredIngredients.filter(
            (ingredient) => ingredient.familia === familyName,
          ),
        }))
        .filter((group) => group.ingredients.length > 0),
    [filteredIngredients],
  );

  const visibleOpenFamilies = openFamilies.filter((familyName) =>
    groupedIngredients.some((group) => group.family === familyName),
  );
  const expandedFamilies = visibleOpenFamilies.length
    ? visibleOpenFamilies
    : groupedIngredients.slice(0, 1).map((group) => group.family);
  const inlineQuantityIds = new Set(groupedIngredients
    .filter(group => expandedFamilies.includes(group.family))
    .flatMap(group => group.ingredients.map(item => item.id)));
  const showInlineIngredientUndo = !!removedIngredient && !removedIngredient.fromBench && inlineQuantityIds.has(removedIngredient.id);

  function setFamilyOpen(familyName: string, open: boolean) {
    setOpenFamilies((current) =>
      open
        ? [...new Set([...current, familyName])]
        : current.filter((candidate) => candidate !== familyName),
    );
  }
  const selectedIngredients = selectedIds
    .map((id) => ingredients.find((ingredient) => ingredient.id === id))
    .filter((ingredient) => ingredient !== undefined);

  const currentAmounts = Object.fromEntries(selectedIds.map(id => [id, amounts[id]]));
  const quantitiesValid = validAmounts(selectedIds, currentAmounts, "g") && styles.find(style => style.id === baseId)!.heats.includes(heat);
  const badDecimal = selectedIds.some(id => !hasGramPrecision(amounts[id]) && (!Number.isNaN(amounts[id]) || selection.typed?.[id]));
  const batchGrams = labGramTotal(Object.values(currentAmounts).filter(grams => Number.isFinite(grams) && grams > 0));
  const excessGrams = batchGrams - LAB_BATCH_MAX_GRAMS;
  const normalized = !quantitiesValid && !badDecimal ? toBatch(selection) : null;
  const batchStatus = badDecimal ? "Anota una cantidad mayor que cero con hasta dos decimales por ingrediente. Puedes usar coma o punto."
    : excessGrams > 0
    ? `Lote: ${formatGrams(batchGrams)} / ${LAB_BATCH_MAX_GRAMS} g. Reduce ${formatGrams(Math.round(excessGrams * 100) / 100)} g para guardar.`
    : quantitiesValid ? `Lote: ${formatGrams(batchGrams)} / ${LAB_BATCH_MAX_GRAMS} g. Cada gramo equivale al 1 % de la mezcla.`
    : selectedIds.length === 0 ? "Agrega ingredientes para empezar."
    : selectedIds.length === 1 ? "Agrega al menos otro ingrediente."
    : Object.values(currentAmounts).some(grams => !Number.isFinite(grams) || grams <= 0)
    ? "Anota una cantidad mayor que cero para cada ingrediente."
    : excessGrams < 0 ? `Lote: ${formatGrams(batchGrams)} / 100 g. Faltan ${formatGrams(Math.round(-excessGrams * 100) / 100)} g para guardar.`
    : "Revisa las cantidades para tu tipo de cocción.";
  const title = blendTitle.trim();
  const aliasValid = title.length >= 3 && title.length <= 80;
  const draft = quantitiesValid ? { baseId, amounts: currentAmounts, unit: "g", heat, referencePolicy: "manual-v1", intent } as const : null;
  const focus = draft && describeIntent(ingredients, currentAmounts, intent);
  const signature = draft && formulaSignature(objective, draft);
  const existingBlend = signature ? sessionBlends.find(blend => blend.protocol.firma === signature) : undefined;
  const editor = { selection, heat, title: blendTitle, intent };
  const dirty = selectedIds.length > 0 && (!existingBlend || title !== existingBlend.title);
  const versions: LabVersion[] = sessionBlends.flatMap(({ id, title, draft }) =>
    draft?.unit === "g" && draft.heat ? [{ id, title, amounts: draft.amounts, heat: draft.heat, intent: draft.intent }] : []);
  if (draft && !existingBlend) versions.push({ id: "editor", title: title || "Sin nombre", heat, amounts: currentAmounts, intent });
  const currentId = existingBlend?.id ?? "editor";
  const reference = versions.find(v => v.id === originId && v.id !== currentId) ?? versions.find(v => v.id !== currentId);
  const storageLabel = storage.current?.scope === "session"
    ? "Solo en esta pestaña hasta cerrarla: el navegador no permite guardar entre visitas."
    : "En este navegador, sin cuenta. Si borras los datos del sitio, perderás las mezclas y sus notas.";

  function toggleIngredient(id: string, fromBench = false) {
    const index = selectedIds.indexOf(id);
    if (index !== -1 && selectedIds.length === 1) setIntent(undefined);
    if (index !== -1) {
      setRemovedIngredient({ id, index, amount: amounts[id], typed: selection.typed?.[id], fromBench });
      if (fromBench) restoreBenchFocus.current = true;
    } else if (removedIngredient?.id === id && selectedIds.length < 12) {
      setRemovedIngredient(null);
    }
    if (!selectedIds.includes(id) && selectedIds.length < 12) pendingQuantity.current = id;
    setProtocol(null);
    setProtocolCreated(null);
    setSaveNotice("");
    setSelection(current => {
      const next = toggleLabSelection(current, id, ingredients, "manual");
      if (next === current) return current;
      return next;
    });
  }

  function undoIngredientRemoval() {
    const removed = removedIngredient;
    if (!removed || selectedIds.length >= 12 || selectedIds.includes(removed.id)) return;
    pendingQuantity.current = removed.fromBench ? "bench:" + removed.id : removed.id;
    setSelection(current => ({
      ids: [...current.ids.slice(0, removed.index), removed.id, ...current.ids.slice(removed.index)],
      amounts: { ...current.amounts, [removed.id]: removed.amount },
      typed: removed.typed ? { ...current.typed, [removed.id]: removed.typed } : current.typed,
    }));
    setRemovedIngredient(null);
    setProtocol(null);
    setProtocolCreated(null);
    setSaveNotice("");
  }

  function focusEditor(node: HTMLElement | null, block: ScrollLogicalPosition = "nearest") {
    if (!node) return;
    node.focus({ preventScroll: true });
    node.scrollIntoView({ behavior: "instant", block });
  }

  useLayoutEffect(() => {
    const target = pendingQuantity.current;
    if (target === null) return;
    const id = target.replace(/^bench:/, "");
    pendingQuantity.current = null;
    const input = (!target.startsWith("bench:") && document.getElementById(`lab-grams-${id}`))
      || document.getElementById(`lab-bench-grams-${id}`);
    if (input) {
      input.focus({ preventScroll: true });
      input.scrollIntoView({ behavior: "instant", block: "nearest" });
    }
  }, [selection.ids]);

  useLayoutEffect(() => {
    if (restoreBenchFocus.current && removedIngredient) {
      restoreBenchFocus.current = false;
      focusEditor(removedIngredientUndo.current);
    }
  }, [removedIngredient]);

  useLayoutEffect(() => {
    if (deletedBlend) focusEditor(deletedBlendUndo.current);
  }, [deletedBlend]);

  function quantityEditor(ingredient: Ingredient, catalog = false) {
    const id = ingredient.id;
    const text = selection.typed?.[id] ?? (Number.isFinite(amounts[id]) ? String(amounts[id]) : "");
    return <label className="lab-quantity">
      <span>{quantitiesValid && !catalog ? `g · ${formatGrams(amounts[id])} %` : "Gramos"}</span>
      <GramInput id={`lab-${catalog ? "" : "bench-"}grams-${id}`} name={`Gramos de ${ingredient.nombre}${catalog ? " en el catálogo" : ""}`} value={text}
        onChange={raw => {
          setSelection(current => {
            const typed = { ...current.typed };
            if (raw) typed[id] = raw;
            else delete typed[id];
            return { ...current, typed, amounts: { ...current.amounts, [id]: parseLabGrams(raw) } };
          });
          setProtocol(null); setProtocolCreated(null); setSaveNotice("");
        }} />
    </label>;
  }

  function inspectHypothesis(hypothesis: ExperimentProtocol, returnTarget?: HTMLElement | RefObject<HTMLElement | null>) {
    setHypothesisReturnFocus(returnTarget instanceof HTMLElement ? { current: returnTarget } : returnTarget);
    setInspectedHypothesis(hypothesis);
  }

  function openSavedBlend(blend: SessionBlend, returnTarget?: HTMLElement | RefObject<HTMLElement | null>) {
    setProtocol(blend.protocol);
    setProtocolCreated(false);
    inspectHypothesis(blend.protocol, returnTarget);
  }

  function renameSavedBlend(blend: SessionBlend) {
    if (!aliasValid || title === blend.title) return;
    const renamed = { ...blend, title };
    const nextBlends = sessionBlends.map(item => item.id === blend.id ? renamed : item);
    try {
      storage.current!.write(libraryKey, JSON.stringify(nextBlends));
      setError("");
      setSessionBlends(nextBlends);
      setSaveNotice("Alias actualizado. La fórmula de la ficha no cambió.");
      openSavedBlend(renamed, savedBlendAction);
    } catch {
      setError("No se pudo actualizar el alias. Revisa los permisos de almacenamiento del navegador.");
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
      setProtocol(createdProtocol);
      setProtocolCreated(true);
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
    if (protocol?.id === blend.protocol.id) {
      setProtocol(null);
      setProtocolCreated(null);
    }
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

  function loadEditor(next: LabEditorDraft, origin?: string, warning = "", settings?: BalanceOptions) {
    setPending(undefined);
    setApplied(settings ? { selection: next.selection, settings } : undefined);
    setIntent(next.intent);
    setUndo(undefined);
    setGuideRevision(current => current + 1);
    setOriginId(origin);
    setBaseId("manual");
    setHeat(next.heat);
    setSelection(next.selection);
    setBlendTitle(next.title);
    setProtocol(null);
    setProtocolCreated(null);
    setRemovedIngredient(null);
    setSaveNotice("");
    setError(warning);
    setSearch(""); setFamily("todas"); setOpenFamilies([]);
    window.requestAnimationFrame(() => focusEditor(next.selection.ids.length ? benchTitle.current : searchInput.current, "start"));
  }

  function requestLoad(next: LabEditorDraft, origin?: string, warning?: string, settings?: BalanceOptions) {
    if (dirty) setPending({ next, origin, warning, settings });
    else loadEditor(next, origin, warning, settings);
  }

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

  function applyTool(next: LabSelection, axis?: string, options?: BalanceOptions, levels?: LabIntent["levels"]) {
    if (options) setApplied({ selection: next, settings: options });
    setTool(undefined);
    setUndo({ selection, intent, settings, result: next, label: options ? "Ajuste aplicado" : "Lote ajustado a 100 g" });
    if (options) {
      const goal = intent?.axis ?? axis;
      setIntent(goal || options.banned?.length || options.step ? {
        food: intent?.food, axis: goal, changedAxis: axis, before: currentAmounts,
        banned: options.banned, step: options.step, levels,
      } : undefined);
    }
    setSelection(next);
    setRemovedIngredient(null);
    setProtocol(null); setProtocolCreated(null); setSaveNotice(""); setError("");
    if (existingBlend) setOriginId(existingBlend.id);
    window.requestAnimationFrame(() => focusEditor(benchTitle.current, "start"));
  }

  // Do not expose the free table under the pointer before the guide (or
  // the recovered draft) takes its place on the next frame.
  if (!hydrated) return <div className="ingredient-lab" aria-busy="true"><LabHeading /></div>;

  const heatControl = <label className="lab-guide-food"><span id="lab-heat-label">Tipo de fuego</span>
    <select aria-labelledby="lab-heat-label" value={heat} onChange={event => {
      setHeat(event.target.value as LabEditorDraft["heat"]); setProtocol(null); setProtocolCreated(null); setSaveNotice("");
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

      <LabGuide key={guideRevision} hasDraft={selectedIds.length > 0} heat={heat} heatControl={heatControl}
        onApply={(next, options) => requestLoad(next, undefined, undefined, options)}
        onResume={() => focusEditor(benchTitle.current, "start")}
        onManual={() => requestLoad({ selection: { ids: [], amounts: {} }, heat, title: "Mi primera mezcla" })}
        illustration={item => <IngredientIllustration ingredient={item} overview />} />
      {previous && <div className="lab-backup">
        <span>Borrador anterior: <strong>{previous.title || "Sin nombre"}</strong></span>
        <button type="button" className="action-red action-inverse" onClick={() => {
          setPrevious(dirty ? editor : undefined);
          loadEditor(previous);
        }}>Recuperar borrador</button>
      </div>}
      {pending && <LabReplaceDialog current={blendTitle} backup={previous?.title} onClose={() => setPending(undefined)}
        onConfirm={() => { setPrevious(editor); loadEditor(pending.next, pending.origin, pending.warning, pending.settings); }} />}
      {swapping && <LabSwap editor={editor} backup={dirty ? previous?.title : undefined} onClose={() => setSwapping(false)}
        onApply={next => {
          if (dirty) setPrevious(editor);
          setSwapping(false);
          loadEditor({ selection: next, heat, intent: intent && { food: intent.food, axis: intent.axis, banned: intent.banned, step, before: currentAmounts },
            title: `${(title || "Mi mezcla").slice(0, 68)} · variante` }, existingBlend?.id ?? originId);
        }} />}
      {tool?.name === "adjust" && quantitiesValid && <LabAdjustPanel expanded selection={selection} intent={intent}
        initial={{ ...settings, step }} showFilters={tool.filters} onApply={applyTool} onClose={() => setTool(undefined)} />}
      {tool?.name === "kitchen" && <LabKitchenPanel selection={selection} heat={heat} trial={trial} onTrialChange={setTrial}
        food={intent?.food} step={step} onClose={() => setTool(undefined)} />}
      {compare && <LabCompareDialog versions={versions} initial={compare} onClose={() => setCompare(undefined)} />}
      {journal && <LabJournal title={journal.title} entries={journal.tastings ?? []} intent={journal.draft?.intent}
        onSave={entries => saveTastings(journal, entries)} onClose={() => setJournalId(undefined)} />}

      {cookContextLabel && <div className="lab-cook-context">
        <p>Preparación: <strong>{cookContextLabel}</strong></p>
        {cookContextActions}
      </div>}
      <div className="lab-formula-start">
        <p className="section-index">01 · Mesa libre</p>
        {selectedIds.length > 0 && <div className="lab-toolbar">{heatControl}</div>}
        <p>Elige de 2 a 12 ingredientes. Ajusta los gramos en «Tu mezcla» hasta sumar exactamente 100 g. Cada gramo representa el 1 %.</p>
        {!selectedIds.length && <details className="lab-example">
          <summary>¿Primera vez? Ver ejemplo de 100 g</summary>
          <p>Prueba con sal de mar, pimienta negra, ajo, cebolla y comino. Adaptación de la lámina 017 con ajo y cebolla granulados. Es un ejercicio editable, no un producto Lumbre.</p>
          {removedIngredient && <p>Al cargar el ejemplo ya no podrás deshacer la última retirada.</p>}
          <button type="button" className="action-red action-paper" onClick={() => {
            setRemovedIngredient(null);
            setIntent(undefined);
            setSelection({ ids: Object.keys(practiceGrams), amounts: { ...practiceGrams } });
            setBaseId("manual");
            setProtocol(null);
            setProtocolCreated(null);
            setError("");
            setSaveNotice("");
            window.requestAnimationFrame(() => focusEditor(benchTitle.current, "start"));
          }}>Probar ejemplo de 100 g</button>
        </details>}
      </div>
      <div className="lab-workspace">
        <div className="lab-catalog">
          <p className="section-index">02 · Explora los ingredientes</p>
          <p className="ingredient-illustration-guide">Abre la ficha para ver el detalle de cada lámina.</p>
          <div className="lab-toolbar">
            <label className="lab-search">
              <span>Buscar componente</span>
              <input
                type="search"
                ref={searchInput}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Chile, sal, cítrico..."
              />
            </label>
            <label>
              <span id="lab-family-label">Familia</span>
              <select aria-labelledby="lab-family-label" value={family} onChange={(event) => setFamily(event.target.value)}>
                <option value="todas">Todas las familias</option>
                {families.map((familyName) => (
                  <option key={familyName} value={familyName}>{familyLabel(familyName)}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="lab-catalog-actions">
            <div className="catalog-status" aria-live="polite">
              {loading ? "Consultando la despensa..." : filteredIngredients.length === 1 ? "1 componente encontrado" : `${filteredIngredients.length} componentes encontrados`}
            </div>
            <button type="button" className="lab-review-button action-red action-paper" onClick={() => focusEditor(benchTitle.current, "start")}>
              Ver mi mezcla ({selectedIds.length})
            </button>
          </div>
          <div className="ingredient-groups" data-testid="ingredient-catalog">
            {groupedIngredients.map((group) => {
              const selectedInFamily = selectedIngredients.filter(item => item.familia === group.family).length;
              return (
              <details
                className="ingredient-family-group"
                key={group.family}
                data-family={group.family}
                open={expandedFamilies.includes(group.family)}
                onToggle={(event) => setFamilyOpen(group.family, event.currentTarget.open)}
              >
                <summary className="family-group-heading">
                  <h3 id={`family-${group.family}`}>{familyLabel(group.family)}</h3>
                  <span>{group.ingredients.length} {group.ingredients.length === 1 ? "componente" : "componentes"}{search.trim() ? " en la búsqueda" : ""}, {selectedInFamily} {selectedInFamily === 1 ? "seleccionado" : "seleccionados"}{search.trim() ? " en la familia" : ""}</span>
                </summary>
                <p className="lab-family-guidance">{familyGuidance[group.family]}</p>
                <div className="ingredient-grid">
                  {group.ingredients.map(ingredient => {
                    const isSelected = selectedIds.includes(ingredient.id);
                    const banned = intent?.banned?.includes(ingredient.id);
                    return (
                      <article className="ingredient-card" key={ingredient.id} data-testid="ingredient-card">
                        <button
                          className="ingredient-specimen specimen-observation"
                          type="button"
                          onClick={() => setInspectedIngredient(ingredient)}
                          aria-label="Ficha"
                          aria-describedby={`lab-ingredient-name-${ingredient.id}`}
                          data-ingredient-id={ingredient.id}
                        >
                          <span className="ingredient-overview-window"><IngredientIllustration ingredient={ingredient} overview /></span>
                          <span className="ingredient-observation-station observation-station-a" aria-hidden="true">A</span>
                          <IngredientToneSwatch ingredient={ingredient} />
                          <span className="ingredient-specimen-link" aria-hidden="true">Ficha →</span>
                        </button>
                        <h3 id={`lab-ingredient-name-${ingredient.id}`}>{ingredient.nombre}</h3>
                        <div className="ingredient-actions">
                          <button
                            type="button"
                            className={isSelected ? "lab-secondary-action" : "action-red action-paper"}
                            aria-pressed={isSelected}
                            disabled={!isSelected && (banned || selectedIds.length === 12)}
                            onClick={() => toggleIngredient(ingredient.id)}
                          >
                            {isSelected ? "Retirar" : banned ? "Excluido" : "Agregar"}
                          </button>
                        </div>
                        {isSelected && inlineQuantityIds.has(ingredient.id) && quantityEditor(ingredient, true)}
                        {showInlineIngredientUndo && removedIngredient?.id === ingredient.id && <div className="lab-undo-row">
                          <p role="status">Ingrediente retirado.</p>
                          <button type="button" className="lab-secondary-action" disabled={selectedIds.length >= 12} onClick={undoIngredientRemoval}>Deshacer retirada</button>
                        </div>}
                      </article>
                    );
                  })}
                </div>
              </details>
            ); })}
          </div>
          {!loading && filteredIngredients.length === 0 && (
            <div className="lab-empty">
              <p>{familyHidesMatches ? `La familia ${familyLabel(family)} oculta las coincidencias de tu búsqueda.`
                : offerSweeteners ? "Este ingrediente no está en el catálogo. Puedes consultar otros endulzantes sin modificar tu mezcla."
                : "No hay componentes que coincidan con la búsqueda."}</p>
              {!familyHidesMatches && offerSweeteners && <button type="button" className="action-red action-paper" onClick={() => {
                setSearch(""); setFamily("Endulzante"); focusEditor(searchInput.current);
              }}>Ver endulzantes disponibles</button>}
              {familyHidesMatches ? <button type="button" className="action-red action-inverse" onClick={() => { setFamily("todas"); focusEditor(searchInput.current); }}>Quitar filtro {familyLabel(family)}</button>
                : search.trim() && <button type="button" className="action-red action-inverse" onClick={() => { setSearch(""); focusEditor(searchInput.current); }}>Limpiar búsqueda</button>}
            </div>
          )}
        </div>

        <aside className="experiment-bench" aria-labelledby="bench-title">
          <div className="lab-bench-review" role="group" aria-label="Revisión de ingredientes" tabIndex={0}>
            <p className="section-index">03 · Revisa y guarda</p>
            <h3 id="bench-title" ref={benchTitle} tabIndex={-1}>Tu mezcla</h3>
            <p aria-live="polite">{quantitiesValid && <strong>100&nbsp;g · </strong>}{selectedIds.length} {selectedIds.length === 1 ? "ingrediente" : "ingredientes"} · <span>Fuego&nbsp;{heat}</span></p>
            {quantitiesValid && <div className="lab-bench-actions" role="group" aria-label="Herramientas de tu mezcla">
              <button type="button" className="action-red action-ink" onClick={() => setTool({ name: "adjust" })}>Ajustar sabor</button>
              <button type="button" className="action-red action-neutral" onClick={() => setTool({ name: "kitchen" })}>Cómo usarla</button>
              <button type="button" className="action-red action-neutral" onClick={() => setTool({ name: "adjust", filters: true })}>Restricciones</button>
            </div>}
            {focus && <div className="lab-focus-readout" aria-live="polite">
              <strong>{focus.summary}</strong>
              {focus.changed && <span>{focus.detail}</span>}
            </div>}
            {undo && undo.result === selection && <div className="lab-undo-row">
              <p role="status">{undo.label} · {formatGrams(batchGrams)} g</p>
              <button type="button" className="lab-secondary-action" onClick={() => {
                setApplied(undo.settings ? { selection: undo.selection, settings: undo.settings } : undefined);
                setSelection(undo.selection); setIntent(undo.intent); setUndo(undefined);
                setProtocol(null); setProtocolCreated(null); setSaveNotice("");
                focusEditor(benchTitle.current, "start");
              }}>Deshacer cambio</button>
            </div>}
            {removedIngredient && !showInlineIngredientUndo && <div className="lab-undo-row">
              <p role="status">Retiraste {ingredients.find(item => item.id === removedIngredient.id)?.nombre}.</p>
              <button type="button" className="lab-secondary-action" ref={removedIngredientUndo} disabled={selectedIds.length >= 12} onClick={undoIngredientRemoval}>Deshacer retirada</button>
            </div>}

            <ol className="selected-ingredients" aria-label="Componentes seleccionados">
              {selectedIngredients.map((ingredient, index) => (
                <li key={ingredient.id}>
                  <span>{index + 1}</span>
                  <div><strong>{ingredient.nombre}</strong><small>{familyLabel(ingredient.familia)}</small>
                    {quantityEditor(ingredient)}
                  </div>
                  <button type="button" className="lab-secondary-action" onClick={() => toggleIngredient(ingredient.id, true)} aria-label={`Retirar ${ingredient.nombre}`}>×</button>
                </li>
              ))}
            </ol>

            {normalized && <div className="lab-starter">
              <strong>{batchStatus}</strong>
              <p>Reparte 100 g en la misma proporción, redondeando a 0.01 g. Podrás deshacer el cambio.</p>
              <button type="button" className="action-red action-ink" onClick={() => applyTool(normalized)}>Ajustar a 100 g</button>
            </div>}
            <LabStarter selection={selection} items={selectedIngredients} onApply={next => {
              setSelection(current => ({ ...current, amounts: next }));
              setProtocol(null);
              setProtocolCreated(null);
              setSaveNotice("");
              window.requestAnimationFrame(() => focusEditor(benchTitle.current, "start"));
            }} />
            {heat === "directo" && selectedIngredients.some(item => item.familia === "Endulzante") && <p>La mezcla contiene endulzante: vigila el dorado durante la cocción directa.</p>}
            <div className="lab-tool-actions">
              <button type="button" className="lab-review-button action-red action-neutral" onClick={() => focusEditor(searchInput.current)}>Volver a ingredientes</button>
              {quantitiesValid && <button type="button" className="action-red action-neutral" onClick={() => setSwapping(true)}>Cambiar un ingrediente</button>}
              {quantitiesValid && reference && <button type="button" className="action-red action-neutral"
                onClick={() => setCompare([reference.id, currentId])}>Comparar mezclas</button>}
            </div>
            {quantitiesValid && !selectedIngredients.some(item => item.familia === "Sal") && <p>Mezcla sin sal añadida: registra por separado si salas el alimento.</p>}
            <div className="lab-bench-info">
              <small className="read-only-note">
                {dirty && <strong>Borrador sin guardar. </strong>}
                {draftStorageAvailable ? storageLabel : "El navegador no permite conservar el borrador en esta pestaña. Si recargas, podrías perder estos cambios."}
              </small>
              {selectedIds.length === 12 && <small className="bench-limit">La mesa admite un máximo de 12 componentes.</small>}

              <details className="lab-bench-notes">
                <summary>Cómo se guardan las cantidades</summary>
                <p>Agregar un ingrediente deja sus gramos vacíos; retirar uno actualiza el total sin redistribuir los demás. Completa 100 g para guardar. No es obligatorio incluir una familia en particular. La mezcla queda pendiente de prueba.</p>
                {existingBlend && <p>Para guardar una variante aparte, cambia los ingredientes, los gramos o el fuego.</p>}
              </details>

              {protocol && (
                <div className="protocol-result" role="region" aria-live="polite" aria-labelledby="protocol-title">
                  <span>{protocol.id} · Ficha local</span>
                  <h4 id="protocol-title">
                    {protocolCreated ? "Mezcla guardada" : "Mezcla ya guardada"}
                  </h4>
                </div>
              )}
            </div>
          </div>
          <div className="lab-bench-save">
            <p aria-live="polite">{batchStatus}</p>
            <label className="experiment-objective">
              <span>Nombre de tu mezcla</span>
              <input
                type="text"
                minLength={3}
                maxLength={80}
                value={blendTitle}
                aria-describedby="lab-alias-help"
                aria-invalid={!aliasValid || undefined}
                placeholder="Ej. Corteza dulce de la casa"
                onChange={(event) => { setBlendTitle(event.target.value); setProtocol(null); setProtocolCreated(null); setSaveNotice(""); }}
              />
            </label>
            <small className="lab-alias-help" id="lab-alias-help">Escribe al menos 3 caracteres.</small>
            {existingBlend ? <div className="lab-duplicate-actions">
              <p role="status">Esta mezcla ya está guardada como «{existingBlend.title}».</p>
              <button ref={savedBlendAction} type="button" className="action-red action-ink" onClick={event => openSavedBlend(existingBlend, event.currentTarget)}>Abrir ficha guardada</button>
              {aliasValid && title !== existingBlend.title && <button type="button" className="action-red action-neutral" onClick={() => renameSavedBlend(existingBlend)}>Renombrar ficha guardada</button>}
            </div> : <button
              className="button create-protocol action-red action-ink"
              type="button"
              disabled={!hydrated || !quantitiesValid || creating || !aliasValid}
              onClick={createProtocol}
            >
              {creating
                ? "Documentando..."
                : "Guardar mezcla"}
            </button>}
            {error && <p className="lab-error" role="alert">{error}</p>}
            {saveNotice && <p role="status">{saveNotice}</p>}
          </div>
        </aside>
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

      {inspectedIngredient && (
        <ModalBackdrop className="modal-backdrop" labelledBy="ingredient-title" onClose={() => setInspectedIngredient(null)}>
          <section className="modal ingredient-sheet">
            <button className="modal-close" type="button" onClick={() => setInspectedIngredient(null)} aria-label="Cerrar ficha">×</button>
            <p className="section-index">FICHA DE COMPONENTE · {statusLabel(inspectedIngredient.estado)}</p>
            <div className="ingredient-sheet-intro">
              <h2 id="ingredient-title">{inspectedIngredient.nombre}</h2>
              <span className="ingredient-family">{familyLabel(inspectedIngredient.familia)}</span>
            </div>
            <IngredientObservationPlate ingredient={inspectedIngredient} />
            <p>{visibleText(inspectedIngredient.descripcion) || "Este componente todavía no tiene una descripción validada en laboratorio."}</p>
            <dl className="ingredient-data-status">
              <div><dt>Perfil sensorial</dt><dd>{Object.values(inspectedIngredient.perfil_sensorial).filter((value) => value !== null).length} / {Object.keys(inspectedIngredient.perfil_sensorial).length}</dd></div>
              <div><dt>Compatibilidades</dt><dd>{Object.values(inspectedIngredient.compatibilidad).filter((value) => value !== null).length} / {Object.keys(inspectedIngredient.compatibilidad).length}</dd></div>
              <div><dt>Experimentos</dt><dd>{inspectedIngredient.experimentos.length}</dd></div>
            </dl>
            <p className="pending-note">Próximo paso: ejecutar una prueba controlada y documentar dosificación, temperatura, aroma, color y costra.</p>
            <button className={selectedIds.includes(inspectedIngredient.id) ? "lab-secondary-action" : "action-red action-ink"} type="button" onClick={() => { toggleIngredient(inspectedIngredient.id); setInspectedIngredient(null); }} disabled={!selectedIds.includes(inspectedIngredient.id) && (intent?.banned?.includes(inspectedIngredient.id) || selectedIds.length === 12)}>
              {selectedIds.includes(inspectedIngredient.id) ? "Retirar de la fórmula" : intent?.banned?.includes(inspectedIngredient.id) ? "Excluido en Restricciones" : "Agregar a la fórmula"}
            </button>
          </section>
        </ModalBackdrop>
      )}

      <AsyncBoundary><Suspense fallback={<p role="status">Cargando ficha…</p>}>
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
              <span>Vista previa · formato A4</span>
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
