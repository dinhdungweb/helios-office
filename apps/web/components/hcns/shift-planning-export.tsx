"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useAttendanceToolsMenu } from "@/components/attendance/attendance-tools-menu";
import ui from "@/components/attendance/timesheet.module.css";
import { FormCheckbox } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import { ExportProgressDialog } from "@/components/user/contract-export-menu";
import { Export } from "@/lib/icons";
import { startExportAction } from "@/lib/import-export-actions";
import { PLAN_COLUMNS } from "@/lib/shift-plan-columns";
import { SHIFT_PLAN_EXPORTS_PATH } from "@/lib/shift-planning";
import { registrationExportAction } from "@/lib/shift-planning-export-actions";
import { downloadPlanningWorkbook } from "@/lib/shift-planning-workbook";
import styles from "./shift-planning.module.css";

export function RegistrationExport({ query }: { query: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const save = () => {
    setError("");
    startTransition(async () => {
      try {
        const result = await registrationExportAction(query);
        if (!result.rows) { setError(result.error ?? "Chưa xuất được tệp."); return; }
        await downloadPlanningWorkbook(result);
      } catch {
        setError("Chưa xuất được tệp. Vui lòng thử lại.");
      }
    });
  };
  return <>
    <button type="button" className={ui.action} title="Xuất file bảng phân công" disabled={pending} onClick={save}><Export size={15} aria-hidden="true" />{pending ? "Đang xuất..." : "Export"}</button>
    {error && <span role="alert">{error}</span>}
  </>;
}

// Like Trial, the file is built in the background from every record of the search, or from the ticked slips.
export function PlanExport({ query, columnKeys, ids }: { query: string; columnKeys: string[]; ids?: string[] }) {
  const { ref, onAction } = useAttendanceToolsMenu();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [started, setStarted] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [chosen, setChosen] = useState(columnKeys);
  const close = () => dialog.current?.close();
  const save = (fields: string[]) => {
    setError("");
    startTransition(async () => {
      const params = Object.fromEntries([...new URLSearchParams(query)].filter(([key]) => ["q", "filter", "kind", "status", "sort", "direction"].includes(key)));
      const result = await startExportAction("shift-plans", { ...params, fields: JSON.stringify(fields), ...(ids ? { ids: JSON.stringify(ids) } : {}) })
        .catch(() => ({ ok: false as const, error: "Không bắt đầu được việc xuất file." }));
      if (result.ok) setStarted(true); else setError(result.error);
    });
  };

  return <>
    <details ref={ref} className={ui.viewMenu} onClick={onAction}>
      <summary><Export size={15} aria-hidden="true" />{pending ? "Đang xuất..." : "Export"}</summary>
      <div>
        <button type="button" disabled={pending} onClick={() => save(columnKeys)}>Xuất tất cả</button>
        <button type="button" disabled={pending} onClick={() => { setChosen(columnKeys); dialog.current?.showModal(); }}>Chọn trường để export</button>
        <Link href={SHIFT_PLAN_EXPORTS_PATH}>Lịch sử export Phân ca làm việc</Link>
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
    {started && <ExportProgressDialog href={SHIFT_PLAN_EXPORTS_PATH} message="Quá trình xuất dữ liệu đang thực hiện. Tải file ở Lịch sử export khi hoàn thành." close={() => setStarted(false)} />}
  </>;
}
