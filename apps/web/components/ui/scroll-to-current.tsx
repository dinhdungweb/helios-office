"use client";

import { useEffect, useRef } from "react";

// Put inside a tab row that scrolls sideways: the tab you are on must not start out of sight.
export function ScrollToCurrent() {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const row = marker.current?.parentElement;
    const current = row?.querySelector<HTMLElement>("[aria-current='page']");
    if (!row || !current) return;
    const box = row.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.right > box.right || item.left < box.left) row.scrollLeft += item.left - box.left - (box.width - item.width) / 2;
  });

  return <span ref={marker} hidden />;
}
