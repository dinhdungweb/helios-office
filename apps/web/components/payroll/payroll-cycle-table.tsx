"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { IconButton, ResponsiveTable } from "@/components/ui/primitives";
import { CaretDown, DotsThree, Eye, FormTemplate, ListBullets, Lock, Paperclip, PencilSimple, Users } from "@/lib/icons";
import { payrollCycleDetailUrl, payrollCycleEditUrl, payrollCycleStatusLabels, type PayrollCycleListUrl, type PayrollCycleSummary } from "@/lib/payroll-cycle";
import { payrollTemplatePath } from "@/lib/payroll-template";
import type { ListColumn } from "./payroll-list-controls";
import { PayrollCycleCheckbox } from "./payroll-cycle-selection";
import { PayrollCycleMutation } from "./payroll-cycle-mutation";
import { PayrollCycleMembers } from "./payroll-cycle-members";
import { PayrollRowMenu, usePayrollRowMenu } from "./payroll-row-menu";
import styles from "./payroll-list.module.css";

const dateFields = { day: "2-digit", month: "2-digit", year: "numeric" } as const;
const periodDate = new Intl.DateTimeFormat("vi-VN", { ...dateFields, timeZone: "UTC" });
const createdDate = new Intl.DateTimeFormat("vi-VN", { ...dateFields, timeZone: "Asia/Ho_Chi_Minh" });

function displayTotal(amount: string, currency: string) {
  const [whole, fraction] = amount.split(".");
  const value = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (fraction ? `.${fraction}` : "");
  return currency === "VND" ? value : `${value} ${currency}`;
}

export function PayrollCycleTable({ rows, canManage, columns, baseUrl, activeId }: {
  rows: PayrollCycleSummary[]; canManage: boolean; columns: readonly ListColumn[]; baseUrl: PayrollCycleListUrl; activeId?: string;
}) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [change, setChange] = useState<{ id: string; name: string; operation: "lock" | "unlock" } | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const rowMenu = usePayrollRowMenu<PayrollCycleSummary>();
  const months = new Map<string, PayrollCycleSummary[]>();
  for (const row of rows) {
    const month = row.periodStart.slice(0, 7);
    const group = months.get(month);
    if (group) group.push(row);
    else months.set(month, [row]);
  }

  const detail = (row: PayrollCycleSummary, tab?: string) => payrollCycleDetailUrl(baseUrl, row.id, tab);
  function mutate(operation: "lock" | "unlock") {
    if (!rowMenu.menu) return;
    const { id, name } = rowMenu.menu.row;
    rowMenu.close();
    setChange({ id, name, operation });
  }

  return (
    <>
      <ResponsiveTable label="Danh sách bảng lương">
        <table className={`${styles.table} ${styles.cycleTable}`}>
          <thead><tr>
            <th scope="col" className={styles.selection}><PayrollCycleCheckbox label="Chọn tất cả kỳ trên trang" /></th>
            {columns.map(({ id, label }) => <th key={id} data-column={id} scope="col">{label}</th>)}
            <th scope="col" className={styles.rowActions}><span className="sr-only">Thao tác</span></th>
          </tr></thead>
          {[...months].map(([month, group]) => {
            const [year, monthNumber] = month.split("-");
            const isOpen = !collapsed.includes(month);
            return (
              <tbody key={month}>
                <tr className={styles.month}>
                  <td className={styles.selection}><PayrollCycleCheckbox label={`Chọn các kỳ tháng ${monthNumber}/${year}`} ids={group.map(({ id }) => id)} /></td>
                  <th scope="rowgroup" colSpan={columns.length + 1}>
                    <button type="button" aria-expanded={isOpen} onClick={() => {
                      setCollapsed((items) => isOpen ? [...items, month] : items.filter((item) => item !== month));
                    }}>
                      Tháng {monthNumber}/{year} ({group.length}) <CaretDown size={14} aria-hidden="true" />
                    </button>
                  </th>
                </tr>
                {isOpen && group.map((cycle) => {
                  const pinned = cycle.pinnedTemplate;
                  const pinnedLabel = pinned ? `${pinned.template.code} · Bản ${cycle.templateVersion}` :
                    cycle.importedKind ? (cycle.importedKind === "primary" ? "Chính" : "Phụ") : "Chưa gắn mẫu";
                  const progress = cycle.calculationProgress;
                  const cells: Record<string, ReactNode> = {
                    creator: cycle.createdBy ? <span className={styles.creatorBadge} title={cycle.createdBy}>
                      <span aria-hidden="true">{cycle.createdBy.trim().slice(0, 1).toLocaleUpperCase("vi")}</span>
                      <span className="sr-only">{cycle.createdBy}</span>
                    </span> : "—",
                    progress: progress == null ? <span title="Chưa ghi nhận tiến độ">—</span> :
                      <span className={progress === 100 ? styles.complete : undefined}>{progress}%</span>,
                    status: <span className={styles.status}>{payrollCycleStatusLabels[cycle.status]}</span>,
                    departments: cycle.applicationDepartments ? <span className={styles.ellipsis} title={cycle.applicationDepartments}>{cycle.applicationDepartments}</span> : "—",
                    positions: cycle.applicationPositions ? <span className={styles.ellipsis} title={cycle.applicationPositions}>{cycle.applicationPositions}</span> : "—",
                    employees: cycle.employeeCount ?? cycle._count?.items ?? "—",
                    total: cycle.totals?.length ? cycle.totals.map(({ amount, currency }) => displayTotal(amount, currency)).join(" · ") : <span title="Chưa có kết quả lương">—</span>,
                    created: cycle.createdAt ? createdDate.format(new Date(cycle.createdAt)) : "—",
                    keyword: cycle.configurationKeyword ?? cycle.importedKeyword ?? cycle.pinnedTemplate?.template.code ?? "—",
                    template: pinned && canManage ? <Link href={`${payrollTemplatePath}?id=${cycle.templateId}&version=${cycle.templateVersion}`}>{pinnedLabel}</Link> : pinnedLabel,
                    period: `${periodDate.format(new Date(cycle.periodStart))} – ${periodDate.format(new Date(cycle.periodEnd))}`
                  };
                  return (
                    <tr key={cycle.id} data-current={activeId === cycle.id || undefined}
                      onContextMenu={(event) => rowMenu.open(event, cycle, true)}
                      onDoubleClick={(event) => {
                        const target = event.target as HTMLElement;
                        if (!target.closest("button, input") && (!target.closest("a") || target.closest(`.${styles.rowLink}`))) {
                          router.push(detail(cycle), { scroll: false });
                        }
                      }}>
                      <td className={styles.selection}><PayrollCycleCheckbox label={`Chọn ${cycle.name}`} ids={[cycle.id]} /></td>
                      {columns.map(({ id }) => id === "name" ? (
                        <th scope="row" key={id} data-column={id}><Link className={styles.rowLink} href={detail(cycle)} scroll={false} prefetch={false}
                          onClick={(event) => {
                            if (event.detail && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) event.preventDefault();
                          }}>{cycle.name}</Link></th>
                      ) : <td key={id} data-column={id}>{cells[id]}</td>)}
                      <td className={styles.rowActions}>
                        <IconButton label={`Thao tác cho ${cycle.name}`} onClick={(event) => rowMenu.open(event, cycle, false)}>
                          <DotsThree size={18} aria-hidden="true" />
                        </IconButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </ResponsiveTable>
      {rowMenu.menu && <PayrollRowMenu controller={rowMenu} label="Thao tác bảng lương">
        <Link href={detail(rowMenu.menu.row)} onClick={rowMenu.close} scroll={false} prefetch={false}><Eye size={16} />Chi tiết</Link>
        {canManage && rowMenu.menu.row.status === "draft" && <>
          <button type="button" onClick={() => { setAdding(rowMenu.menu?.row.id ?? null); rowMenu.close(); }}>
            <Users size={16} aria-hidden="true" />Thêm người
          </button>
          <button type="button" onClick={() => mutate("lock")}><Lock size={16} aria-hidden="true" />Chốt</button>
          <Link href={payrollCycleEditUrl(rowMenu.menu.row.id, baseUrl) as Route} prefetch={false} onClick={rowMenu.close}>
            <PencilSimple size={16} aria-hidden="true" />Sửa
          </Link>
        </>}
        {canManage && rowMenu.menu.row.status === "locked" && <button type="button" onClick={() => mutate("unlock")}>
          <Lock size={16} aria-hidden="true" />Bỏ chốt
        </button>}
        <Link href={detail(rowMenu.menu.row, "formula")} onClick={rowMenu.close} scroll={false} prefetch={false}><FormTemplate size={16} />Chi tiết công thức</Link>
        <Link href={detail(rowMenu.menu.row, "summary")} onClick={rowMenu.close} scroll={false} prefetch={false}><ListBullets size={16} />Tổng hợp lương</Link>
        {canManage && <Link href={detail(rowMenu.menu.row, "attachments")} onClick={rowMenu.close} scroll={false} prefetch={false}>
          <Paperclip size={16} aria-hidden="true" />Thêm tài liệu
        </Link>}
      </PayrollRowMenu>}
      {change && <PayrollCycleMutation change={change} onClose={() => setChange(null)} />}
      {adding && <PayrollCycleMembers id={adding} onClose={() => setAdding(null)} />}
    </>
  );
}
