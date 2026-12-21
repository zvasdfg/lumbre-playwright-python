import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import SheetAction from "./sheet-action";
import PrintIcon from "./print-icon";
import { carryTitle } from "./portal-motion";
import "./product-sheet.css";

export type SheetPosition = { scrollTop: number; focusSelector: string };

export function focusSheetSection(dialog: HTMLDialogElement | null, selector: string) {
  const target = dialog?.querySelector<HTMLElement>(selector);
  if (!dialog || !target) return;
  target.focus({ preventScroll: true });
  // The sticky actions can wrap. Only scroll the sheet, never the editor behind it.
  const toolbar = dialog.querySelector(".product-sheet-toolbar");
  const align = (onlyIfCovered: boolean) => {
    const top = toolbar?.getBoundingClientRect().bottom ?? dialog.getBoundingClientRect().top;
    const gap = target.getBoundingClientRect().top - top;
    if (!onlyIfCovered || gap < 0) dialog.scrollTop += gap - 14;
  };
  align(false);
  // WebKit can reveal the bottom of a tall focus target after the first
  // paint despite preventScroll. Restore its start only if still obscured.
  if (target.offsetHeight > dialog.clientHeight - (toolbar?.clientHeight ?? 0) - 14) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (dialog.open && document.activeElement === target) align(true);
    }));
  }
}

export default function PrintableSheet({ titleId, closeLabel, children, onClose, back, restore, initialFocusSelector, returnFocus, printLabel = "Imprimir ficha" }: {
  titleId: string; closeLabel: string; children: ReactNode; onClose: () => void;
  printLabel?: string;
  back?: { label: string; onClick: () => void };
  restore?: SheetPosition;
  initialFocusSelector?: string;
  returnFocus?: HTMLElement | null;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const trigger = returnFocus ?? (document.activeElement as HTMLElement | null);
    const element = dialog.current!;
    const overflow = document.body.style.overflow;
    element.showModal();
    if (restore) {
      element.querySelector<HTMLElement>(restore.focusSelector)?.focus({ preventScroll: true });
      element.scrollTop = restore.scrollTop;
    } else if (initialFocusSelector) {
      focusSheetSection(element, initialFocusSelector);
    }
    document.body.style.overflow = "hidden";
    const movement = !back && !restore && !initialFocusSelector ? carryTitle(trigger, element, titleId) : undefined;
    return () => {
      movement?.cancel();
      element.close();
      document.body.style.overflow = overflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <dialog ref={dialog} className="product-sheet" aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
      }}>
      <div className="product-sheet-toolbar" aria-label="Acciones de la ficha">
        {back && <SheetAction className="product-sheet-back action-neutral" direction="back" onClick={back.onClick}>{back.label}</SheetAction>}
        <button className="action-red action-neutral" type="button" onClick={() => window.print()}>
          <PrintIcon />{printLabel}
        </button>
        <button className="product-sheet-close" type="button" onClick={onClose} aria-label={closeLabel} autoFocus>×</button>
      </div>
      {children}
    </dialog>, document.body,
  );
}
