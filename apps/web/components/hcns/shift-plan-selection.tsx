"use client";

import { createContext, useContext, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Export } from "@/lib/icons";
import ui from "@/components/attendance/timesheet.module.css";
import { downloadPlanningWorkbook } from "@/lib/shift-planning-workbook";
import { ShiftPlanBulkActions, type BulkPlan } from "./shift-plan-bulk";
import { ShiftPlanContextMenu } from "./shift-plan-context-menu";
import styles from "./shift-planning.module.css";

export type SelectablePlan = BulkPlan & { editable: boolean; cells: (string | number)[] };
type Selection = { rows: SelectablePlan[]; headers: string[]; ids: string[]; selected: Set<string>; change: (ids: string[]) => void };
const PlanSelection = createContext<Selection | null>(null);

export function ShiftPlanSelection({ rows, headers, children }: { rows: SelectablePlan[]; headers: string[]; children: ReactNode }) {
  const [selected, setSelected] = useState<string[]>([]);
  const ids = rows.map(({ id }) => id);

  return <PlanSelection.Provider value={{ rows, headers, ids, selected: new Set(selected.filter((id) => ids.includes(id))), change: setSelected }}>
    {children}
  </PlanSelection.Provider>;
}

// Like Trial, the actions for the ticked slips take the place of the tabs.
export function ShiftPlanHeading({ children }: { children: ReactNode }) {
  const state = useContext(PlanSelection);
  const [error, setError] = useState("");
  const chosen = state?.rows.filter(({ id }) => state.selected.has(id)) ?? [];
  if (!state || !chosen.length) return children;
  return <div className={styles.selectionBar} role="group" aria-label="Thao tác phiếu đã chọn">
    <ShiftPlanBulkActions plans={chosen} />
    <button type="button" className={ui.action} onClick={() => {
      setError("");
      void downloadPlanningWorkbook({ headers: state.headers, rows: chosen.map(({ cells }) => cells), sheetName: "Phân ca làm việc", fileName: "phan-ca-lam-viec.xlsx" })
        .catch(() => setError("Chưa xuất được tệp. Vui lòng thử lại."));
    }}><Export size={15} aria-hidden="true" />Export</button>
    {error && <span role="alert">{error}</span>}
  </div>;
}

export function ShiftPlanCount({ children }: { children: ReactNode }) {
  const count = useContext(PlanSelection)?.selected.size ?? 0;
  return <span role="status">{count ? <>Đã chọn <strong className={styles.selectedCount}>{count}</strong> bản ghi</> : children}</span>;
}

export function ShiftPlanRows({ children }: { children: ReactNode }) {
  const state = useContext(PlanSelection);
  const [menu, setMenu] = useState<{ plan: SelectablePlan; x: number; y: number; origin: HTMLElement | null } | null>(null);
  const open = (event: MouseEvent<HTMLDivElement>) => {
    const row = (event.target as Element).closest<HTMLElement>("tr[data-plan]");
    const plan = state?.rows.find(({ id }) => id === row?.dataset.plan);
    if (!row || !plan) return;
    event.preventDefault();
    const origin = row.querySelector<HTMLElement>("th a");
    const box = row.getBoundingClientRect();
    // The keyboard's menu key reports no pointer position.
    setMenu({ plan, x: event.clientX || box.left + 60, y: event.clientY || box.bottom, origin });
  };
  return <div className={styles.tableArea} onContextMenu={open}>
    {children}
    {menu && <ShiftPlanContextMenu key={`${menu.plan.id}-${menu.x}-${menu.y}`} {...menu} onClose={() => setMenu(null)} />}
  </div>;
}

export function ShiftPlanCheckbox({ id, title }: { id?: string; title?: string }) {
  const state = useContext(PlanSelection);
  const input = useRef<HTMLInputElement>(null);
  const count = state?.selected.size ?? 0;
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
