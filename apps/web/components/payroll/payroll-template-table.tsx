"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconButton, ResponsiveTable } from "@/components/ui/primitives";
import { DotsThree, Eye, PencilSimple, Plus } from "@/lib/icons";
import { payrollTemplatePath, type PayrollTemplateSummary } from "@/lib/payroll-template";
import { PayrollCycleCreate } from "./payroll-cycle-create";
import type { ListColumn } from "./payroll-list-controls";
import { PayrollRowMenu, usePayrollRowMenu } from "./payroll-row-menu";
import styles from "./payroll-list.module.css";

const updatedDate = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });
const detailUrl = (row: PayrollTemplateSummary) => `${payrollTemplatePath}?id=${row.id}` as const;

export function PayrollTemplateTable({ rows, columns, currentYear }: {
  rows: PayrollTemplateSummary[]; columns: readonly ListColumn[]; currentYear: number;
}) {
  const router = useRouter();
  const rowMenu = usePayrollRowMenu<PayrollTemplateSummary>();
  const [creating, setCreating] = useState<PayrollTemplateSummary | null>(null);

  return (
    <>
      <ResponsiveTable label="Danh sách mẫu bảng lương">
        <table className={`${styles.table} ${styles.templateTable}`}>
          <thead><tr>{columns.map(({ id, label }) => <th key={id} data-column={id} scope="col">{label}</th>)}<th scope="col"><span className="sr-only">Thao tác</span></th></tr></thead>
          <tbody>
            {rows.map((row) => {
              const cells: Record<string, string | number> = {
                creator: row.createdBy ?? "—",
                code: row.code,
                keyword: row.configuration?.keyword ?? "—",
                departments: row.configuration?.source === "attendance" ? row.departmentNames?.join(", ") || "Tất cả" : "—",
                positions: row.configuration?.source === "attendance" ? row.positionNames?.join(", ") || "Tất cả" : "—",
                managers: row.managerNames?.join(", ") || "—", followers: row.followerNames?.join(", ") || "—",
                version: row.currentVersion,
                status: row.archivedAt ? "Ngừng sử dụng" : "Đang sử dụng",
                updated: updatedDate.format(new Date(row.updatedAt))
              };
              const href = detailUrl(row);
              return (
                <tr key={row.id} onContextMenu={(event) => rowMenu.open(event, row, true)}
                  onDoubleClick={(event) => {
                    if (!(event.target as HTMLElement).closest("a, button")) router.push(href);
                  }}>
                  {columns.map(({ id }) => id === "name" ? (
                    <th key={id} scope="row" data-column={id}><Link className={styles.rowLink} href={href}>{row.name}</Link></th>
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
      {rowMenu.menu && <PayrollRowMenu controller={rowMenu} label="Thao tác mẫu bảng lương">
        {!rowMenu.menu.row.archivedAt && (
          <>
            <button type="button" onClick={() => {
              setCreating(rowMenu.menu?.row ?? null);
              rowMenu.close();
            }}><Plus size={16} aria-hidden="true" />Tạo bảng lương</button>
            <Link href={`${detailUrl(rowMenu.menu.row)}&mode=edit`} onClick={rowMenu.close}><PencilSimple size={16} aria-hidden="true" />Sửa</Link>
          </>
        )}
        <Link href={detailUrl(rowMenu.menu.row)} onClick={rowMenu.close}><Eye size={16} aria-hidden="true" />Chi tiết</Link>
      </PayrollRowMenu>}
      {creating && <PayrollCycleCreate template={creating} currentYear={currentYear}
        onClose={() => { setCreating(null); rowMenu.anchor.current?.focus(); }} />}
    </>
  );
}
