import type { ComponentPropsWithoutRef } from "react";

type Props = Omit<ComponentPropsWithoutRef<"button">, "type"> & { direction?: "forward" | "back" };

/** An action in a sheet, visually distinct from source links and native toggles. */
export default function SheetAction({ children, className = "", direction = "forward", ...props }: Props) {
  const arrow = <svg className="sheet-action-arrow" aria-hidden="true" focusable="false"
    viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinecap="round" strokeLinejoin="round">
    <path d={direction === "back" ? "M16 10H4m5-5-5 5 5 5" : "M4 10h12m-5-5 5 5-5 5"} />
  </svg>;
  return <button {...props} type="button" className={`action-red sheet-action ${className}`}>
    {direction === "back" && arrow}<span>{children}</span>{direction === "forward" && arrow}
  </button>;
}
