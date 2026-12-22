"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ModalDialog } from "@/components/ui/primitives";
import { CaretLeft, CaretRight, Export } from "@/lib/icons";
import ui from "./leave-reports.module.css";
import s from "./days-off.module.css";

export const displayDate = (day: string) => day.split("-").reverse().join("/");
export function DaysOffExport({
  name,
  rows,
  headers,
}: {
  name: string;
  rows: (string | number)[][];
  headers: string[];
}) {
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    try {
      const { Workbook } = await import("exceljs");
      const book = new Workbook();
      const sheet = book.addWorksheet(name.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
      sheet.columns = headers.map((header, i) => ({
        header,
        width: Math.min(
          52,
          Math.max(13, header.length + 5, ...rows.slice(0, 100).map((row) => String(row[i]).length + 3)),
        ),
      }));
      sheet.getRow(1).font = { bold: true };
      sheet.addRows(rows);
      const url = URL.createObjectURL(
        new Blob([await book.xlsx.writeBuffer()], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = name + ".xlsx";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      window.alert("Không xuất được tệp Excel. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <button disabled={!rows.length || busy} onClick={download}>
      <Export size={16} />
      {busy ? "Đang xuất…" : "Export"}
    </button>
  );
}
export function useDaysOffPage<T>(rows: T[]) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / 50)),
    current = Math.min(pages, page),
    start = (current - 1) * 50;
  const pager = (
    <div className={ui.pager}>
      <span>
        Hiển thị {rows.length ? start + 1 : 0} - {Math.min(start + 50, rows.length)} / {rows.length} bản ghi
      </span>
      <label>
        Trang{" "}
        <select value={current} onChange={(e) => setPage(Number(e.target.value))}>
          {Array.from({ length: pages }, (_, i) => (
            <option key={i} value={i + 1}>
              {String(i + 1).padStart(2, "0")}
            </option>
          ))}
        </select>{" "}
        / {pages}
      </label>
      <button
        className="icon-button"
        aria-label="Trang trước"
        disabled={current <= 1}
        onClick={() => setPage(current - 1)}
      >
        <CaretLeft />
      </button>
      <button
        className="icon-button"
        aria-label="Trang sau"
        disabled={current >= pages}
        onClick={() => setPage(current + 1)}
      >
        <CaretRight />
      </button>
    </div>
  );
  return { pager, start, visible: rows.slice(start, start + 50) };
}
export function DaysOffModal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <ModalDialog ref={dialog} title={title} className={s.dialog} onCloseRequest={close} onCancel={close}>
      {children}
    </ModalDialog>
  );
}
export function RowActions({
  x,
  y,
  close,
  children,
}: {
  x: number;
  y: number;
  close: () => void;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) close();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("scroll", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("scroll", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [close]);
  return (
    <div
      className={s.menu}
      ref={root}
      style={{
        left: Math.max(0, Math.min(x, window.innerWidth - 255)),
        top: Math.max(0, Math.min(y, window.innerHeight - 200)),
      }}
      onClick={close}
    >
      {children}
    </div>
  );
}
