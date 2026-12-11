"use client";
import {payrollAttendanceSourceNotice} from "@/lib/payroll-cycle";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { ArrowSquareOut, Export, List, Pin, Users, X } from "@/lib/icons";
import { payrollCycleDetailUrl, payrollCyclePath, payrollDetailTabs, type PayrollCycleApproval, type PayrollCycleListUrl, type PayrollCycleSummary } from "@/lib/payroll-cycle";
import { PayrollCycleDirectAttachment } from "./payroll-cycle-attachments";
import { usePayrollCycleDisplay } from "./payroll-cycle-display";
import { PayrollCycleMembers } from "./payroll-cycle-members";
import { PayrollCycleToolbarMenus } from "./payroll-cycle-toolbar-menus";
import { PayrollCycleMutationAction } from "./payroll-cycle-mutation";
import { PayrollCalculationStatus } from "./payroll-calculation-status";
import styles from "./payroll-detail.module.css";

type Props = {
  id: string;
  name: string;
  status: PayrollCycleSummary["status"];
  source?: "manual" | "attendance";
  attendanceTemplate?:PayrollCycleSummary["attendanceTemplate"];
  active: string;
  currentTab: string;
  baseUrl: PayrollCycleListUrl;
  mode: "full" | "slide" | "split";
  canExport: boolean;
  hasTemplate: boolean;
  hasPiecework: boolean;
  showPayslip: boolean;
  approval: PayrollCycleApproval | null;
  children: ReactNode;
};

export function PayrollCycleWorkspace({ id, name, source, attendanceTemplate, status, active, currentTab, baseUrl, mode, canExport, hasTemplate, hasPiecework, showPayslip, approval, children }: Props) {
  const display = usePayrollCycleDisplay();
  const [compact, setCompact] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const attachmentInput = useRef<HTMLInputElement>(null);
  const query = new URLSearchParams(baseUrl.split("?")[1]);
  query.set("view", "full");
  const fullUrl = payrollCycleDetailUrl(`${payrollCyclePath}?${query}`, id, currentTab);
  const canSubmit = approval?.required && (status === "locked" || (!approval.requestId && (status === "reviewing" || status === "approved")));

  async function download() {
    if (exporting) return;
    setExporting(true);
    setError("");
    try {
      const response = await fetch(`/api/payroll/cycles/${encodeURIComponent(id)}/export`, { cache: "no-store" });
      if (!response.ok) {
        setError(response.status === 401 ? "Phiên đăng nhập đã hết hạn." :
          response.status === 403 ? "Cần quyền quản lý lương và xác thực bảo mật để xuất bảng lương." :
            "Không tải được file bảng lương. Vui lòng thử lại.");
        return;
      }
      const fileName = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "bang-luong.xlsx";
      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = fileName;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      setError("Không tải được file bảng lương. Vui lòng thử lại.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className={`${styles.cycleDetail}${mode === "slide" ? ` ${styles.overlay}` : ""}`}
      aria-label="Chi tiết bảng lương" data-compact={compact || undefined} data-pin-employees={pinned || undefined}>
      <div className={styles.detailBar}>
        <nav className={styles.detailTabs} aria-label="Chi tiết bảng lương">{display.tabs.map((tab) => (
          <Link key={tab} href={payrollCycleDetailUrl(baseUrl, id, tab)} scroll={false} prefetch={false}
            className={tab === active ? styles.currentTab : undefined} aria-current={tab === active ? "page" : undefined}>
            {payrollDetailTabs.find(({ value }) => value === tab)?.name}
          </Link>
        ))}{hasPiecework && <Link href={payrollCycleDetailUrl(baseUrl, id, "piecework")} scroll={false} prefetch={false}
          className={active === "piecework" ? styles.currentTab : undefined} aria-current={active === "piecework" ? "page" : undefined}>Sản lượng</Link>}{active === "approval" && <Link href={payrollCycleDetailUrl(baseUrl, id, "approval")} scroll={false} prefetch={false}
          className={active === "approval" ? styles.currentTab : undefined} aria-current={active === "approval" ? "page" : undefined}>
          Quy trình duyệt
        </Link>}</nav>
        <div className={styles.detailActions} role="group" aria-label="Thao tác bảng lương">
          {canExport && canSubmit && <PayrollCycleMutationAction
            change={{ operation: "submit", id, name }}>Trình duyệt</PayrollCycleMutationAction>}
          {canExport && approval && !canSubmit && (status === "approved" || (status === "locked" && !approval.required)) && <PayrollCycleMutationAction
            change={{ operation: "publish", id, name }}>Công bố</PayrollCycleMutationAction>}
          {canExport && approval && status === "published" && showPayslip && !approval.payslipNotice && <PayrollCycleMutationAction
            change={{ operation: "send-payslips", id, name }}>Gửi phiếu lương</PayrollCycleMutationAction>}
          {mode !== "full" && <Link href={fullUrl} prefetch={false} title="Mở chi tiết toàn trang"><ArrowSquareOut size={16} aria-hidden="true" /> Chi tiết</Link>}
          <PayrollCycleToolbarMenus id={id} name={name} status={status} canManage={canExport} hasTemplate={hasTemplate}
            approvalUrl={approval?.required ? payrollCycleDetailUrl(baseUrl, id, "approval") : undefined}
            baseUrl={baseUrl} detailUrl={payrollCycleDetailUrl(baseUrl, id, currentTab)} display={display} onUpload={() => {
            const input = attachmentInput.current;
            if (!input || input.disabled) return;
            input.value = "";
            input.click();
          }}>
            {canExport && <button type="button" onClick={() => void download()} disabled={exporting}>
              <Export size={16} aria-hidden="true" /> {exporting ? "Đang xuất…" : "Export"}
            </button>}
            {<>
              <button type="button" aria-pressed={compact} onClick={() => setCompact((value) => !value)}>
                <List size={16} aria-hidden="true" /> Mật độ
              </button>
              <button type="button" aria-pressed={pinned} onClick={() => setPinned((value) => !value)}>
                <Pin size={16} aria-hidden="true" /> Ghim nhân sự
              </button>
            </>}
            {canExport && status === "draft" && <button type="button" onClick={() => setAdding(true)}>
              <Users size={16} aria-hidden="true" /> Thêm người
            </button>}
          </PayrollCycleToolbarMenus>
          {mode !== "full" && <Link className={styles.iconAction} href={baseUrl} scroll={false} aria-label="Đóng chi tiết bảng lương"><X size={19} /></Link>}
        </div>
      </div>
      {canExport && hasTemplate && <PayrollCalculationStatus cycleId={id} />}
      <div className={styles.cycleBody}>
        {active === "items" && source === "attendance" && <p className={styles.cycleNotice}>{payrollAttendanceSourceNotice(attendanceTemplate)}</p>}
        {error && <p className={styles.actionError} role="alert">{error}</p>}
        {canExport && <PayrollCycleDirectAttachment id={id} inputRef={attachmentInput} />}
        {children}
      </div>
      {adding && <PayrollCycleMembers id={id} onClose={() => setAdding(false)} />}
    </section>
  );
}
