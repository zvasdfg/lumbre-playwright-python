import { Component, type ReactNode, type RefObject, useId } from "react";
import ModalBackdrop from "./modal-backdrop";
import "./async-boundary.css";

type RecoveryProps = { onDismiss?: () => void; returnFocus?: RefObject<HTMLElement | null> };

function reloadPage() {
  // React.lazy caches a rejected import. A new document also gets the latest
  // asset names after a deployment. Never reload over an editor automatically.
  const url = new URL(window.location.href);
  url.searchParams.set("section_retry", String(Date.now()));
  window.location.replace(url.href);
}

function Recovery({ onDismiss, returnFocus }: RecoveryProps) {
  const title = useId();
  const reload = <button className="action-red action-ink" type="button" onClick={reloadPage}>Recargar página</button>;
  if (!onDismiss) return <div role="alert">
    <p>No se pudo cargar esta sección. Revisa tu conexión y recarga la página.</p>
    {reload}
  </div>;

  return <ModalBackdrop className="modal-backdrop sheet-recovery" labelledBy={title}
    onClose={onDismiss} returnFocus={returnFocus}>
    <div className="sheet-recovery-card" role="alert">
      <h2 id={title}>No se pudo cargar esta sección</h2>
      <p>Cierra este aviso para seguir donde estabas. Para volver a abrir la ficha, guarda tus cambios y recarga la página.</p>
      <div className="sheet-recovery-actions">
        <button className="action-red action-neutral" type="button" onClick={onDismiss} autoFocus>Cerrar aviso</button>
        {reload}
      </div>
    </div>
  </ModalBackdrop>;
}

export default class AsyncBoundary extends Component<RecoveryProps & { children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <Recovery onDismiss={this.props.onDismiss} returnFocus={this.props.returnFocus} />;
    return this.props.children;
  }
}
