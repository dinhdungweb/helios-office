"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { IconButton, ResponsiveTable } from "@/components/ui/primitives";
import { DotsThree } from "@/lib/icons";
import type { PayrollTemplateSummary } from "@/lib/payroll-template";
import { PayrollCycleCreate } from "./payroll-cycle-create";
import { payrollRecordUrl, type ListColumn, type PayrollListUrl } from "./payroll-list-controls";
import { PayrollActiveStatus, PayrollCreator } from "./payroll-cells";
import { PayrollCycleCheckbox } from "./payroll-cycle-selection";
import { PayrollRecordRowMenu } from "./payroll-record-row-menu";
import { usePayrollRowMenu } from "./payroll-row-menu";
import styles from "./payroll-list.module.css";

const updatedDate = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });

export function PayrollTemplateTable({ rows, columns, currentYear, listUrl, activeId, rowActions }: {
  rows: PayrollTemplateSummary[]; columns: readonly ListColumn[]; currentYear: number; listUrl: PayrollListUrl; activeId?: string; rowActions?: unknown;
}) {
  const router = useRouter();
  const rowMenu = usePayrollRowMenu<PayrollTemplateSummary>();
  const [creating, setCreating] = useState<PayrollTemplateSummary | null>(null);

  return (
    <>
      <ResponsiveTable label="Danh sách loại bảng lương">
        <table className={`${styles.table} ${styles.templateTable} ${styles.selectable}`}>
          <thead><tr>
            <th scope="col" className={styles.selection}><PayrollCycleCheckbox label="Chọn tất cả loại bảng lương trên trang" /></th>
            {columns.map(({ id, label }) => <th key={id} data-column={id} scope="col">{label}</th>)}<th scope="col"><span className="sr-only">Thao tác</span></th></tr></thead>
          <tbody>
            {rows.map((row) => {
              const cells: Record<string, ReactNode> = {
                creator: <PayrollCreator name={row.createdBy} />,
                code: row.code,
                keyword: row.configuration?.keyword || "--",
                departments: row.configuration?.source === "attendance" ? row.departmentNames?.join(", ") || "Tất cả" : "--",
                positions: row.configuration?.source === "attendance" ? row.positionNames?.join(", ") || "Tất cả" : "--",
                managers: row.managerNames?.join(", ") || "--", followers: row.followerNames?.join(", ") || "--",
                version: row.currentVersion,
                status: <PayrollActiveStatus active={!row.archivedAt} />,
                updated: updatedDate.format(new Date(row.updatedAt))
              };
              const href = payrollRecordUrl(listUrl, row.id);
              return (
                <tr key={row.id} data-current={row.id === activeId || undefined} onContextMenu={(event) => rowMenu.open(event, row, true)}
                  onDoubleClick={(event) => {
                    if (!(event.target as HTMLElement).closest("a, button, input")) router.push(href, { scroll: false });
                  }}>
                  <td className={styles.selection}><PayrollCycleCheckbox label={`Chọn ${row.name}`} ids={[row.id]} /></td>
                  {columns.map(({ id }) => id === "name" ? (
                    <th key={id} scope="row" data-column={id}><Link className={styles.rowLink} href={href} scroll={false}>{row.name}</Link></th>
                  ) : <td key={id} data-column={id}>{cells[id]}</td>)}
                  <td className={styles.rowActions}>
                    <IconButton label={`Thao tác cho ${row.name}`} onClick={(event) => rowMenu.open(event, row, false)}>
                      <DotsThree size={18} aria-hidden="true" />
                    </IconButton>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ResponsiveTable>
      <PayrollRecordRowMenu kind="templates" controller={rowMenu} active={(row) => !row.archivedAt} preference={rowActions} onCreate={setCreating} />
      {creating && <PayrollCycleCreate template={creating} currentYear={currentYear}
        onClose={() => { setCreating(null); rowMenu.anchor.current?.focus(); }} />}
    </>
  );
}
