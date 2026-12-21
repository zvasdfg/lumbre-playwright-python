import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "./image";
import { PRODUCT_SHEET_PARAM, productStoreUrl } from "./store-links";
import "./store-links.css";
import AsyncBoundary from "./async-boundary";
import { importWithRecovery } from "./import-with-recovery";
import recipeTimes from "virtual:lumbre-recipe-index";
import { DEFAULT_QUICK_COOK_ID, QUICK_COOK_GROUPS, QUICK_COOKS, getQuickCook, type QuickCook } from "../data/quick-cooks";
import { getRecipeIllustration } from "../data/recipe-illustrations";
import { recipeVariantForSearch, searchRecipes, type RecipeVariant } from "./recipe-search";
import { recipeTechnique } from "./almanac-search";
import type { SheetPosition } from "./printable-sheet";
import type { AppliedMix } from "./recipe-sheet";
import type { IngredientLabProps } from "./ingredient-lab";
const RecipeSheet = lazy(() => importWithRecovery("recipe-sheet", () => import("./recipe-sheet")));
import { productionProducts } from "../data/production-products";
import { productCardSrcSet } from "../data/card-images";
import FirePlanner from "./fire-planner";
import QuickFirePlanner, { type CookSelection } from "./quick-fire-planner";
import { PORK_RIB_OVEN_WINDOW_LABEL } from "./quick-fire-estimate";
import type { Configuration } from "./fire-plan-model";
import IngredientLab from "./deferred-lab";
import FireAlmanac, { type ReadingRequest } from "./deferred-almanac";
import { batchServings, buildShoppingList, calculateAvailableMeat, calculateFreeMeat, isSideIncluded, parseRawGrams, validRawGrams, type MeatMode, type WeightDraft } from "./meat-portion";
import MeatCalculator, { type PortionDraft } from "./meat-calculator";
import { isPortalHash, PORTAL_SECTIONS, usePortalNavigation } from "./portal-navigation";
import "./connected-cooking.css";
const ProductSheet = lazy(() => importWithRecovery("product-sheet", () => import("./product-sheet")));
type RecipeFilter = "todas" | QuickCook["group"];
type Sheet = { kind: "product"; product: typeof productionProducts[number] }
  | { kind: "recipe"; recipe: QuickCook; variant?: RecipeVariant; lab?: { mix?: AppliedMix; fromCalculator?: boolean } };
type SheetFrame = Sheet & { restore?: SheetPosition };
const sheetKey = (sheet: Sheet) => sheet.kind === "product" ? `product:${sheet.product.details.productCode}` : `recipe:${sheet.recipe.recipeId}`;
const storefrontUses: Record<string, string> = { "LMB-F-001": "Carnes y vegetales", "LMB-F-002": "Cortes y hamburguesas", "LMB-F-003": "Costillas y espaldilla", "LMB-F-004": "Pollo y pavo" };
// Match the thumbnail, two-column and four-column layouts in ux-audit.css.
const productCardSizes = "(max-width: 669px) 112px, (max-width: 1100px) clamp(100px, 14vw, 156px), (max-width: 1440px) calc(22.5vw - 17px), 368px";
function productFromLocation() {
  const code = new URLSearchParams(window.location.search).get(PRODUCT_SHEET_PARAM)?.toUpperCase();
  return productionProducts.find(item => item.details.productCode === code);
}
const recipesPerPage = 6;
const currency = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
function paginationItems(currentPage: number, pageCount: number): Array<number | string> {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);
  const visiblePages = new Set([1, pageCount, currentPage - 1, currentPage, currentPage + 1]);
  const pages = [...visiblePages]
    .filter((page) => page >= 1 && page <= pageCount)
    .sort((left, right) => left - right);
  const items: Array<number | string> = [];
  pages.forEach((page, index) => {
    if (index > 0 && page - pages[index - 1] > 1) items.push(`ellipsis-${page}`);
    items.push(page);
  });
  return items;
}


export default function StaticPortal() {
  const [readingRequest, setReadingRequest] = useState<ReadingRequest>();
  function readingLink(document: string, label: string, section = "metodo") {
    return <a className="action-red action-neutral" href={`?lamina=${document}#${section}`} aria-haspopup="dialog" onClick={event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      setReadingRequest({ document, trigger: event.currentTarget });
    }}>{label}</a>;
  }
  const [sheets, setSheets] = useState<SheetFrame[]>(() => {
    const product = productFromLocation();
    return product ? [{ kind: "product", product }] : [];
  });
  const sheetTrigger = useRef<HTMLElement | null>(null);
  const locationChanged = useRef(false);
  const [unknownAnchor, setUnknownAnchor] = useState(() => !isPortalHash(window.location.hash));
  const [recipeFilter, setRecipeFilter] = useState<RecipeFilter>("todas");
  const [search, setSearch] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const [recipePage, setRecipePage] = useState(1);
  const browsingRecipePage = useRef(1);
  const [selection, setSelection] = useState<CookSelection>({ id: DEFAULT_QUICK_COOK_ID });
  const [linkedMix, setLinkedMix] = useState<AppliedMix>();
  const [presetRequest, setPresetRequest] = useState<IngredientLabProps["presetRequest"]>();
  const presetSequence = useRef(0);
  const clearPresetRequest = useCallback(() => setPresetRequest(undefined), []);
  const [linkedFireConfiguration, setLinkedFireConfiguration] = useState<Configuration>();
  // Until someone sets a group size, the selected recipe's reference batch is the plan.
  const [guestOverride, setGuests] = useState<string | null>(null);
  const [meatMode, setMeatMode] = useState<MeatMode>("buy");
  const [weights, setWeights] = useState<Record<string, WeightDraft>>({});
  const [withSides, setWithSides] = useState(true);
  const [extras, setExtras] = useState<Record<string, boolean>>({});
  const [portions, setPortions] = useState<Record<string, PortionDraft>>({});
  const { headerRef, menuRef, currentSection, goToSection, followSectionLink } = usePortalNavigation();
  // Native lazy loading also fetches nearby images above a deep link. Reuse the
  // scroll-aware navigation state and keep the photos mounted after the first visit.
  const [storeVisited, setStoreVisited] = useState(currentSection === "tienda");
  useEffect(() => {
    if (currentSection === "tienda") setStoreVisited(true);
  }, [currentSection]);
  const recipesRef = useRef<HTMLElement>(null);
  const [loadRecipeArt, setLoadRecipeArt] = useState(currentSection === "recetas");
  useEffect(() => {
    if (loadRecipeArt) return;
    if (typeof IntersectionObserver === "undefined" || !recipesRef.current) {
      setLoadRecipeArt(true);
      return;
    }
    // Keep the space for the ink art, but don't fetch it on a phone in Tienda.
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setLoadRecipeArt(true);
    }, { rootMargin: "0px 0px 200px" });
    observer.observe(recipesRef.current);
    return () => observer.disconnect();
  }, [loadRecipeArt]);
  const sheet = sheets.at(-1);
  const sheetParent = sheets.at(-2);
  const activeCase = getQuickCook(selection.id) ?? QUICK_COOKS[0];
  const guestDraft = guestOverride ?? String(batchServings(activeCase, selection.variant));
  const weight = weights[activeCase.id] ?? { value: "", unit: "kg" };
  const portion = portions[activeCase.id] ?? { value: "" };
  // Only an intentionally empty field requests the suggested portion.
  const manualGrams = portion.badInput ? NaN : portion.value === "" ? undefined : Number(portion.value);
  const available = meatMode === "available";
  const purchase = available
    ? calculateAvailableMeat(activeCase.id, parseRawGrams(weight) ?? NaN, withSides, manualGrams, { variant: selection.variant, trimmed: weight.trimmed })
    : calculateFreeMeat(activeCase.id, Number(guestDraft), withSides, manualGrams, selection.variant);
  // A whole brisket's purchase weight is not the net weight for seasoning.
  const doseWeight = purchase && (!activeCase.trimmedYield || (purchase.mode === "available" && purchase.trimmed))
    ? purchase.rawGrams : null;
  const planMix = linkedMix && { ...linkedMix, ...linkedMix.forWeight?.(doseWeight) };
  const shoppingOptions = { variant: selection.variant, withSides, extras, mix: planMix };
  const list = buildShoppingList(activeCase, purchase, shoppingOptions);
  const customPlan = available || guestOverride !== null || !withSides || manualGrams !== undefined
    || activeCase.sides.some(side => side.optional && isSideIncluded(activeCase, side, shoppingOptions));
  // Preview an explicitly weighed batch without replacing the visitor's
  // shopping plan. Keep a matching group, its sides and whole-piece counts.
  function recipePlan(frame: Extract<Sheet, { kind: "recipe" }>) {
    const sameCut = activeCase.id === frame.recipe.id;
    // A weighed sample can be smaller than one serving. Its recipe still
    // follows that weight even when there's no group shopping list.
    const current = sameCut && customPlan && purchase ? { plan: purchase, list } : undefined;
    if (frame.lab?.fromCalculator) return current;
    const raw = frame.lab?.mix?.rawGrams;
    // A sub-gram trial belongs to the lab only. Preview the base recipe,
    // never an unrelated plan that happened to be open for the same cut.
    if (raw !== undefined && !validRawGrams(raw)) return undefined;
    const trimmed = !!frame.recipe.trimmedYield;
    if (!raw || (raw === (current?.plan.rawGrams ?? frame.recipe.recipeBatch.rawGrams)
      && (!trimmed || (current?.plan.mode === "available" && current.plan.trimmed)))) return current;
    const sides = sameCut ? withSides : true;
    const plan = calculateAvailableMeat(frame.recipe.id, raw, sides, sameCut ? manualGrams : undefined,
      { variant: frame.variant, trimmed });
    const scaledList = buildShoppingList(frame.recipe, plan, { withSides: sides, variant: frame.variant, extras });
    return plan ? { plan, list: scaledList } : current;
  }
  const { matches: filteredRecipes, suggestions, outsideGroup } = useMemo(
    () => searchRecipes(search, recipeFilter), [recipeFilter, search],
  );
  const technique = filteredRecipes.length || suggestions.length ? undefined : recipeTechnique(search);
  const recipePageCount = Math.max(1, Math.ceil(filteredRecipes.length / recipesPerPage));
  const visibleRecipes = filteredRecipes.slice(
    (recipePage - 1) * recipesPerPage,
    recipePage * recipesPerPage,
  );

  useEffect(() => {
    function syncFromLocation() {
      setUnknownAnchor(!isPortalHash(window.location.hash));
      const product = productFromLocation();
      if (!product && sheet) locationChanged.current = true;
      setSheets(previous => {
        const current = previous.at(-1);
        if (product) return current?.kind === "product" && current.product === product ? previous : [{ kind: "product", product }];
        return previous.length ? [] : previous;
      });
    }
    window.addEventListener("popstate", syncFromLocation);
    window.addEventListener("hashchange", syncFromLocation);
    return () => {
      window.removeEventListener("popstate", syncFromLocation);
      window.removeEventListener("hashchange", syncFromLocation);
    };
  }, [sheet]);

  useEffect(() => {
    if (sheet || !locationChanged.current) return;
    locationChanged.current = false;
    // Use the section, not the old modal trigger, once native modality has lifted.
    const id = window.location.hash.slice(1);
    const target = document.getElementById(id === "presentacion" ? "metodo" : id || "tienda");
    target?.focus({ preventScroll: true });
  }, [sheet]);

  function commitSheets(next: SheetFrame[]) {
    const current = next.at(-1);
    // Use the actual destination, including an earlier recipe restored from a product.
    // Looking up a recipe from a blend must not replace an unrelated meat/fuel plan.
    if (current?.kind === "recipe" && !current.lab) chooseCook(current.recipe.id, current.variant);
    const url = new URL(window.location.href);
    if (current?.kind === "product") url.searchParams.set(PRODUCT_SHEET_PARAM, current.product.details.productCode);
    else url.searchParams.delete(PRODUCT_SHEET_PARAM);
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
    setSheets(next);
  }

  function changeRecipePage(page: number) {
    const next = Math.min(Math.max(page, 1), recipePageCount);
    if (!search.trim()) browsingRecipePage.current = next;
    setRecipePage(next);
    goToSection("recetas");
  }

  function chooseCook(id: string, variant?: RecipeVariant) {
    if ((id === selection.id && variant === selection.variant) || !getQuickCook(id)) return;
    if (id !== selection.id) setLinkedMix(undefined);
    setSelection({ id, variant });
  }

  function showSheet(next: Sheet, from?: SheetPosition, trigger?: HTMLElement) {
    if (!from || !sheet) {
      sheetTrigger.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      commitSheets([next]);
      return;
    }
    // A cross-link can lead back to an open sheet; don't create a cycle.
    const previous = sheets.findIndex(frame => sheetKey(frame) === sheetKey(next));
    commitSheets(previous >= 0 ? sheets.slice(0, previous + 1) : [...sheets.slice(0, -1), { ...sheet, restore: from }, next]);
  }

  function backToSheet() {
    commitSheets(sheets.slice(0, -1));
  }

  function openSelectedRecipe(recipeId: number) {
    if (planMix && recipeId === activeCase.recipeId) {
      showSheet({ kind: "recipe", recipe: activeCase, variant: selection.variant,
        lab: { mix: planMix, fromCalculator: true } });
      return;
    }
    openRecipe(recipeId, undefined, undefined, selection.variant);
  }

  function personalizeSeasoning() {
    if (sheet?.kind !== "recipe") return;
    setPresetRequest({ recipeId: sheet.recipe.recipeId, requestId: ++presetSequence.current,
      heat: sheet.variant === "horno" ? "indirecto" : undefined });
    commitSheets([]);
    goToSection("laboratorio");
  }

  function openPresetRecipe(recipeId: number, mix?: AppliedMix, trigger?: HTMLElement) {
    const recipe = QUICK_COOKS.find(item => item.recipeId === recipeId);
    if (!recipe) return;
    // Previewing a mix never changes the plan or puts the formula in the URL.
    showSheet({ kind: "recipe", recipe, lab: { mix },
      variant: recipe.id === selection.id ? selection.variant : undefined }, undefined, trigger);
  }

  function openRecipe(recipeId: number, productScrollTop?: number, trigger?: HTMLElement, variant?: RecipeVariant) {
    const recipe = QUICK_COOKS.find(item => item.recipeId === recipeId);
    if (!recipe) return;
    showSheet({ kind: "recipe", recipe, variant }, productScrollTop === undefined ? undefined : {
      scrollTop: productScrollTop, focusSelector: `[data-product-recipe="${recipeId}"]`,
    }, trigger);
  }

  function openProduct(code: string, recipeScrollTop?: number, trigger?: HTMLElement) {
    const product = productionProducts.find(item => item.details.productCode === code);
    if (!product) return;
    showSheet({ kind: "product", product }, recipeScrollTop === undefined ? undefined : {
      scrollTop: recipeScrollTop, focusSelector: ".recipe-blend-link",
    }, trigger);
  }

  function openCookTool(target: "carne" | "planificador") {
    if (sheet?.kind === "recipe" && !sheet.lab?.fromCalculator) {
      const { recipe, lab } = sheet;
      chooseCook(recipe.id, sheet.variant);
      setLinkedMix(lab?.mix);
      if (lab?.mix) {
        const raw = lab.mix.rawGrams;
        const keepPlan = recipe.id === activeCase.id && customPlan && purchase && list
          && (!raw || raw === doseWeight);
        if (!keepPlan) {
          const useTrial = raw !== undefined && validRawGrams(raw);
          const value = String(useTrial ? raw : recipe.recipeBatch.rawGrams);
          setWeights(all => ({ ...all, [recipe.id]: { value, unit: "g", trimmed: useTrial && !!recipe.trimmedYield } }));
          setMeatMode("available");
          if (recipe.id !== activeCase.id) setWithSides(true);
        }
      }
    }
    commitSheets([]);
    goToSection(target);
  }

  function clearRecipeSearch(resetCategory = false) {
    setSearch("");
    if (resetCategory) {
      browsingRecipePage.current = 1;
      setRecipeFilter("todas");
    }
    setRecipePage(browsingRecipePage.current);
    searchInput.current?.focus();
  }

  const sectionLinks = PORTAL_SECTIONS.map(([id, title]) => (
    <a key={id} href={`#${id}`} aria-current={currentSection === id ? "location" : undefined}>{title}</a>
  ));

  return (
    <main id="inicio" data-app-ready="true" onClick={followSectionLink}>
      <a className="portal-skip-link" href="#tienda">Saltar al contenido</a>
      <header className="site-header" ref={headerRef}>
        <a className="brand" href="#inicio" aria-label="Lumbre, inicio">
          <Image src="/brand/lumbre-mark-header.png" alt="" width={189} height={192} priority unoptimized />
        </a>
        <nav aria-label="Navegación principal">
          {sectionLinks}
        </nav>
        <div className="header-almanac"><FireAlmanac request={readingRequest} /></div>
        <details className="mobile-nav" ref={menuRef} onKeyDown={event => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }}>
          <summary><span aria-hidden="true" className="menu-icon" />Menú</summary>
          <nav aria-label="Secciones del portal">{sectionLinks}</nav>
        </details>
      </header>

      <section className="shop-section shop-section-first" id="tienda" aria-labelledby="store-title">
        <div className="shop-heading">
          <p className="section-index">PROVISIONES LUMBRE</p>
          <h1 id="store-title">Sazonadores para cocinar al fuego.</h1>
          <p className="store-intro">Cuatro mezclas. Encuentra la tuya.</p>
          {unknownAnchor && <p className="store-availability" role="status">No encontramos la sección de ese enlace. Puedes elegir otra desde el menú del portal.</p>}
          <nav className="store-tool-links" aria-label="Herramientas de Lumbre">
            <span className="store-tool-heading">Herramientas</span>
            {PORTAL_SECTIONS.slice(1, 5).map(([id, title]) => (
              <a key={id} href={`#${id}`}><span>{title}</span><span className="store-tool-arrow" aria-hidden="true">→</span></a>
            ))}
          </nav>
        </div>
        <div className="product-grid">
          {productionProducts.map((product, index) => (
            <article
              className="product-card"
              key={product.id}
              data-testid="product-card"
              data-category={product.category}
            >
              <button className="product-card-open product-visual" type="button"
                aria-label={`Ver ficha de ${product.name}`} onClick={event => openProduct(product.details.productCode, undefined, event.currentTarget)}>
                <span className={`product-art product-image-open product-${product.category}`}>
                  {storeVisited && <Image
                    src={product.details.image}
                    srcSet={productCardSrcSet(product.details.image)}
                    alt={product.details.imageAlt}
                    fill
                    priority={index === 0}
                    sizes={productCardSizes}
                  />}
                </span>
                <span className="product-visual-label">Ver ficha <span aria-hidden="true">→</span></span>
              </button>
              <p>{product.details.productCode}</p>
              <h2 className="product-title">{product.name}</h2>
              <p className="product-use">{storefrontUses[product.details.productCode]}</p>
              <div className="product-purchase">
                <div className="product-purchase-meta"><strong>{currency.format(product.price)} · {product.details.netContent}</strong><small>Tiendanube</small></div>
                <a className="button button-primary action-red product-store-link" href={productStoreUrl(product.details.productCode)} aria-label={`Comprar ${product.name} en la tienda`} aria-describedby="store-availability">Comprar en la tienda ↗</a>
              </div>
            </article>
          ))}
        </div>
        <p className="store-availability" id="store-availability">Precio y disponibilidad se confirman en Tiendanube.</p>
      </section>

      <section className="recipes-section" id="recetas" aria-labelledby="recipes-title" ref={recipesRef}>
        <div className="section-heading">
          <h2 id="recipes-title">Recetario</h2>
          <span className="section-index" role="status" aria-atomic="true">
            {filteredRecipes.length === 1 ? "1 receta" : filteredRecipes.length
              ? `${filteredRecipes.length} recetas` : <>Sin resultados<span className="sr-only">
                {suggestions.length ? ". Hay sugerencias disponibles." : ". Sin recetas compatibles."}
                {technique && " Hay una técnica relacionada en el Almanaque."}
              </span></>}
          </span>
        </div>
        <div className="recipe-toolbar">
          <div className="recipe-search-controls" role="search" aria-label="Recetario">
            <label className="search-field"><span className="sr-only">Buscar recetas</span>
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                <circle cx="8" cy="8" r="6" /><path d="m12.5 12.5 5.5 5.5" />
              </svg>
              <input ref={searchInput} enterKeyHint="search" value={search} onChange={(event) => {
                setSearch(event.target.value); setRecipePage(event.target.value.trim() ? 1 : browsingRecipePage.current);
              }} placeholder="Buscar receta..." />
            </label>
            <button className="recipe-clear action-red action-neutral" type="button" aria-label="Limpiar búsqueda" disabled={!search}
              onClick={() => clearRecipeSearch()}>Limpiar<span className="recipe-clear-context"> búsqueda</span></button>
          </div>
          <div className="filter-group" role="group" aria-label="Filtrar recetas">
            {(["todas", ...QUICK_COOK_GROUPS] as const).map(value => (
              <button key={value} type="button" aria-pressed={recipeFilter === value} onClick={() => {
                setRecipeFilter(value); setRecipePage(1); browsingRecipePage.current = 1;
              }}>{value === "todas" ? "Todas" : value}</button>
            ))}
          </div>
        </div>
        {filteredRecipes.length ? (
          <>
          <div className="recipe-grid">
            {visibleRecipes.map(cook => {
              const variant = recipeVariantForSearch(search, cook);
              const timingId = variant && `recipe-timing-${cook.recipeId}`;
              return (
                <article className="recipe-card quick-recipe-card" key={cook.recipeId} data-testid="recipe-card">
                  <div className="recipe-meta"><span>{cook.group}</span><span id={timingId}>{variant ? `${PORK_RIB_OVEN_WINDOW_LABEL} en horno` : `${recipeTimes[cook.recipeId]} de cocción`}</span></div>
                  <span className="quick-recipe-number" aria-label={`Ficha ${cook.recipeId}`}>{cook.recipeId}</span>
                  <h3>{cook.label}</h3>
                  <div className="quick-recipe-detail">
                    <p>{variant ? "La variante sin humo del costillar de cerdo, preparada en horno doméstico." : cook.description}</p>
                    {loadRecipeArt
                      ? <Image {...getRecipeIllustration(cook.recipeId, "card")} className="quick-recipe-illustration" decoding="async" />
                      : <span className="quick-recipe-illustration" aria-hidden="true" />}
                  </div>
                  <button className="action-red action-ink" type="button" onClick={event => openRecipe(cook.recipeId, undefined, event.currentTarget, variant)}
                    aria-label={`Ver receta ${cook.label}`} aria-describedby={timingId}>Ver receta <span aria-hidden="true">→</span></button>
                </article>
              );
            })}
          </div>
          <nav className="recipe-pagination" aria-label="Páginas de recetas">
            <button type="button" disabled={recipePage === 1} onClick={() => changeRecipePage(recipePage - 1)}>← Anterior</button>
            <div>
              {paginationItems(recipePage, recipePageCount).map((item) =>
                typeof item === "number" ? (
                  <button
                    type="button"
                    key={item}
                    aria-label={`Ir a página ${item}`}
                    aria-current={recipePage === item ? "page" : undefined}
                    onClick={() => changeRecipePage(item)}
                  >
                    {item}
                  </button>
                ) : (
                  <span className="pagination-ellipsis" aria-hidden="true" key={item}>…</span>
                ),
              )}
            </div>
            <button type="button" disabled={recipePage === recipePageCount} onClick={() => changeRecipePage(recipePage + 1)}>Siguiente →</button>
            <p data-testid="recipe-page-status">
              {filteredRecipes.length === 1 ? "Mostrando 1 receta" :
                `Mostrando ${(recipePage - 1) * recipesPerPage + 1}–${Math.min(recipePage * recipesPerPage, filteredRecipes.length)} de ${filteredRecipes.length} recetas`}
            </p>
          </nav>
          </>
        ) : <div className="recipe-search-empty empty-state" data-testid="recipe-search-empty">
          {suggestions.length ? <>
            <p>No encontramos recetas con esos criterios.</p>
            <h3>{outsideGroup ? "Coincidencias en otras categorías" : "También puedes probar"}</h3>
            <ul>
              {suggestions.map(cook => {
                const variant = recipeVariantForSearch(search, cook);
                const timingId = variant && `recipe-suggestion-timing-${cook.recipeId}`;
                return <li key={cook.recipeId}>
                  <button className="action-red action-ink" type="button" aria-label={`Ver receta ${cook.label}`} aria-describedby={timingId}
                    onClick={event => openRecipe(cook.recipeId, undefined, event.currentTarget, variant)}>
                    <span>{cook.label}{variant && <><span aria-hidden="true"> · </span><span id={timingId}>{PORK_RIB_OVEN_WINDOW_LABEL} en horno</span></>}</span><span aria-hidden="true">→</span>
                  </button>
                </li>;
              })}
            </ul>
          </> : <>
            <p>No tenemos una receta compatible con esa búsqueda.</p>
            {!technique && /\s(?:y|\+)\s/i.test(search) && <p>Si buscas varios platillos, prueba con uno a la vez.</p>}
            {technique && <p>{readingLink(technique.document, `Ver técnica en el Almanaque: ${technique.title} →`, "recetas")}</p>}
            <button className="action-red action-neutral" type="button" onClick={() => clearRecipeSearch(true)}>Explorar todas las recetas</button>
          </>}
        </div>}
      </section>

      <section className="meat-section" id="carne" aria-labelledby="meat-title">
        <div className="meat-heading">
          <p className="section-index">01 — PLANEA LAS PORCIONES</p>
          <h2 id="meat-title">Calculador de carne</h2>
          <p>Calcula cuánto comprar o para cuántas personas alcanza la carne que ya tienes.</p>
        </div>
        <MeatCalculator cut={activeCase} variant={selection.variant} mode={meatMode} result={purchase}
          list={list} extras={extras} onExtrasChange={setExtras}
          onRemoveMix={planMix ? () => setLinkedMix(undefined) : undefined}
          weight={weight} onWeightChange={next => setWeights(all => ({ ...all, [activeCase.id]: next }))} onModeChange={setMeatMode}
          guestDraft={guestDraft} withSides={withSides} portion={portion}
          onCaseChange={chooseCook} onGuestsChange={setGuests} onSidesChange={setWithSides} onPortionChange={value => setPortions(all => ({ ...all, [activeCase.id]: value }))}
          onOpenRecipe={openSelectedRecipe} onOpenFuel={() => openCookTool("planificador")} onOpenProduct={openProduct} />
      </section>

      <section id="planificador" aria-label="Calculador de combustible">
        <QuickFirePlanner selection={selection} plan={purchase} cookTime={recipeTimes[activeCase.recipeId]}
          groupNeedsReview={customPlan && !purchase} available={available} mix={planMix}
          onCaseChange={chooseCook} onOpenMeat={() => openCookTool("carne")}
          onOpenAdvanced={configuration => {
            setLinkedFireConfiguration(configuration);
            goToSection("planificador-avanzado");
          }}
          onOpenRecipe={openSelectedRecipe} />
        <details id="planificador-avanzado" className="advanced-fire-editor">
          <summary>Planificador avanzado</summary>
          <FirePlanner sectionId="fire-plan-editor" linkedConfiguration={linkedFireConfiguration} />
        </details>
      </section>

      <IngredientLab onOpenCookRecipe={openRecipe} presetRequest={presetRequest}
        plannedWeight={customPlan && purchase ? {
          recipeId: activeCase.recipeId, grams: purchase.rawGrams,
          trimmed: purchase.mode === "available" && purchase.trimmed,
        } : undefined}
        onPresetHandled={clearPresetRequest} onOpenPresetRecipe={openPresetRecipe} />

      <section className="knowledge-section" id="metodo" aria-labelledby="knowledge-title">
        <div className="knowledge-heading">
          <p className="section-index">MÉTODO LUMBRE</p>
          <h2 id="knowledge-title">Antes de cocinar,<br />diseña el fuego.</h2>
          <p>No perseguimos una receta perfecta. Cuatro decisiones convierten una intuición en un proceso que otra persona puede repetir.</p>
        </div>
        <div className="knowledge-grid">
          <article>
            <span>01 / COMBUSTIBLE</span><h3>Elige por duración, no sólo por aroma.</h3>
            <p>Carbón para respuesta rápida; leña estable y bien seca cuando el tiempo y el humo forman parte del resultado.</p>
            <strong>VARIABLE: ENERGÍA</strong>
            <a className="action-red action-ink" href="#planificador">Calcular combustible</a>
          </article>
          <article>
            <span>02 / GEOMETRÍA</span><h3>Crea más de una zona de calor.</h3>
            <p>Una zona intensa construye color. Una zona indirecta permite terminar la cocción sin quemar la superficie.</p>
            <strong>VARIABLE: DISTANCIA</strong>
            {readingLink("004", "Acomodar las brasas")}
          </article>
          <article>
            <span>03 / SEÑALES</span><h3>Observa antes de intervenir.</h3>
            <p>Color de la brasa, humo, sonido y resistencia de la superficie dicen más que un cronómetro aislado.</p>
            <strong>VARIABLE: RESPUESTA</strong>
            {readingLink("089", "Leer el color del humo")}
          </article>
          <article>
            <span>04 / REGISTRO</span><h3>Cambia una cosa por prueba.</h3>
            <p>Anota proporción, temperatura y tiempo. Así una buena casualidad puede convertirse en protocolo.</p>
            <strong>VARIABLE: EVIDENCIA</strong>
            <a className="action-red action-ink" href="#laboratorio">Crear una mezcla</a>
          </article>
        </div>
        <aside className="knowledge-note"><span>PRINCIPIO DE CAMPO</span><p>La brasa no es un fondo escénico: es una fuente de energía que se distribuye, se agota y deja señales.</p></aside>
      </section>

      <footer>
        <div className="footer-brand"><Image src="/brand/lumbre-mark-white.png" alt="Lumbre" width={88} height={89} unoptimized /><h2>Que nunca falte<br />fuego en la mesa.</h2></div>
        <div><p>Explora</p><nav aria-label="Secciones en el pie">{sectionLinks}</nav></div>
        <div><p>Tu privacidad</p><span>Tus mezclas y presets se guardan únicamente en este navegador. Las compras se realizan en nuestra tienda Tiendanube.</span></div>
        <small>© 2026 Lumbre · Diseñado alrededor del fuego en México.</small>
      </footer>

      <AsyncBoundary key={sheet ? sheetKey(sheet) : "closed"}
        onDismiss={sheetParent ? backToSheet : () => commitSheets([])}
        returnFocus={sheetTrigger}><Suspense fallback={<p role="status">Cargando ficha…</p>}>
        {sheet?.kind === "product" && <ProductSheet key={sheetKey(sheet)} product={sheet.product} restore={sheet.restore}
          returnFocus={sheetTrigger.current} onOpenRecipe={openRecipe} onClose={() => commitSheets([])}
          onBack={sheetParent ? backToSheet : undefined} />}
        {sheet?.kind === "recipe" && <RecipeSheet key={sheetKey(sheet)} cook={sheet.recipe} variant={sheet.variant} restore={sheet.restore}
          returnFocus={sheetTrigger.current}
          lab={sheet.lab} onPersonalize={personalizeSeasoning}
          personal={recipePlan(sheet)}
          onOpenMeat={() => openCookTool("carne")} onOpenFuel={() => openCookTool("planificador")}
          onClose={sheetParent ? backToSheet : () => commitSheets([])} onBack={sheetParent ? backToSheet : undefined} onOpenBlend={openProduct} />}
      </Suspense></AsyncBoundary>
    </main>
  );
}
