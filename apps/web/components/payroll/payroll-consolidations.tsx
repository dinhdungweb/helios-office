"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { Button, EmptyState, FormField, FormInput, ModalDialog, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { Plus } from "@/lib/icons";
import { formatPayrollAmount, payrollCycleDetailUrl, payrollCyclePath } from "@/lib/payroll-cycle";
import { payrollConsolidationsPath, type ConsolidationDetail, type ConsolidationScreen } from "@/lib/payroll-reporting";
import { createPayrollConsolidation } from "@/lib/payroll-template-actions";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import catalog from "./payroll-settings-catalog.module.css";
import detail from "./payroll-detail.module.css";
import styles from "./payroll-list.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

const monthLabel = (month: string) => month.split("-").reverse().join("/");
const reportUrl = (id: string) => `${payrollConsolidationsPath}?id=${encodeURIComponent(id)}` as const;

export function PayrollConsolidations({ data }: { data: ConsolidationScreen }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const months = [...new Set(data.cycles.map(({ month }) => month))].filter((month) => data.cycles.filter((cycle) => cycle.month === month).length >= 2);
  const [name, setName] = useState("");
  const [month, setMonth] = useState("");
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);
  const [busy, run] = useTransition();

  function open() {
    setMonth(months[0] ?? "");
    setName("");
    setChosen({});
    setError("");
    setVerification(null);
    dialog.current?.showModal();
  }

  function submit() {
    const sources = Object.entries(chosen).map(([cycleId, companyId]) => ({ cycleId, companyId }));
    if (busy || verification) return;
    if (!month || !name.trim() || sources.some(({ companyId }) => !companyId) || new Set(sources.map(({ companyId }) => companyId)).size < 2) {
      setError("Nhập tên và chọn kỳ nguồn của ít nhất hai công ty trong cùng tháng.");
      return;
    }
    setError("");
    run(async () => {
      const result = await createPayrollConsolidation({ name: name.trim(), month, sources });
      if (!result.ok) {
        setError(result.error);
        setVerification(result.verification ?? null);
        return;
      }
      dialog.current?.close();
      router.push(reportUrl(result.data.id));
    });
  }

  return <main className={`${styles.workspace} ${styles.cycleList}`}>
    <div className={styles.tabs}><span className={styles.listTab} aria-current="page">Tất cả ({data.reports.length})</span></div>
    <div className={styles.toolbar}>
      <span>{data.reports.length} bản ghi</span>
      <ToolbarMenu className={styles.actions}><button type="button" className={styles.toolbarButton} onClick={open}><Plus size={16} /> Tạo bảng tổng hợp</button></ToolbarMenu>
    </div>
    <div className={styles.tableArea}>
      {data.reports.length ? <ResponsiveTable label="Danh sách bảng lương tổng hợp">
        <table className={styles.table}>
          <thead><tr><th>Tên bảng lương</th><th>Kỳ lương</th><th>Số kỳ nguồn</th><th>Trạng thái</th></tr></thead>
          <tbody>{data.reports.map((report) => <tr key={report.id}>
            <td><Link href={reportUrl(report.id)}>{report.name}</Link></td><td>{monthLabel(report.month)}</td>
            <td>{report.sources.length}</td><td>Đã tổng hợp</td>
          </tr>)}</tbody>
        </table>
      </ResponsiveTable> : <EmptyState title="Chưa có bảng lương tổng hợp" />}
    </div>
    <ModalDialog ref={dialog} title="Tạo bảng lương tổng hợp" className={catalog.ruleDialog}
      onCloseRequest={() => { if (!busy) dialog.current?.close(); }} onCancel={(event) => { if (busy) event.preventDefault(); }}>
      {verification && <div className={catalog.catalogForm}><TwoFactorPanel mode="login" status={verification}
        onDone={() => { setVerification(null); setError(""); }} /></div>}
      <form className={catalog.catalogForm} hidden={Boolean(verification)} onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <FormField label="Tên bảng lương"><FormInput required maxLength={160} value={name} onChange={(event) => setName(event.target.value)} /></FormField>
        <FormField label="Kỳ lương"><FormSelect floating required ariaLabel="Kỳ lương" menuLabel="Kỳ lương" placeholder="Chọn tháng"
          value={month} options={months.map((value) => ({ value, label: monthLabel(value) }))}
          onValueChange={(value) => { setMonth(value); setChosen({}); }} /></FormField>
        {data.companies.length < 2 || !month ? <p>Cần ít nhất hai công ty trong sơ đồ tổ chức và hai kỳ nguồn đã duyệt hoặc công bố cùng tháng.</p>
          : <ResponsiveTable label="Chọn kỳ lương nguồn">
            <table className={`${catalog.catalogTable} ${catalog.sourceTable}`}>
              <thead><tr><th>Kỳ lương nguồn</th><th>Công ty</th></tr></thead>
              <tbody>{data.cycles.filter((cycle) => cycle.month === month).map(({ id, name: cycleName }) => <tr key={id}>
                <td><FormCheckbox label={cycleName} checked={Object.hasOwn(chosen, id)}
                  disabled={!Object.hasOwn(chosen, id) && Object.keys(chosen).length >= 25}
                  onChange={(event) => {
                    const next = { ...chosen };
                    if (event.target.checked) next[id] = "";
                    else delete next[id];
                    setChosen(next);
                  }} /></td>
                <td><FormSelect floating ariaLabel={`Công ty của ${cycleName}`} menuLabel="Công ty" placeholder="Chọn công ty"
                  disabled={!Object.hasOwn(chosen, id)} value={chosen[id] ?? ""}
                  options={data.companies.map(({ id, name }) => ({ value: id, label: name }))}
                  onValueChange={(companyId) => setChosen({ ...chosen, [id]: companyId })} /></td>
              </tr>)}</tbody>
            </table>
          </ResponsiveTable>}
        {error && <p className={detail.actionError} role="alert">{error}</p>}
        <ToolbarActions><Button disabled={busy} onClick={() => dialog.current?.close()}>Hủy bỏ</Button>
          <Button type="submit" variant="primary" isLoading={busy} disabled={!month || data.companies.length < 2}>Tổng hợp</Button></ToolbarActions>
      </form>
    </ModalDialog>
  </main>;
}

export function PayrollConsolidationDetail({ report }: { report: ConsolidationDetail }) {
  return <main className={`${styles.workspace} ${styles.cycleList}`}>
    <div className={styles.toolbar}>
      <Link className={styles.toolbarButton} href={payrollConsolidationsPath}>Danh sách bảng lương tổng hợp</Link>
      <span>Đã tổng hợp</span><span>Tháng {monthLabel(report.month)}</span><span>{report.employeeCount} nhân sự</span>
    </div>
    <div className={styles.tableArea}>
      <ResponsiveTable label="Tổng hợp theo công ty và tiền tệ"><table className={styles.table}>
        <thead><tr><th>Công ty</th><th>Nhân sự</th><th>Tổng thu nhập</th><th>Thực lĩnh</th><th>Tiền tệ</th></tr></thead>
        <tbody>{report.totals.map((row) => <tr key={`${row.companyId}:${row.currency}`}><th scope="row">{row.companyName}</th>
          <td>{row.count}</td><td>{formatPayrollAmount(row.gross)}</td><td>{formatPayrollAmount(row.net)}</td><td>{row.currency}</td></tr>)}</tbody>
      </table></ResponsiveTable>
    </div>
    <div className={styles.tableArea}>
      <ResponsiveTable label="Chi tiết theo nhân sự và kỳ nguồn"><table className={styles.table}>
        <thead><tr><th>Mã nhân sự</th><th>Họ tên</th><th>Công ty</th><th>Kỳ nguồn</th><th>Tổng thu nhập</th><th>Thực lĩnh</th><th>Tiền tệ</th></tr></thead>
        <tbody>{report.rows.map((row) => <tr key={row.id}><td>{row.code}</td><td>{row.name}</td><td>{row.companyName}</td>
          <td><Link href={payrollCycleDetailUrl(payrollCyclePath, row.cycleId)}>{row.cycleName}</Link></td>
          <td>{formatPayrollAmount(row.gross)}</td><td>{formatPayrollAmount(row.net)}</td><td>{row.currency}</td></tr>)}</tbody>
      </table></ResponsiveTable>
    </div>
  </main>;
}
