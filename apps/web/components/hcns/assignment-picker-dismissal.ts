/** Keep native checkbox activation intact when Safari focuses the scrollable table. */
export function bindAssignmentPickerDismissal(
  document: Document,
  anchor: HTMLElement,
  close: () => void,
  restoreFocus: () => void,
) {
  let pointerInside = false;
  const outsidePointer = (event: PointerEvent) => {
    pointerInside = anchor.contains(event.target as Node);
    if (!pointerInside) close();
  };
  const outsideFocus = (event: FocusEvent) => {
    const target = event.target as Node;
    if (anchor.contains(target)) return;
    // A label/checkbox click can focus an ancestor before its native click.
    // Only ignore this transient ancestor focus for an internal pointer gesture.
    if (pointerInside && target.contains(anchor)) return;
    close();
  };
  const keyboard = (event: KeyboardEvent) => {
    pointerInside = false;
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close();
    restoreFocus();
  };
  document.addEventListener("pointerdown", outsidePointer, { capture: true });
  document.addEventListener("focusin", outsideFocus);
  document.addEventListener("keydown", keyboard, { capture: true });
  return () => {
    document.removeEventListener("pointerdown", outsidePointer, { capture: true });
    document.removeEventListener("focusin", outsideFocus);
    document.removeEventListener("keydown", keyboard, { capture: true });
  };
}
