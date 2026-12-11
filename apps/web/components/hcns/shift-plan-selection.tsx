"use client";

import { createContext, useContext, useRef, useEffect, useState, type ReactNode } from "react";
import { exportCsv } from "@/lib/csv-export";
import { Export } from "@/lib/icons";
import ui from "@/components/attendance/timesheet.module.css";
import { ShiftPlanBulkActions, type BulkPlan } from "./shift-plan-bulk";
import styles from "./shift-planning.module.css";

type Selection = { ids: string[]; selected: Set<string>; change: (ids: string[]) => void };
const PlanSelection = createContext<Selection | null>(null);

export function ShiftPlanSelection({ rows, headers, children }: {
  rows: (BulkPlan & { cells: (string | number)[] })[];
  headers: string[];
  children: ReactNode;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const ids = rows.map(({ id }) => id);
  const selectedRows = rows.filter(({ id }) => selected.includes(id));

  return <PlanSelection.Provider value={{ ids, selected: new Set(selected), change: setSelected }}>
    {selectedRows.length > 0 && <div className={styles.selectionBar}>
      <span role="status">Đã chọn {selectedRows.length} phiếu</span>
      <button type="button" className={ui.action} onClick={() => exportCsv<BulkPlan & { cells: (string | number)[] }>({
        filename: "phan-ca-da-chon.csv",
        rows: selectedRows,
        columns: headers.map((header, index) => ({ header, value: (row) => row.cells[index] }))
      })}><Export size={15} aria-hidden="true" />Xuất phiếu đã chọn</button>
      <ShiftPlanBulkActions plans={selectedRows} />
      <button type="button" className={ui.action} onClick={() => setSelected([])}>Bỏ chọn</button>
    </div>}
    {children}
  </PlanSelection.Provider>;
}

export function ShiftPlanCheckbox({ id, title }: { id?: string; title?: string }) {
  const state = useContext(PlanSelection);
  const input = useRef<HTMLInputElement>(null);
  const count = state?.ids.filter((key) => state.selected.has(key)).length ?? 0;
  useEffect(() => {
    if (input.current) input.current.indeterminate = !id && count > 0 && count < (state?.ids.length ?? 0);
  }, [id, count, state?.ids.length]);

  if (!state) return null;
  const checked = id ? state.selected.has(id) : state.ids.length > 0 && count === state.ids.length;
  return <input ref={input} className={styles.rowCheckbox} type="checkbox"
    aria-label={id ? `Chọn phiếu ${title}` : "Chọn tất cả phiếu trên trang"}
    checked={checked} disabled={!state.ids.length} onChange={() => state.change(id
      ? checked ? [...state.selected].filter((value) => value !== id) : [...state.selected, id]
      : checked ? [] : state.ids)} />;
}
