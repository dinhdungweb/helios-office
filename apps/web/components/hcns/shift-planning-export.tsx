"use client";

import { useRef, useState, useTransition } from "react";
import { useAttendanceToolsMenu } from "@/components/attendance/attendance-tools-menu";
import ui from "@/components/attendance/timesheet.module.css";
import { FormCheckbox } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import { Export } from "@/lib/icons";
import { PLAN_COLUMNS } from "@/lib/shift-plan-columns";
import { shiftPlanningExportAction } from "@/lib/shift-planning-export-actions";
import { downloadPlanningWorkbook } from "@/lib/shift-planning-workbook";
import styles from "./shift-planning.module.css";

// Like Trial, a file holds every record of the current search, not only the page on screen.
function usePlanningExport(kind: "plans" | "registrations", query: string) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const save = (columnKeys: string[] = []) => {
    setError("");
    startTransition(async () => {
      try {
        const result = await shiftPlanningExportAction(kind, query, columnKeys);
        if (!result.rows) { setError(result.error ?? "Chưa xuất được tệp."); return; }
        await downloadPlanningWorkbook(result);
      } catch {
        setError("Chưa xuất được tệp. Vui lòng thử lại.");
      }
    });
  };
  return { pending, error, save };
}

export function RegistrationExport({ query }: { query: string }) {
  const { pending, error, save } = usePlanningExport("registrations", query);
  return <>
    <button type="button" className={ui.action} disabled={pending} onClick={() => save()}><Export size={15} aria-hidden="true" />{pending ? "Đang xuất..." : "Export"}</button>
    {error && <span role="alert">{error}</span>}
  </>;
}

export function PlanExport({ query, columnKeys }: { query: string; columnKeys: string[] }) {
  const { ref, onAction } = useAttendanceToolsMenu();
  const { pending, error, save } = usePlanningExport("plans", query);
  const dialog = useRef<HTMLDialogElement>(null);
  const [chosen, setChosen] = useState(columnKeys);
  const close = () => dialog.current?.close();

  return <>
    <details ref={ref} className={ui.viewMenu} onClick={onAction}>
      <summary><Export size={15} aria-hidden="true" />{pending ? "Đang xuất..." : "Export"}</summary>
      <div>
        <button type="button" disabled={pending} onClick={() => save(columnKeys)}>Xuất tất cả</button>
        <button type="button" disabled={pending} onClick={() => { setChosen(columnKeys); dialog.current?.showModal(); }}>Chọn trường để export</button>
      </div>
    </details>
    {error && <span role="alert">{error}</span>}
    <ModalDialog ref={dialog} title="Chọn trường để export" onCloseRequest={close}>
      <form onSubmit={(event) => { event.preventDefault(); close(); save(PLAN_COLUMNS.filter(({ key }) => chosen.includes(key)).map(({ key }) => key)); }}>
        <div className={styles.exportFields}>
          {PLAN_COLUMNS.map(({ key, label }) => <FormCheckbox key={key} label={label} checked={chosen.includes(key)}
            onChange={(event) => setChosen((keys) => event.target.checked ? [...keys, key] : keys.filter((value) => value !== key))} />)}
        </div>
        <div className={styles.dialogFooter}>
          <button type="button" className="secondary-button" onClick={close}>HỦY BỎ</button>
          <button type="submit" className="primary-button" disabled={!chosen.length}>EXPORT</button>
        </div>
      </form>
    </ModalDialog>
  </>;
}
