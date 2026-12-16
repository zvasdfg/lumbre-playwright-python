import { lazy, Suspense, useState } from "react";
import AsyncBoundary from "./async-boundary";
import { importWithRecovery } from "./import-with-recovery";
import almanacPages from "../data/almanac-pages.json";

const FireAlmanac = lazy(() => importWithRecovery("fire-almanac", () => import("./fire-almanac")));

export type ReadingRequest = { document: string; trigger: HTMLAnchorElement };

export default function DeferredAlmanac({ request }: { request?: ReadingRequest }) {
  const [requested, setRequested] = useState(() => {
    const documentId = new URLSearchParams(window.location.search).get("lamina");
    return documentId === "portada" || almanacPages.some((page) => page.document === documentId);
  });
  const loadReader = requested || !!request;
  const trigger = <button className="almanac-trigger action-red action-outline" type="button" aria-haspopup="dialog"
    aria-busy={loadReader} onClick={() => setRequested(true)}>
    <span aria-hidden="true">▤</span><strong>Almanaque</strong>
    <small>{loadReader ? "Cargando…" : `${almanacPages.length} notas de campo`}</small>
  </button>;
  return <AsyncBoundary><Suspense fallback={trigger}>{loadReader ? <FireAlmanac initiallyOpen request={request} /> : trigger}</Suspense></AsyncBoundary>;
}
