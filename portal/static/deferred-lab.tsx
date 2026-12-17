import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { importWithRecovery } from "./import-with-recovery";
import type { IngredientLabProps } from "./ingredient-lab";
import LabHeading from "./lab-heading";

const IngredientLab = lazy(() => importWithRecovery("ingredient-lab", () => import("./ingredient-lab"), "lab_retry"));
const labHashes = new Set(["#laboratorio", "#hipotesis"]);

function Placeholder() {
  return <div className="ingredient-lab" style={{ minHeight: 800 }} aria-busy="true">
    <div className="lab-intro"><LabHeading /></div>
    <p role="status">Cargando laboratorio…</p>
    <span id="hipotesis" />
  </div>;
}

class LoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    // Keep the loading footprint: collapsing it can move the retry control
    // during hash/smooth scrolling, including between pointer down and up.
    if (this.state.failed) return <div className="ingredient-lab" style={{ minHeight: 800 }}>
      <div className="lab-intro"><LabHeading /></div>
      <p role="alert">No se pudo cargar el laboratorio. Revisa tu conexión y recarga la página.</p>
      <button type="button" className="button button-primary" onClick={() => {
        const url = new URL(window.location.href);
        url.searchParams.set("lab_retry", String(Date.now()));
        window.location.replace(url.href);
      }}>Recargar página</button>
    </div>;
    return this.props.children;
  }
}

function LoadedLab(props: IngredientLabProps) {
  useEffect(() => {
    // Only the nested registry anchor moves when replacing the placeholder.
    if (window.location.hash === "#hipotesis") {
      document.getElementById("hipotesis")?.scrollIntoView({ behavior: "instant" });
    }
  }, []);
  return <IngredientLab {...props} />;
}

export default function DeferredLab(props: IngredientLabProps) {
  const host = useRef<HTMLElement>(null);
  const [active, setActive] = useState(() => labHashes.has(window.location.hash));
  useEffect(() => {
    if (active) return;
    if (props.presetRequest) { setActive(true); return; }
    const onHash = () => { if (labHashes.has(window.location.hash)) setActive(true); };
    window.addEventListener("hashchange", onHash);
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setActive(true);
    }, { rootMargin: "400px" });
    if (observer && host.current) observer.observe(host.current);
    if (!observer) setActive(true);
    return () => { observer?.disconnect(); window.removeEventListener("hashchange", onHash); };
  }, [active, props.presetRequest]);
  return <section id="laboratorio" ref={host} aria-label="Laboratorio" tabIndex={-1}><LoadBoundary>
    {active ? <Suspense fallback={<Placeholder />}><LoadedLab {...props} /></Suspense> : <Placeholder />}
  </LoadBoundary></section>;
}
