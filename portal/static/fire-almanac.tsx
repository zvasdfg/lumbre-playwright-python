"use client";

import Image from "./image";
import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import ModalBackdrop from "./modal-backdrop";

import almanacPages from "../data/almanac-pages.json";
import { almanacReadingText } from "./almanac-reading-text";
import { almanacNotes } from "./almanac-notes";
import type { ReadingRequest } from "./deferred-almanac";
import { findPlates } from "./almanac-search";
import "./almanac-reader.css";

const READING_SESSION_KEY = "lumbre:almanac:page";

function documentIndex(document: string | null) {
  return almanacPages.findIndex((page) => page.document === document) + 1;
}

function initialPageIndex() {
  const id = new URLSearchParams(window.location.search).get("lamina");
  if (id === "portada") return 0;
  const linked = documentIndex(id);
  if (linked) return linked;
  try {
    return documentIndex(window.sessionStorage.getItem(READING_SESSION_KEY));
  } catch {
    return 0;
  }
}

// Only an incoming reading link owns the URL. Ordinary reading stays in the
// tab's session, and advancing never adds a history entry for each plate.
function updateReadingLink(documentId: string | null) {
  const url = new URL(window.location.href);
  const current = url.searchParams.get("lamina");
  if (current === documentId || (current !== "portada" && !documentIndex(current))) return;
  if (documentId === null) url.searchParams.delete("lamina");
  else url.searchParams.set("lamina", documentId);
  window.history.replaceState(window.history.state, "", url);
}

export default function FireAlmanac({ initiallyOpen = false, request }: { initiallyOpen?: boolean; request?: ReadingRequest } = {}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [pageIndex, setPageIndex] = useState(() => request ? documentIndex(request.document) : initialPageIndex());
  const [direction, setDirection] = useState<"forward" | "backward">("forward");
  const [zoomed, setZoomed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [readingText, setReadingText] = useState(false);
  const [share, setShare] = useState<{ copied: boolean; url: string } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(request?.trigger ?? null);
  const searchToggleRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const readerAreaRef = useRef<HTMLDivElement>(null);
  const shareInputRef = useRef<HTMLInputElement>(null);
  const shareRequest = useRef(0);

  const currentPage = pageIndex > 0 ? almanacPages[pageIndex - 1] : null;
  const lastPageIndex = almanacPages.length;
  const sections = currentPage ? almanacReadingText[currentPage.document] : undefined;
  const note = currentPage && almanacNotes[currentPage.document];
  const textMode = Boolean(readingText && sections);
  const imageZoom = Boolean(currentPage && zoomed && !textMode);
  const matches = findPlates(search);

  useLayoutEffect(() => {
    if (!request) return;
    returnFocus.current = request.trigger;
    setPageIndex(documentIndex(request.document));
    setZoomed(false);
    setOpen(true);
  }, [request]);

  function openAlmanac() {
    returnFocus.current = triggerRef.current;
    setOpen(true);
  }

  const dismissReader = useCallback(() => {
    setOpen(false);
    setSearchOpen(false);
    setSearch("");
    shareRequest.current++;
    setShare(null);
  }, []);

  function closeAlmanac() {
    updateReadingLink(null);
    dismissReader();
  }

  useLayoutEffect(() => {
    if (!open) return;
    // Release native modality before the portal focuses the destination.
    // The browser owns its new URL; do not edit it as if the user clicked X.
    const onNavigation = () => flushSync(dismissReader);
    window.addEventListener("popstate", onNavigation);
    window.addEventListener("hashchange", onNavigation);
    return () => {
      window.removeEventListener("popstate", onNavigation);
      window.removeEventListener("hashchange", onNavigation);
    };
  }, [open, dismissReader]);

  function goToPage(nextPage: number) {
    const resolvedPage = Math.min(Math.max(nextPage, 0), lastPageIndex);
    if (resolvedPage === pageIndex) return;
    updateReadingLink(almanacPages[resolvedPage - 1]?.document ?? "portada");
    setDirection(resolvedPage < pageIndex ? "backward" : "forward");
    setPageIndex(resolvedPage);
    shareRequest.current++;
    setShare(null);
  }

  function handleReaderKeys(event: KeyboardEvent<HTMLElement>) {
    if (searchOpen && event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      event.stopPropagation();
      setSearchOpen(false);
      searchToggleRef.current?.focus({ preventScroll: true });
      return;
    }
    // In enlarged or text mode, the focusable scroll region owns the arrows.
    // Never steal arrows from native form controls or search results.
    if (textMode || searchOpen || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target instanceof Element && event.target.closest("input, select, textarea, [contenteditable]")) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (imageZoom) {
      // WebKit does not always pan a focused overflow region with the arrow keys.
      const area = readerAreaRef.current;
      if (area && event.target === area) {
        event.preventDefault();
        area.scrollBy({ left: event.key === "ArrowLeft" ? -48 : 48, behavior: "instant" });
      }
      return;
    }
    event.preventDefault();
    goToPage(pageIndex + (event.key === "ArrowLeft" ? -1 : 1));
  }

  function toggleZoom() {
    if (!zoomed) readerAreaRef.current?.focus({ preventScroll: true });
    setZoomed((current) => !current);
  }

  function showSearchResult(index: number) {
    goToPage(index);
    setSearchOpen(false);
    setSearch("");
    readerAreaRef.current?.focus({ preventScroll: true });
  }

  async function copyCurrentPageLink() {
    if (!currentPage) return;
    const url = new URL(window.location.pathname, window.location.origin);
    url.searchParams.set("lamina", currentPage.document);
    url.hash = "metodo";
    const request = ++shareRequest.current;
    let copied = false;
    try {
      await navigator.clipboard.writeText(url.toString());
      copied = true;
    } catch {
      // Without clipboard access the same public link remains manually selectable.
    }
    if (request === shareRequest.current) setShare({ copied, url: url.toString() });
  }

  useLayoutEffect(() => {
    if (!open) return;
    try {
      window.sessionStorage.setItem(READING_SESSION_KEY, currentPage?.document ?? "portada");
    } catch {
      // A blocked session store should never prevent reading.
    }
  }, [open, currentPage]);

  useLayoutEffect(() => {
    const area = readerAreaRef.current;
    if (area) {
      area.scrollTop = 0;
      area.scrollLeft = 0;
    }
  }, [open, pageIndex, imageZoom, textMode]);

  useLayoutEffect(() => {
    if (searchOpen) searchInputRef.current?.focus({ preventScroll: true });
  }, [searchOpen]);

  useLayoutEffect(() => {
    if (share && !share.copied) {
      shareInputRef.current?.focus({ preventScroll: true });
      shareInputRef.current?.select();
    }
  }, [share]);

  return (
    <>
      <button
        ref={triggerRef}
        className="almanac-trigger action-red action-outline"
        type="button"
        onClick={openAlmanac}
        aria-haspopup="dialog"
      >
        <span aria-hidden="true">▤</span>
        <strong>Almanaque</strong>
        <small>{almanacPages.length} notas de campo</small>
      </button>

      {open && (
        <ModalBackdrop
          className="almanac-backdrop"
          labelledBy="almanac-title"
          onClose={closeAlmanac}
          returnFocus={request ? returnFocus : triggerRef}
        >
          <section
            className={`almanac-reader${currentPage ? " has-editorial-note" : ""}`}
            onKeyDown={handleReaderKeys}
          >
            <header className="almanac-toolbar">
              <div>
                {currentPage && <span>ARCHIVO LUMBRE / EDICIÓN 01</span>}
                <strong id="almanac-title">Almanaque de fuego</strong>
              </div>
              <div className="almanac-index-controls">
                <select
                  value={pageIndex}
                  onChange={(event) => goToPage(Number(event.target.value))}
                  aria-label="Ir a una página del almanaque"
                >
                  <option value={0}>Portada</option>
                  {almanacPages.map((page, index) => (
                    <option key={page.image} value={index + 1}>
                      {page.document} · {page.title}
                    </option>
                  ))}
                </select>
                <button ref={searchToggleRef} type="button" className="almanac-secondary" aria-expanded={searchOpen}
                  aria-controls={searchOpen ? "almanac-search" : undefined} onClick={() => setSearchOpen((current) => !current)}>
                  Buscar lámina
                </button>
              </div>
              {currentPage && !textMode && (
                <button
                  className="almanac-zoom"
                  type="button"
                  aria-pressed={zoomed}
                  aria-label={zoomed ? "Ajustar página" : "Ampliar para leer"}
                  onClick={toggleZoom}
                >
                  <span className="almanac-zoom-full">{zoomed ? "Ajustar página" : "Ampliar para leer"}</span>
                  <span className="almanac-zoom-compact">{zoomed ? "Ajustar" : "Ampliar"}</span>
                </button>
              )}
              <button className="almanac-close" type="button" onClick={closeAlmanac} aria-label="Cerrar almanaque" autoFocus>×</button>
              {searchOpen && <div id="almanac-search" className="almanac-search" role="search" aria-label="Índice del Almanaque">
                <label className="sr-only" htmlFor="almanac-search-input">Buscar por número, título o tema</label>
                <input id="almanac-search-input" ref={searchInputRef} type="search" value={search}
                  placeholder="Número, título o tema" onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && matches.length === 1) {
                      event.preventDefault();
                      showSearchResult(matches[0].index);
                    }
                  }} />
                <p role="status">{!search.trim() ? "Prueba con «grasa infiltrada» o «cómo acomodar las brasas»." : matches.length === 1
                  ? "1 lámina encontrada." : matches.length ? `${matches.length} láminas encontradas.` : "Sin resultados. Prueba con otro tema o número."}</p>
                {matches.length > 0 && <ul>{matches.map(({ page, index }) => (
                  <li key={page.document}><button type="button" onClick={() => showSearchResult(index)}>
                    {page.document} · {page.title}
                  </button></li>
                ))}</ul>}
              </div>}
            </header>

            {currentPage && <aside className="almanac-editorial-note" aria-label="Nota editorial">
              {note
                ? <>{note[0]} <a href={note[1]} target="_blank" rel="noreferrer">Consultar fuente.</a></>
                : currentPage?.document === "049"
                ? <>Seguridad: cocina tanto pechuga como muslo de pollo a 74 °C internos, medidos con termómetro. Comprueba la parte más gruesa, sin tocar hueso. <a href="https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures" target="_blank" rel="noreferrer">Referencia: FoodSafety.gov.</a></>
                : currentPage?.document === "050"
                ? <>Seguridad: cocina cortes enteros de cerdo a 63 °C internos y deja reposar 3 minutos; cerdo molido, a 71 °C. Los rangos inferiores ilustrados no sustituyen esta recomendación. <a href="https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/safe-temperature-chart" target="_blank" rel="noreferrer">Referencia: USDA.</a></>
                : currentPage?.document === "052"
                ? <>Seguridad: la referencia para pescado es 63 °C internos. Los rangos inferiores de esta lámina describen puntos culinarios, no una garantía de seguridad. <a href="https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/safe-temperature-chart" target="_blank" rel="noreferrer">Referencia: USDA.</a></>
                : currentPage?.document === "058"
                ? <>Higiene: usa tablas separadas para alimentos crudos y listos para comer. Cambiar de cara no sustituye lavar la tabla y los utensilios entre usos. <a href="https://www.foodsafety.gov/keep-food-safe/4-steps-to-food-safety" target="_blank" rel="noreferrer">Referencia: FoodSafety.gov.</a></>
                : currentPage && ["007", "060", "061", "067", "076", "081", "082", "086"].includes(currentPage.document)
                ? <>Seguridad: el color y los puntos culinarios ilustrados no garantizan inocuidad. Como referencia doméstica: cortes enteros de res, cerdo y cordero, 63 °C y 3 minutos de reposo; carne molida, 71 °C; aves, 74 °C; pescado, 63 °C. Comprueba con termómetro. <a href="https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures" target="_blank" rel="noreferrer">Consultar temperaturas seguras.</a></>
                : currentPage?.document === "074"
                ? <>Seguridad: refrigera los sobrantes antes de 2 horas; antes de 1 hora si el ambiente supera 32 °C. Consúmelos refrigerados en 3–4 días y recaliéntalos a 74 °C internos. El olor o el color no bastan para confirmar seguridad. <a href="https://ask.fsis.usda.gov/article/How-do-I-handle-leftovers-safely" target="_blank" rel="noreferrer">Referencia: USDA.</a></>
                : currentPage && Number(currentPage.document) >= 31 && Number(currentPage.document) <= 36
                ? <>Mapa tradicional ilustrativo: los colores no representan zonas anatómicas exclusivas. Los distintos tipos de células gustativas están distribuidos por la lengua. No es una fórmula ni una escala de sensibilidad. <a href="https://www.nidcd.nih.gov/health/taste-disorders" target="_blank" rel="noreferrer">Referencia: NIDCD.</a></>
                : <>Láminas normalizadas de archivo. Los tiempos y puntos de cocción ilustrados no sustituyen una guía de seguridad alimentaria ni el manual del equipo. <a href="https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/safe-temperature-chart" target="_blank" rel="noreferrer">Consultar temperaturas seguras.</a></>}
            </aside>}

            <div className={`almanac-book${imageZoom ? " is-zoomed" : ""}${textMode ? " is-text" : ""}`} data-testid="almanac-book">
              <button
                className="almanac-turn previous"
                type="button"
                disabled={pageIndex === 0}
                onClick={() => goToPage(pageIndex - 1)}
                aria-label="Página anterior"
              >
                <span aria-hidden="true">←</span><small>Anterior</small>
              </button>

              <div className="almanac-page-scroll" ref={readerAreaRef} tabIndex={0} role="region" aria-label="Área de lectura del Almanaque">
                <article
                  key={pageIndex}
                  className={`almanac-sheet ${direction}`}
                  data-testid="almanac-page"
                  data-page={pageIndex}
                >
                  {currentPage && textMode && sections ? (
                    <div className="almanac-reading-text">
                      <p>DOC. {currentPage.document} · Versión de lectura</p>
                      <h2>{currentPage.title}</h2>
                      {sections.map(([title, content]) => <section key={title}>
                        <h3>{title}</h3>
                        <p>{content}</p>
                      </section>)}
                    </div>
                  ) : currentPage ? (
                    <Image
                      src={currentPage.image}
                      alt={currentPage.alt}
                      width={currentPage.width}
                      height={currentPage.height}
                      sizes={imageZoom ? `${currentPage.width}px` : "(max-width: 850px) 92vw, 76vw"}
                      priority={pageIndex === 1}
                      unoptimized
                    />
                  ) : (
                    <div className="almanac-cover">
                      <div className="almanac-cover-face">
                        <Image className="almanac-cover-art" src="/editorial/almanac/cover-art.png" alt="" fill priority sizes="(max-width: 850px) 90vw, 620px" />
                        <div className="almanac-cover-copy">
                          <Image src="/brand/lumbre-mark-header.png" alt="Lumbre" width={90} height={91} unoptimized />
                          <p>EDICIÓN 01 · CUADERNO DE CAMPO</p>
                          <h2>Almanaque<br /><em>de fuego</em></h2>
                        </div>
                      </div>
                      <p className="almanac-cover-description">{almanacPages.length} notas técnicas para observar, encender y cocinar con intención.</p>
                      <button className="action-red action-ink" type="button" onClick={() => goToPage(1)}>Abrir el almanaque <span aria-hidden="true">→</span></button>
                    </div>
                  )}
                </article>
              </div>

              <button
                className="almanac-turn next"
                type="button"
                disabled={pageIndex === lastPageIndex}
                onClick={() => goToPage(pageIndex + 1)}
                aria-label="Página siguiente"
              >
                <small>Siguiente</small><span aria-hidden="true">→</span>
              </button>
            </div>

            <div className="almanac-reader-footer">
              {currentPage && <div className="almanac-reading-actions">
                <button type="button" className="almanac-secondary" aria-label="Volver a portada" onClick={() => {
                  goToPage(0);
                  readerAreaRef.current?.focus({ preventScroll: true });
                }}>Portada</button>
                {sections && <button type="button" className="almanac-secondary" aria-pressed={textMode} onClick={() => {
                  setReadingText((current) => !current);
                  readerAreaRef.current?.focus({ preventScroll: true });
                }}>{textMode ? "Ver lámina" : "Leer como texto"}</button>}
                <button type="button" className="action-red action-inverse" aria-label="Copiar enlace de esta lámina" onClick={copyCurrentPageLink}>Copiar enlace</button>
              </div>}
              {share && <div className="almanac-share-status">
                {share.copied ? <p role="status">Enlace copiado.</p> : <label>
                  No se pudo copiar automáticamente. Copia este enlace:
                  <input ref={shareInputRef} value={share.url} readOnly />
                </label>}
              </div>}
              <div className="almanac-progress">
                <span className="sr-only" aria-live="polite" aria-atomic="true" data-testid="almanac-page-status">
                  {currentPage ? `DOC. ${currentPage.document} · ${currentPage.title}` : "PORTADA"}
                </span>
                <div aria-hidden="true"><i style={{ width: `${(pageIndex / lastPageIndex) * 100}%` }} /></div>
                <strong>{String(pageIndex).padStart(2, "0")} / {lastPageIndex}</strong>
              </div>
            </div>
          </section>
        </ModalBackdrop>
      )}
    </>
  );
}
