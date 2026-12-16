import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";

export const PORTAL_SECTIONS = [
  ["tienda", "Tienda"],
  ["recetas", "Recetario"],
  ["carne", "Calculador de carne"],
  ["planificador", "Calculador de combustible"],
  ["laboratorio", "Blend Creator"],
  ["metodo", "Método"],
] as const;

type MainSection = typeof PORTAL_SECTIONS[number][0];
type Destination = MainSection | "inicio" | "presentacion" | "planificador-avanzado" | "hipotesis";
const aliases: Partial<Record<Destination, MainSection>> = {
  inicio: "tienda",
  presentacion: "metodo",
  "planificador-avanzado": "planificador",
  hipotesis: "laboratorio",
};

function getDestination(hash: string): Destination | undefined {
  const id = hash.slice(1);
  return PORTAL_SECTIONS.some(([section]) => section === id) || Object.hasOwn(aliases, id) ? id as Destination : undefined;
}

export function isPortalHash(hash: string) { return !hash || !!getDestination(hash); }

function targetId(id: Destination) { return id === "presentacion" ? "metodo" : id; }

function alignDestination(id: Destination) {
  const target = document.getElementById(targetId(id));
  if (!target) return;
  if (id === "planificador-avanzado" && target instanceof HTMLDetailsElement) target.open = true;
  target.tabIndex = -1;
  target.scrollIntoView({ block: "start", behavior: "instant" });
  target.focus({ preventScroll: true });
}

function labIsLoading(lab: HTMLElement | null) {
  return !!lab?.querySelector(':scope > [aria-busy="true"]');
}

export function usePortalNavigation() {
  const headerRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDetailsElement>(null);
  const navigationFrame = useRef(0);
  const awaitingLabLayout = useRef<Destination | undefined>(undefined);
  const initialDestination = getDestination(window.location.hash);
  const [currentSection, setCurrentSection] = useState<MainSection>(
    initialDestination ? aliases[initialDestination] ?? initialDestination as MainSection : "tienda"
  );

  function dismissMenuFromOutside(event: Event) {
    const menu = menuRef.current;
    if (menu?.open && !event.composedPath().includes(menu)) menu.open = false;
  }

  function followDestination(id: Destination) {
    // The registry, and sections below the lab, can move when its chunk mounts.
    const dependsOnLab = id === "metodo" || id === "presentacion" || id === "hipotesis";
    awaitingLabLayout.current = dependsOnLab && labIsLoading(document.getElementById("laboratorio")) ? id : undefined;
    alignDestination(id);
  }

  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const lab = document.getElementById("laboratorio");
    let scrollFrame = 0;
    let layoutFrame = 0;
    const getCurrentSection = () => {
      scrollFrame = 0;
      const top = header.getBoundingClientRect().bottom + 4;
      let current: MainSection = "tienda";
      for (const [id] of PORTAL_SECTIONS) {
        const node = document.getElementById(id);
        if (node && node.getBoundingClientRect().top <= top) current = id;
      }
      setCurrentSection(current);
    };
    const onScroll = () => {
      if (!scrollFrame) scrollFrame = window.requestAnimationFrame(getCurrentSection);
    };
    const measureHeader = () => {
      const style = document.documentElement.style;
      const height = `${header.getBoundingClientRect().height}px`;
      if (style.getPropertyValue("--portal-header-offset") !== height) {
        style.setProperty("--portal-header-offset", height);
      }
      onScroll();
    };
    const onHash = () => {
      if (menuRef.current) menuRef.current.open = false;
      const target = getDestination(window.location.hash) ?? (window.location.hash === "" ? "inicio" : undefined);
      if (target) followDestination(target);
      onScroll();
    };
    const releaseAnchor = () => { awaitingLabLayout.current = undefined; };
    measureHeader();
    // React sections do not exist when the browser first parses the route.
    if (window.location.hash) onHash();
    const settleLayout = () => {
      layoutFrame = 0;
      measureHeader();
      const pending = awaitingLabLayout.current;
      if (!pending || labIsLoading(lab)) return;
      // The lab can settle over several frames. Keep the original destination
      // only while it still has focus and the visitor hasn't started scrolling.
      const focused = document.activeElement;
      const target = document.getElementById(targetId(pending));
      if (!target || getDestination(window.location.hash) !== pending ||
          (focused !== target && !(pending === "hipotesis" && focused === document.body))) {
        releaseAnchor();
        return;
      }
      if (pending === "hipotesis") {
        releaseAnchor();
        alignDestination(pending);
      } else if (Math.abs(target.getBoundingClientRect().top - header.getBoundingClientRect().bottom) > 1) {
        target.scrollIntoView({ block: "start", behavior: "instant" });
      }
    };
    // The header can reflow as the lazy reader and fonts load. Don't change
    // the observed layout or scroll anchors during ResizeObserver delivery.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      if (!layoutFrame) layoutFrame = window.requestAnimationFrame(settleLayout);
    });
    observer?.observe(header);
    if (lab) observer?.observe(lab, { box: "border-box" });
    const portal = header.closest("main");
    if (portal) observer?.observe(portal);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measureHeader);
    window.addEventListener("hashchange", onHash);
    // WebKit can blur <summary> before activating a tapped link without
    // focusing that link. Close only when the pointer or focus lands outside.
    document.addEventListener("pointerdown", dismissMenuFromOutside, true);
    document.addEventListener("focusin", dismissMenuFromOutside, true);
    // Never pull the user back to an anchor after they start moving around.
    for (const type of ["wheel", "touchstart", "pointerdown", "keydown"] as const) {
      window.addEventListener(type, releaseAnchor, { passive: true });
    }
    return () => {
      observer?.disconnect();
      window.cancelAnimationFrame(layoutFrame);
      window.cancelAnimationFrame(scrollFrame);
      window.cancelAnimationFrame(navigationFrame.current);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measureHeader);
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("pointerdown", dismissMenuFromOutside, true);
      document.removeEventListener("focusin", dismissMenuFromOutside, true);
      for (const type of ["wheel", "touchstart", "pointerdown", "keydown"] as const) window.removeEventListener(type, releaseAnchor);
      document.documentElement.style.removeProperty("--portal-header-offset");
    };
  }, []);

  function goToSection(id: Destination) {
    if (menuRef.current) menuRef.current.open = false;
    window.cancelAnimationFrame(navigationFrame.current);
    // Dialogs restore focus during cleanup. Navigate after that update commits.
    navigationFrame.current = window.requestAnimationFrame(() => {
      if (window.location.hash === `#${id}`) followDestination(id);
      else window.location.hash = id;
    });
  }

  function followSectionLink(event: MouseEvent<HTMLElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="#"]') : null;
    const id = link && getDestination(link.hash);
    if (id) {
      event.preventDefault();
      goToSection(id);
    } else {
      dismissMenuFromOutside(event.nativeEvent);
    }
  }

  return { headerRef, menuRef, currentSection, goToSection, followSectionLink };
}
