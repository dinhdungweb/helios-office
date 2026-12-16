"use client";

import { useLayoutEffect, useRef, type ComponentPropsWithoutRef } from "react";

// The fixed grid and the sticky offsets must use the same widths even when
// sorting, changing pages or switching from a company to a filtered report.
export function StaffReportTable({
  includePosition = false,
  ...props
}: ComponentPropsWithoutRef<"table"> & { includePosition?: boolean }) {
  const table = useRef<HTMLTableElement>(null);
  useLayoutEffect(() => {
    const grid = table.current;
    if (!grid) return;
    const measure = () => {
      if (table.current !== grid) return;
      const columns = ["code", "name", "dept"];
      if (includePosition) columns.push("position");
      const widths = [92, 124, 124, 120];
      const range = document.createRange();
      for (const row of Array.from(grid.tBodies[0].rows)) {
        columns.forEach((_, index) => {
          const cell = row.cells[index + 1];
          if (!cell || cell.colSpan !== 1) return;
          range.selectNodeContents(cell);
          // Two 16px insets and the trailing grid line. Measure untruncated text.
          widths[index] = Math.max(widths[index], range.getBoundingClientRect().width + 33);
        });
      }
      columns.forEach((column, i) =>
        grid.style.setProperty(`--measured-${column}`, `${Math.min(400, widths[i])}px`),
      );
    };
    measure();
    document.fonts.addEventListener("loadingdone", measure);
    return () => document.fonts.removeEventListener("loadingdone", measure);
  }, [props.children, includePosition]);
  return <table ref={table} {...props} />;
}
