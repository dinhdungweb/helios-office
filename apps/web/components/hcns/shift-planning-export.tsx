"use client";

import { useState, useTransition } from "react";
import { useAttendanceToolsMenu } from "@/components/attendance/attendance-tools-menu";
import ui from "@/components/attendance/timesheet.module.css";
import { Export } from "@/lib/icons";
import { shiftPlanningExportAction } from "@/lib/shift-planning-export-actions";

export function PlanningExport({ kind, query, columnKeys = [] }: { kind: "plans" | "registrations"; query: string; columnKeys?: string[] }) {
  const { ref } = useAttendanceToolsMenu();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function save(all: boolean) {
    setError("");
    ref.current?.removeAttribute("open");
    startTransition(async () => {
      try {
        const result = await shiftPlanningExportAction(kind, query, columnKeys, all);
        if (!result.rows) { setError(result.error ?? "Chưa xuất được tệp."); return; }
        const { Workbook } = await import("exceljs");
        const workbook = new Workbook();
        const sheet = workbook.addWorksheet(result.sheetName);
        sheet.addRow(result.headers);
        result.rows.forEach((row) => sheet.addRow(row));
        sheet.getRow(1).font = { bold: true };
        const url = URL.createObjectURL(new Blob([await workbook.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = result.fileName;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 0);
      } catch {
        setError("Chưa xuất được tệp. Vui lòng thử lại.");
      }
    });
  }

  return <>
    <details ref={ref} className={ui.viewMenu}>
      <summary><Export size={15} aria-hidden="true" />{pending ? "Đang xuất…" : "Xuất Excel"}</summary>
      <div>
        <button type="button" disabled={pending} onClick={() => save(false)}>Xuất trang đang xem</button>
        <button type="button" disabled={pending} onClick={() => save(true)}>Xuất toàn bộ kết quả lọc</button>
      </div>
    </details>
    {error && <span role="alert">{error}</span>}
  </>;
}
