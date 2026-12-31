"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { FormSelect } from "@/components/ui/form-controls";
import { Button, EmptyState, FormField, FormInput, ResponsiveTable } from "@/components/ui/primitives";
import { Export, FormTemplate, FunnelSimple } from "@/lib/icons";
import { payrollTaxAmount, payrollTaxColumns, payrollTaxFilterQuery, payrollTaxPath, type PayrollTaxFilter, type PayrollTaxReport } from "@/lib/payroll-tax";
import list from "./payroll-list.module.css";
import styles from "./payroll-tax.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

const views = [{ value: "year", label: "Năm" }, { value: "quarter", label: "Quý" }, { value: "month", label: "Tháng" }] as const;
const monthOptions = Array.from({ length: 12 }, (_, index) => ({ value: String(index + 1), label: `Tháng ${index + 1}` }));
const quarterOptions = Array.from({ length: 4 }, (_, index) => ({ value: String(index + 1), label: `Quý ${index + 1}` }));

export function PayrollTax({ report, term }: { report: PayrollTaxReport; term: string }) {
  const router = useRouter();
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const current: PayrollTaxFilter = { view: report.view, year: report.year, quarter: String(report.quarter), company: report.companyId, q: term,
    months: report.view === "month" ? report.months.map(String) : [String(new Date().getMonth() + 1)] };
  const [filter, setFilter] = useState(current);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, load] = useTransition();
  const [exporting, runExport] = useTransition();
  const columns = payrollTaxColumns(report.view);
  const cells = columns.flatMap((entry) => "columns" in entry ? entry.columns : [entry]);
  const change = (patch: Partial<PayrollTaxFilter>) => setFilter((value) => ({ ...value, ...patch }));

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!panel.current?.contains(event.target as Node)) setOpen(false);
    }
    window.addEventListener("pointerdown", dismiss);
    return () => window.removeEventListener("pointerdown", dismiss);
  }, [open]);

  function toggle() {
    setFilter(current);
    setError("");
    setOpen(!open);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (filter.view === "month" && !filter.months.length) { setError("Tháng chưa nhập"); return; }
    if (filter.view === "quarter" && !filter.quarter) { setError("Quý chưa nhập"); return; }
    if (!/^20\d{2}$/.test(filter.year)) { setError("Năm không hợp lệ"); return; }
    setOpen(false);
    load(() => router.push(`${payrollTaxPath}?${payrollTaxFilterQuery(filter)}` as Route));
  }

  function download(kind: "export" | "form") {
    setError("");
    const failed = kind === "form" ? "Không tạo được tờ khai thuế TNCN." : "Không xuất được bảng thuế TNCN.";
    runExport(async () => {
      try {
        const response = await fetch(`/api/payroll/tax/${kind}?${payrollTaxFilterQuery(current)}`);
        if (!response.ok) {
          setError(response.status === 403 ? "Cần quyền quản lý lương và xác thực bảo mật." : failed);
          return;
        }
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = url;
        link.download = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "thue-tncn.xlsx";
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch {
        setError(failed);
      }
    });
  }

  return <main className={`${list.workspace} ${list.cycleList}`} aria-busy={loading}>
    <div className={list.tabs}>
      <span className={list.listTab} aria-current="page">Chi tiết</span>
      <div className={list.actions}>
        {error && !open && <span role="alert">{error}</span>}
        <div className={styles.filter} ref={panel} onKeyDown={(event) => {
          if (event.key === "Escape" && open) { setOpen(false); trigger.current?.focus(); }
        }}>
          <button type="button" className={list.toolbarButton} ref={trigger} aria-expanded={open} aria-controls="payroll-tax-filter" onClick={toggle}><FunnelSimple size={15} aria-hidden="true" /> Tùy chỉnh</button>
          {open && <form className={styles.panel} id="payroll-tax-filter" aria-label="Tùy chỉnh" onSubmit={submit}>
            <strong>Tùy chỉnh</strong>
            <fieldset className={styles.views}>
              <legend>Xem theo</legend>
              {views.map(({ value, label }) => <label key={value}><input type="radio" name="tax-view" checked={filter.view === value} onChange={() => { setError(""); change({ view: value }); }} /> {label}</label>)}
            </fieldset>
            <div className={styles.period}>
              {filter.view === "month" && <div className={styles.field}><span>Tháng</span>
                <AssignmentMultiSelect label="Tháng" placeholder="Chọn tháng" plainList options={monthOptions} value={filter.months} onChange={(months) => change({ months })} /></div>}
              {filter.view === "quarter" && <FormField label="Quý"><FormSelect floating clearable ariaLabel="Quý" menuLabel="Quý" placeholder="Chọn quý" options={quarterOptions}
                value={filter.quarter} onValueChange={(quarter) => change({ quarter })} /></FormField>}
              <FormField label="Năm"><FormInput inputMode="numeric" maxLength={4} value={filter.year} onChange={(event) => change({ year: event.target.value })} /></FormField>
            </div>
            <FormField label="Công ty"><FormSelect floating clearable ariaLabel="Công ty" menuLabel="Công ty" placeholder="Chọn công ty"
              options={report.companies.map(({ id, name }) => ({ value: id, label: name }))} value={filter.company} onValueChange={(company) => change({ company })} /></FormField>
            <FormField label="Từ khóa"><FormInput placeholder="Tìm kiếm theo mã, tên" maxLength={120} value={filter.q} onChange={(event) => change({ q: event.target.value })} /></FormField>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <footer><Button type="submit" variant="primary">CẬP NHẬT</Button><Button onClick={() => { setOpen(false); trigger.current?.focus(); }}>HỦY BỎ</Button></footer>
          </form>}
        </div>
        <ToolbarMenu>
        <button type="button" className={list.toolbarButton} disabled={exporting || !report.rows.length} onClick={() => download("export")}><Export size={15} aria-hidden="true" /> {exporting ? "Đang xuất…" : "Export"}</button>
        <button type="button" className={list.toolbarButton} disabled={exporting} onClick={() => download("form")}><FormTemplate size={15} aria-hidden="true" /> Biểu mẫu</button>
        </ToolbarMenu>
      </div>
    </div>
    <div className={list.tableArea}>
      {report.rows.length ? <div className={styles.scroll}><ResponsiveTable label={`Thuế thu nhập cá nhân ${report.label}`}>
        <table className={styles.table}>
          <thead>
            <tr>{columns.map((entry) => "columns" in entry ? <th key={entry.label} scope="colgroup" colSpan={entry.columns.length}>{entry.label}</th>
              : <th key={entry.key} scope="col" rowSpan={2} data-column={entry.key}>{entry.label}</th>)}</tr>
            <tr>{columns.flatMap((entry) => "columns" in entry ? entry.columns.map(({ key, label }) => <th key={key} scope="col">{label}</th>) : [])}</tr>
          </thead>
          <tbody>{report.rows.map((row) => <tr key={row.id}>{cells.map(({ key, text }) => key === "name" ? <th key={key} scope="row" data-column={key}>{row.name}</th>
            : <td key={key} data-column={key} data-number={!text || undefined}>{text ? row[key] || "--" : payrollTaxAmount(row[key])}</td>)}</tr>)}</tbody>
        </table>
      </ResponsiveTable></div> : <EmptyState title="Không tìm thấy kết quả nào" />}
    </div>
  </main>;
}
