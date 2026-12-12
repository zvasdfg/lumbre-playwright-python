import { lazy, Suspense, useState } from "react";
import AsyncBoundary from "./async-boundary";
import { importWithRecovery } from "./import-with-recovery";
import almanacPages from "../data/almanac-pages.json";

const FireAlmanac = lazy(() => importWithRecovery("fire-almanac", () => import("./fire-almanac")));

export default function DeferredAlmanac() {
  const [requested, setRequested] = useState(() => {
    const documentId = new URLSearchParams(window.location.search).get("lamina");
    return almanacPages.some((page) => page.document === documentId);
  });
  const trigger = <button className="almanac-trigger action-red" type="button" aria-haspopup="dialog"
    aria-busy={requested} onClick={() => setRequested(true)}>
    <span aria-hidden="true">▤</span><strong>Almanaque</strong>
    <small>{requested ? "Cargando…" : `${almanacPages.length} notas de campo`}</small>
  </button>;
  return <AsyncBoundary><Suspense fallback={trigger}>{requested ? <FireAlmanac initiallyOpen /> : trigger}</Suspense></AsyncBoundary>;
}
