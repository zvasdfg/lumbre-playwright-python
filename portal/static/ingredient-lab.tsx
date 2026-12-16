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
  validStoredAmounts, formulaSignature, normalizeLabSearch, labSearchIndex, parseLabGrams, hasGramPrecision, labGramTotal,
  labStarterPreview, dominantTraits, recoverLabEditorDraft, type LabDraft, type LabSelection,
} from "./lab-formula";
import LabRadar from "./lab-radar";
import { productionMatches } from "./lab-product-matches";
import "./lab-formula.css";

const families = orderIngredientFamilies(ingredientFamilies);
const ingredientIds = new Set(ingredients.map(item => item.id));
// A fifth of the public teaching exercise in plate 017. The catalog has
// granulated garlic and onion instead of the original powders.
const practiceGrams = { sal_mar_gruesa: 8, pimienta_negra: 4, ajo_granulado: 3, cebolla_granulada: 3, comino: 2 };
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
};

const SESSION_BLEND_STORAGE_KEY = "lumbre.ingredient-lab.session-blends.v1";
const EDITOR_DRAFT_STORAGE_KEY = "lumbre.ingredient-lab.editor-draft.v1";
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
  const [grams, setGrams] = useState("1");
  const preview = labStarterPreview(selection, parseLabGrams(grams));
  if (!preview) return null;
  const traits = items.flatMap(item => {
    const dominant = dominantTraits(item);
    return dominant.length ? [`${item.nombre} (${dominant.join(", ")})`] : [];
  });
  return <div className="lab-starter">
    <strong>Completa los gramos que faltan</strong>
    <p>Solo los campos vacíos reciben el mismo peso. El radar considera toda la mezcla. No es una fórmula comercial.</p>
    {traits.length > 0 && <p>Rasgos intensos según el catálogo: {traits.join(" · ")}.</p>}
    <label className="lab-quantity">
      <span>Gramos por campo vacío</span>
      <GramInput id="lab-starter-grams" name="Gramos por campo vacío" value={grams}
        onChange={setGrams} description="lab-starter-preview" />
    </label>
    <p id="lab-starter-preview" aria-live="polite">
      {preview.amounts
        ? `${preview.count} ${preview.count === 1 ? "campo vacío" : "campos vacíos"} · Total previsto: ${formatGrams(preview.total)} g. Se conserva lo que anotaste.`
        : preview.error}
    </p>
    <button className="lab-secondary-action" type="button" disabled={!preview.amounts}
      onClick={() => { if (preview.amounts) onApply(preview.amounts); }}>Usar cantidades base</button>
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

function readSessionBlends(): SessionBlend[] {
  try {
    const stored = window.sessionStorage.getItem(SESSION_BLEND_STORAGE_KEY);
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
      const components = ingredients.filter(component => ids.includes(component.id));
      if (components.length < 2 || components.length > 12 || components.length !== ids.length) return [];
      const draft = stored.draft;
      if (draft && (!styles.some(style => style.id === draft.baseId) || !validStoredAmounts(ids, draft.amounts, draft.unit) || (draft.unit !== undefined && draft.unit !== "g") || (draft.unit === "g" && !styles.find(style => style.id === draft.baseId)?.heats.includes(draft.heat ?? "")))) return [];
      const signature = draft ? formulaSignature(stored.protocol.objetivo, draft) : `SESSION:${stored.protocol.objetivo}:${[...ids].sort().join("+")}`;
      const rebuilt = buildSessionProtocol(stored.id, signature, components, stored.protocol.objetivo, draft);
      if (typeof stored.protocol.creado_en !== "string" || !Number.isFinite(Date.parse(stored.protocol.creado_en))) return [];
      return [{ id: stored.id, title: stored.title, draft, protocol: { ...rebuilt, creado_en: stored.protocol.creado_en } }];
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

export type BlendCreatorProps = {
  cookContextLabel?: string;
  cookContextActions?: ReactNode;
  onOpenCookRecipe: (id: number) => void;
};

export default function IngredientLab({ cookContextLabel, cookContextActions, onOpenCookRecipe }: BlendCreatorProps) {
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
  const draftReadsAvailable = useRef(true);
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
      setSessionBlends(readSessionBlends());
      let raw: string | null = null;
      try {
        raw = window.sessionStorage.getItem(EDITOR_DRAFT_STORAGE_KEY);
      } catch {
        draftReadsAvailable.current = false;
      }
      try {
        if (raw) {
          const recovered = recoverLabEditorDraft(JSON.parse(raw), ingredientIds);
          if (recovered) {
            setSelection(recovered.selection);
            setBlendTitle(recovered.title);
            setHeat(recovered.heat);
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
      window.sessionStorage.setItem(EDITOR_DRAFT_STORAGE_KEY, JSON.stringify({ selection, heat, title: blendTitle }));
      setDraftStorageAvailable(draftReadsAvailable.current);
    } catch {
      setDraftStorageAvailable(false);
    }
  }, [hydrated, selection, heat, blendTitle]);

  const searchMatches = useMemo(() => {
    const terms = normalizeLabSearch(search).split(/\s+/).filter(Boolean);
    return ingredients.filter((ingredient) => {
      const indexed = labSearchIndex(ingredient, familyLabel(ingredient.familia));
      return terms.every(term => indexed.includes(term));
    });
  }, [search]);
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
  const batchStatus = badDecimal ? "Anota una cantidad mayor que cero con hasta dos decimales por ingrediente. Puedes usar coma o punto."
    : excessGrams > 0
    ? `Lote: ${formatGrams(batchGrams)} / ${LAB_BATCH_MAX_GRAMS} g. Reduce ${formatGrams(Math.round(excessGrams * 100) / 100)} g para guardar.`
    : quantitiesValid ? `Lote: ${formatGrams(batchGrams)} / ${LAB_BATCH_MAX_GRAMS} g. No es la dosis para una porción.`
    : selectedIds.length === 0 ? "Agrega ingredientes para empezar."
    : selectedIds.length === 1 ? "Agrega al menos otro ingrediente."
    : Object.values(currentAmounts).some(grams => !Number.isFinite(grams) || grams <= 0)
    ? "Anota una cantidad mayor que cero para cada ingrediente."
    : "Revisa las cantidades para tu tipo de cocción.";
  const title = blendTitle.trim();
  const aliasValid = title.length >= 3 && title.length <= 80;
  const draft = quantitiesValid ? { baseId, amounts: currentAmounts, unit: "g", heat, referencePolicy: "manual-v1" } as const : null;
  const signature = draft && formulaSignature(objective, draft);
  const existingBlend = signature ? sessionBlends.find(blend => blend.protocol.firma === signature) : undefined;

  function toggleIngredient(id: string, fromBench = false) {
    const index = selectedIds.indexOf(id);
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
    pendingQuantity.current = removed.id;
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

  function focusQuantity(id: string) {
    focusEditor(document.getElementById(`lab-grams-${id}`));
  }

  useLayoutEffect(() => {
    const id = pendingQuantity.current;
    if (id === null || !selection.ids.includes(id)) return;
    pendingQuantity.current = null;
    const input = document.getElementById(`lab-grams-${id}`);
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

  function quantityEditor(ingredient: Ingredient) {
    const id = ingredient.id;
    const text = selection.typed?.[id] ?? (Number.isFinite(amounts[id]) ? String(amounts[id]) : "");
    return <label className="lab-quantity">
      <span>Gramos</span>
      <GramInput id={`lab-grams-${id}`} name={`Gramos de ${ingredient.nombre}`} value={text}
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
      window.sessionStorage.setItem(SESSION_BLEND_STORAGE_KEY, JSON.stringify(nextBlends));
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
        setError(`Esta sesión alcanzó el límite de ${SESSION_BLEND_LIMIT} blends.`);
        return;
      }
      // Don't reuse the most recently deleted ID while the user can restore it.
      const id = sessionBlendId(deletedBlend ? [...sessionBlends, deletedBlend.blend] : sessionBlends);
      const createdProtocol = buildSessionProtocol(id, signature, selectedIngredients, objective, draft);
      const createdBlend = { id, title, protocol: createdProtocol, draft };
      const nextBlends = [...sessionBlends, createdBlend];
      window.sessionStorage.setItem(SESSION_BLEND_STORAGE_KEY, JSON.stringify(nextBlends));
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
      window.sessionStorage.setItem(SESSION_BLEND_STORAGE_KEY, JSON.stringify(nextBlends));
    } catch {
      setLibraryError("No se pudo eliminar el blend. Revisa los permisos de almacenamiento del navegador.");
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
      window.sessionStorage.setItem(SESSION_BLEND_STORAGE_KEY, JSON.stringify(nextBlends));
    } catch {
      setLibraryError("No se pudo restaurar la ficha. Revisa los permisos de almacenamiento del navegador.");
      return;
    }
    setLibraryError("");
    setSessionBlends(nextBlends);
    setDeletedBlend(null);
    window.requestAnimationFrame(() => focusEditor(sessionLibraryTitle.current));
  }

  function createVariant(blend: SessionBlend) {
    if (blend.draft?.unit !== "g" || !blend.draft.heat) return;
    setBaseId("manual");
    setHeat(blend.draft.heat);
    setSelection({ ids: Object.keys(blend.draft.amounts), amounts: { ...blend.draft.amounts } });
    setBlendTitle(`${blend.title.slice(0, 69)} · variante`);
    setProtocol(null);
    setProtocolCreated(null);
    setRemovedIngredient(null);
    setSaveNotice("");
    setError(blend.draft.baseId !== "manual" ? "Importaste cantidades de un preset retirado. Revísalas antes de guardar; no se consideran recomendadas." : "");
    focusEditor(benchTitle.current);
  }

  return (
    <div className="ingredient-lab">
      <IngredientInkDefinitions />
      <div className="lab-intro">
        <div>
          <p className="section-index">04 — LABORATORIO DE SABOR</p>
          <h2 id="lab-title">Blend Creator</h2>
        </div>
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

      {cookContextLabel && <div className="lab-cook-context">
        <p>Preparación: <strong>{cookContextLabel}</strong></p>
        {cookContextActions}
      </div>}
      <div className="lab-formula-start">
        <p className="section-index">01 · Define tu cocción</p>
        <div className="lab-toolbar">
          <label><span id="lab-heat-label">Primero, el fuego</span>
            <select aria-labelledby="lab-heat-label" value={heat} onChange={event => { setHeat(event.target.value as "directo" | "indirecto"); setProtocol(null); setProtocolCreated(null); setSaveNotice(""); }}>
              <option value="directo">Fuego directo · cocción corta</option><option value="indirecto">Fuego indirecto · cocción prolongada</option>
            </select>
          </label>
        </div>
        <p>Elige al menos dos ingredientes y anota sus gramos. En «Tu mezcla» también puedes completar los campos vacíos a igual peso. Máximo: {LAB_BATCH_MAX_GRAMS} g por lote.</p>
        {hydrated && !selectedIds.length && <details className="lab-example">
          <summary>¿Primera vez? Ver ejemplo de 20 g</summary>
          <p>Prueba con sal de mar, pimienta negra, ajo, cebolla y comino. Adaptación de la lámina 017 con ajo y cebolla granulados. Es un ejercicio editable, no un producto Lumbre.</p>
          {removedIngredient && <p>Al cargar el ejemplo ya no podrás deshacer la última retirada.</p>}
          <button type="button" className="action-red action-paper" onClick={() => {
            setRemovedIngredient(null);
            setSelection({ ids: Object.keys(practiceGrams), amounts: { ...practiceGrams } });
            setBaseId("manual");
            setProtocol(null);
            setProtocolCreated(null);
            setError("");
            setSaveNotice("");
            window.requestAnimationFrame(() => focusEditor(benchTitle.current, "start"));
          }}>Probar ejemplo de 20 g</button>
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
            <button type="button" className="lab-review-button action-red action-paper" onClick={() => focusEditor(benchTitle.current)}>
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
                            disabled={!isSelected && selectedIds.length === 12}
                            onClick={() => toggleIngredient(ingredient.id)}
                          >
                            {isSelected ? "Retirar" : "Agregar"}
                          </button>
                        </div>
                        {isSelected && inlineQuantityIds.has(ingredient.id) && quantityEditor(ingredient)}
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
          <p className="section-index">03 · Revisa y guarda</p>
          <h3 id="bench-title" ref={benchTitle} tabIndex={-1}>Tu mezcla</h3>
          <button type="button" className="lab-review-button action-red action-neutral" onClick={() => focusEditor(searchInput.current)}>Volver a ingredientes</button>
          <p aria-live="polite">{selectedIds.length} {selectedIds.length === 1 ? "ingrediente" : "ingredientes"} · Fuego {heat}</p>
          {removedIngredient && !showInlineIngredientUndo && <div className="lab-undo-row">
            <p role="status">Retiraste {ingredients.find(item => item.id === removedIngredient.id)?.nombre}.</p>
            <button type="button" className="lab-secondary-action" ref={removedIngredientUndo} disabled={selectedIds.length >= 12} onClick={undoIngredientRemoval}>Deshacer retirada</button>
          </div>}

          <ol className="selected-ingredients" aria-label="Componentes seleccionados">
            {selectedIngredients.map((ingredient, index) => (
              <li key={ingredient.id}>
                <span>{index + 1}</span>
                <div><strong>{ingredient.nombre}</strong><small>{familyLabel(ingredient.familia)}</small>
                  {inlineQuantityIds.has(ingredient.id)
                    ? <button type="button" className="lab-edit-quantity action-red action-neutral" aria-label={`Editar gramos de ${ingredient.nombre}`} onClick={() => focusQuantity(ingredient.id)}>
                        {Number.isFinite(amounts[ingredient.id]) ? `${formatGrams(amounts[ingredient.id])} g · Editar` : selection.typed?.[ingredient.id] ? "Corregir gramos" : "Anotar gramos"}
                      </button>
                    : quantityEditor(ingredient)}
                </div>
                <button type="button" className="lab-secondary-action" onClick={() => toggleIngredient(ingredient.id, true)} aria-label={`Retirar ${ingredient.nombre}`}>×</button>
              </li>
            ))}
          </ol>

          <LabStarter selection={selection} items={selectedIngredients} onApply={next => {
            setSelection(current => ({ ...current, amounts: next }));
            setProtocol(null);
            setProtocolCreated(null);
            setSaveNotice("");
            focusEditor(benchTitle.current);
          }} />
          <p aria-live="polite">{batchStatus}</p>
          {heat === "directo" && selectedIngredients.some(item => item.familia === "Endulzante") && <p>La mezcla contiene endulzante: vigila el dorado durante la cocción directa.</p>}
          {selectedIngredients.length >= 2 && <LabRadar items={selectedIngredients} amounts={quantitiesValid ? currentAmounts : {}} />}
          {quantitiesValid && !selectedIngredients.some(item => item.familia === "Sal") && <p>Mezcla sin sal añadida: registra por separado si salas el alimento.</p>}
          <label className="experiment-objective">
            <span>Nombre de tu blend</span>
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
            <p role="status">Esta mezcla ya está guardada como «{existingBlend.title}». Puedes abrirla o cambiar su nombre. Para guardar una variante aparte, cambia los ingredientes, los gramos o el fuego.</p>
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
              : "Guardar en esta sesión"}
          </button>}
          {error && <p className="lab-error" role="alert">{error}</p>}
          {saveNotice && <p role="status">{saveNotice}</p>}
          <small className="read-only-note">
            {selection.ids.length > 0 && (!existingBlend || title !== existingBlend.title) && <strong>Borrador sin guardar. </strong>}
            {draftStorageAvailable ? "El borrador y las fichas se conservan al recargar esta pestaña, durante la sesión. Editar el borrador no cambia una ficha guardada." : "El navegador no permite conservar el borrador en esta pestaña. Si recargas, podrías perder estos cambios."}
          </small>
          {selectedIds.length === 12 && <small className="bench-limit">La mesa admite un máximo de 12 componentes.</small>}

          <details className="lab-bench-notes">
            <summary>Cómo se guardan las cantidades</summary>
            <p>Agregar un ingrediente deja sus gramos vacíos; retirar uno actualiza el total sin redistribuir los demás. No hace falta completar {LAB_BATCH_MAX_GRAMS} g ni incluir una familia en particular. La mezcla queda pendiente de prueba.</p>
          </details>

          {protocol && (
            <div className="protocol-result" role="region" aria-live="polite" aria-labelledby="protocol-title">
              <span>{protocol.id} · {statusLabel(protocol.estado)}</span>
              <h4 id="protocol-title">
                {protocolCreated ? "Blend guardado en esta sesión" : "Blend ya guardado en esta sesión"}
              </h4>
            </div>
          )}
        </aside>
      </div>

      {(
        <section className="session-blend-library" aria-labelledby="session-blends-title">
          <div className="registry-heading">
            <div>
              <h3 id="session-blends-title" ref={sessionLibraryTitle} tabIndex={-1}>Blends de esta sesión</h3>
            </div>
            <span aria-live="polite">{sessionBlends.length} / {SESSION_BLEND_LIMIT} blends</span>
          </div>
          {deletedBlend && <div className="lab-undo-row">
            <p role="status">Eliminaste «{deletedBlend.blend.title}» de las fichas de esta sesión.</p>
            <button type="button" className="lab-secondary-action" ref={deletedBlendUndo} disabled={sessionBlends.length >= SESSION_BLEND_LIMIT} onClick={undoBlendDeletion}>Deshacer eliminación</button>
          </div>}
          {libraryError && <p className="lab-error" role="alert">{libraryError}</p>}
          {sessionBlends.length === 0 ? (
            <div className="registry-empty">
              <strong>Aún no hay blends guardados.</strong>
              <p>Las fórmulas que guardes aquí son privadas de esta sesión y no se publican.</p>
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
                    <button type="button" className="lab-secondary-action" onClick={() => removeSessionBlend(blend)} aria-label={`Eliminar blend ${blend.title}`}>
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
            <button className={selectedIds.includes(inspectedIngredient.id) ? "lab-secondary-action" : "action-red action-ink"} type="button" onClick={() => { toggleIngredient(inspectedIngredient.id); setInspectedIngredient(null); }} disabled={!selectedIds.includes(inspectedIngredient.id) && selectedIds.length === 12}>
              {selectedIds.includes(inspectedIngredient.id) ? "Retirar de la fórmula" : "Agregar a la fórmula"}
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
            <button
              className="modal-close"
              type="button"
              onClick={() => setInspectedHypothesis(null)}
              aria-label="Cerrar ficha técnica"
            >
              ×
            </button>
            <div className="hypothesis-sheet-toolbar" aria-label="Acciones de la ficha técnica">
              <span>Vista previa · formato A4</span>
              <button type="button" className="action-red action-neutral" onClick={() => window.print()}>
                <PrintIcon /> Imprimir ficha
              </button>
            </div>
            <header className="hypothesis-print-header">
              <div>
                <SheetMark preview />
                <span>Laboratorio de fuego<br />Ficha técnica de experimentación</span>
              </div>
              <dl>
                <div><dt>Documento</dt><dd>{inspectedHypothesis.id}</dd></div>
                {sheetBlend && <div><dt>Alias</dt><dd>{sheetBlend.title}</dd></div>}
                <div><dt>Estado</dt><dd>{statusLabel(inspectedHypothesis.estado)}</dd></div>
              </dl>
            </header>
            <p className="section-index">FICHA TÉCNICA · {statusLabel(inspectedHypothesis.estado)}</p>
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
              <small>Máximo {LAB_BATCH_MAX_GRAMS} g por lote. Estas cantidades son para preparar el sazonador, no la dosis que debes aplicar a una porción de alimento.</small>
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
            {sessionBlends.find(blend => blend.id === inspectedHypothesis.id)?.draft?.unit === "g" && <LabRadar items={ingredients.filter(item => inspectedHypothesis.componentes.some(component => component.id === item.id))} amounts={sessionBlends.find(blend => blend.id === inspectedHypothesis.id)!.draft!.amounts} />}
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
            {inspectedHypothesis.perfil_esperado && inspectedHypothesis.perfil_esperado.length > 0 && (
              <section className="expected-profile">
                <h3>Perfil sensorial esperado</h3>
                <div>
                  {inspectedHypothesis.perfil_esperado.map((profile) => (
                    <article key={profile.attribute}>
                      <span>{visibleText(profile.attribute)}</span>
                      <strong>{profile.intensity} / 5</strong>
                      <small>{profile.ingredients.join(", ") || "Aporte distribuido"}</small>
                    </article>
                  ))}
                </div>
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
          </section>
        </ModalBackdrop>
      )}
    </div>
  );
}
