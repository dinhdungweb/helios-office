"use client";
import { useEffect, useRef, useState } from "react";
import { addMealExportPage, mealColumnWidths } from "@/lib/attendance-subreports";
import { Export } from "@/lib/icons";
import styles from "./attendance-subreport.module.css";
const choices = [
  ["total", "theo ngày", "theo-ngay"],
  ["shift", "theo ca", "theo-ca"],
  ["overtime", "làm thêm", "lam-them"],
] as const;
type Mode = (typeof choices)[number][0];
type Values = (string | number | null)[][];
export function MealReportExport({
  month,
  loadAction,
}: {
  month: string;
  loadAction: (
    mode: Mode,
    page: number,
  ) => Promise<{
    dates: string[];
    employeeIds: string[];
    rows: Values;
    pageCount: number;
    total: number;
  }>;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node))
        ref.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  async function save(mode: Mode, slug: string) {
    if (busy) return;
    if (ref.current) ref.current.open = false;
    setError("");
    setBusy(true);
    try {
      const first = await loadAction(mode, 1);
      const { dates, rows, total, pageCount } = first;
      if (!dates.length || !rows.length) throw new Error("empty");
      const people = new Set<string>();
      addMealExportPage(people, first.employeeIds, rows.length);
      for (let i = 2; i <= pageCount; i++) {
        const next = await loadAction(mode, i);
        if (
          next.total !== total ||
          next.pageCount !== pageCount ||
          next.dates.join() !== dates.join() ||
          !next.rows.length
        )
          throw new Error("changed");
        addMealExportPage(people, next.employeeIds, next.rows.length);
        rows.push(...next.rows);
      }
      if (people.size !== total) throw new Error("incomplete");
      const ExcelJS = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Sheet1");
      const headings = [
        "Mã",
        "Họ tên",
        "Vị trí",
        "Phòng ban",
        "Ngày",
        ...dates.slice(1).map(() => null),
        "Tổng công ăn",
        "Công chuẩn",
      ];
      sheet.addRow(headings);
      const days = [
        null,
        null,
        null,
        null,
        ...dates.map((date) => date.slice(8) + "/" + date.slice(5, 7)),
      ];
      sheet.addRow(days);
      if (dates.length > 1) sheet.mergeCells(1, 5, 1, 4 + dates.length);
      for (const c of [1, 2, 3, 4, 5 + dates.length, 6 + dates.length])
        sheet.mergeCells(1, c, 2, c);
      sheet.addRows(rows);
      const widths = mealColumnWidths(headings.map((name, i) => days[i] ?? name), rows);
      const edge = { style: "thin" } as const;
      const border = { left: edge, right: edge, top: edge, bottom: edge };
      sheet.columns.forEach((col, i) => {
        col.width = widths[i];
        col.border = border;
        col.font = { name: "Arial", size: 11 };
        col.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
      });
      for (const r of [1, 2]) {
        sheet.getRow(r).font = { name: "Arial", size: 11, bold: true };
        sheet.getRow(r).alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      }
      const bytes = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(
        new Blob([bytes], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download =
        "Bang-cong-an-" +
        slug +
        "-[" +
        month.split("-").reverse().join("-") +
        "].xlsx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError(
        "Không thể xuất đủ dữ liệu công ăn. Vui lòng tải lại bảng và thử lại.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.mealControls}>
      <details
        className={styles.templateMenu}
        ref={ref}
        onKeyDown={(e) => {
          if (e.key === "Escape" && ref.current) {
            ref.current.open = false;
            ref.current.querySelector("summary")?.focus();
          }
        }}
      >
        <summary>
          <Export size={16} aria-hidden="true" />
          {busy ? "Đang xuất…" : "Export"}
        </summary>
        <div className={styles.templateOptions}>
          {choices.map(([mode, label, slug]) => (
            <button
              key={mode}
              disabled={busy}
              type="button"
              onClick={() => void save(mode, slug)}
            >
              Xuất công ăn {label}
            </button>
          ))}
        </div>
      </details>
      {error && <span role="alert">{error}</span>}
    </div>
  );
}
