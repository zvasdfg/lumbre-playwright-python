import { flushSync } from "react-dom";

const motionAllowed = () => window.matchMedia("screen and (prefers-reduced-motion: no-preference)").matches;

// Only explicit tab choices get a snapshot. Typing, dragging and live totals
// must stay synchronous, even if the user changes their mind mid-transition.
export function crossfade(panel: "recipes" | "goals", update: () => void, selected = false) {
  const root = document.documentElement;
  if (!document.startViewTransition || !motionAllowed() || document.hidden) return update();
  // While a snapshot is pending, the selected tab still reflects the previous
  // render. Tapping it again must override the in-flight choice.
  if (selected && !active) return;

  root.dataset.lumbrePanel = panel;
  const transition = document.startViewTransition(() => flushSync(update));
  // A second choice or a resize can skip a transition without losing the update.
  void transition.ready.catch(() => {});
  transition.finished.finally(() => {
    if (transition === active) {
      delete root.dataset.lumbrePanel;
      active = undefined;
    }
  });
  active = transition;
}
let active: ViewTransition | undefined;

// Animate the real heading, not a copy in the accessibility tree. Dialogs are
// lazy-loaded, so measure only after the destination has joined the top layer.
export function carryTitle(trigger: HTMLElement | null, dialog: HTMLDialogElement, titleId: string) {
  if (!trigger?.isConnected || !motionAllowed()) return;
  const from = trigger.closest(".product-card, .quick-recipe-card")?.querySelector(".product-title, h3");
  const to = dialog.querySelector<HTMLElement>("#" + titleId);
  if (!from || !to || !to.animate || from.textContent !== to.textContent) return;
  const start = from.getBoundingClientRect();
  const end = to.getBoundingClientRect();
  if (start.bottom <= 0 || start.top >= innerHeight || !start.width || !end.width) return;
  const bounds = dialog.getBoundingClientRect();
  const scale = Math.min(dialog.clientWidth / end.width,
    parseFloat(getComputedStyle(from).fontSize) / parseFloat(getComputedStyle(to).fontSize));
  // A card can start outside the dialog. Keep the whole moving box inside
  // the sheet, including on narrow phones and cards in the last column.
  const left = Math.max(bounds.left, Math.min(start.left, bounds.left + dialog.clientWidth - end.width * scale));
  const top = Math.max(bounds.top, Math.min(start.top, bounds.bottom - end.height * scale));
  const offset = "translate(" + (left - end.left) + "px, " + (top - end.top) + "px)";
  return to.animate([
    { transform: offset + " scale(" + scale + ")", opacity: 0.4, transformOrigin: "top left" },
    { transform: "none", opacity: 1, transformOrigin: "top left" },
  ], { duration: 260, easing: "cubic-bezier(.2,.8,.25,1)" });
}
