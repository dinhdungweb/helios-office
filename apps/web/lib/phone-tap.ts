import type { MouseEvent } from "react";

// Rows that open on double-click with a mouse open on one tap on phones and touch screens:
// double-tap and long-press do not work on every phone.
export const isTouchLayout = () => window.matchMedia("(max-width: 820px), (hover: none)").matches;

export function tapRow(open: () => void) {
  return (event: MouseEvent<HTMLElement>) => {
    if (!isTouchLayout() || (event.target as HTMLElement).closest("a, button, input, label, td:has(input)")) return;
    open();
  };
}
