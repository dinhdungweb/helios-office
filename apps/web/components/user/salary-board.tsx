import { ToolbarMenu } from "@/components/ui/toolbar-menu";
import Link from "next/link";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { PayslipFeedback } from "@/components/payroll/payslip-feedback";
import { EmptyState, ErrorState } from "@/components/ui/primitives";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { canViewPayrollCycles, formatPayrollAmount, payrollCyclePath, payrollCycleStatusLabels } from "@/lib/payroll-cycle";
import { canManagePayroll, payrollTemplatePath } from "@/lib/payroll-template";
import { getMyPayslip, listMyPayslips } from "@/lib/payroll-template-actions";
import type { PayslipDetail } from "@/lib/payroll-settings";

const yearFormat = new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });
const dayFormat = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeZone: "UTC" });

function PayslipFields({ values }: { values: PayslipDetail["values"] }) {
  return <dl className="salary-detail-list">{values.map(({ key, label, value }) => (
    <div key={key}><dt>{label}</dt><dd>{value !== null && /^-?\d+(\.\d+)?$/.test(value) ? formatPayrollAmount(value) : value || "—"}</dd></div>
  ))}</dl>;
}

export async function SalaryBoard({ cycle, year }: { cycle?: string; year?: string } = {}) {
  const [session, list] = await Promise.all([getCurrentSessionUserOrSignOut(), listMyPayslips()]);
  const account = session?.account;
  if (!list.ok) return <main className="salary-board-page" aria-label="Phiếu lương của tôi">
    {list.verification ? <PayrollTemplateAccess status={list.verification} /> : <ErrorState title={list.error} />}
  </main>;

  const currentYear = yearFormat.format(new Date());
  const years = [...new Set([currentYear, ...list.data.map(({ periodStart }) => periodStart.slice(0, 4))])].sort().reverse();
  const activeYear = year && years.includes(year) ? year : currentYear;
  const shown = list.data.filter(({ periodStart }) => periodStart.startsWith(activeYear));
  const selected = cycle ?? shown[0]?.id;
  const detail = selected ? await getMyPayslip(selected) : undefined;
  const slip = detail?.ok ? detail.data : null;

  return (
    <main className="salary-board-page" aria-label="Phiếu lương của tôi">
      <header className="salary-board-toolbar">
        <div className="salary-board-tabs"><span className="is-active">Của bạn</span></div>
        <div className="toolbar-actions">
          <div className="salary-board-year">
            <form action="/user/payroll">
              <label className="sr-only" htmlFor="payslip-year">Chọn năm</label>
              <select id="payslip-year" className="salary-year-select" name="year" defaultValue={activeYear}>
                {years.map((value) => <option key={value}>{value}</option>)}
              </select>
              <button type="submit" className="secondary-button">Xem</button>
            </form>
          </div>
          <ToolbarMenu>
            {canManagePayroll(account) && <Link className="secondary-button" href={payrollTemplatePath}>Loại bảng lương</Link>}
            {canViewPayrollCycles(account) && <Link className="secondary-button" href={payrollCyclePath}>Kỳ lương</Link>}
          </ToolbarMenu>
        </div>
      </header>
      <section className="salary-board-layout">
        <section className="salary-year-panel" aria-labelledby="salary-year-title">
          <header><h2 id="salary-year-title">Lương thực nhận {activeYear}</h2></header>
          {shown.length ? <div className="salary-month-grid">{shown.map((row) => (
            <article className="salary-month-cell" key={row.id}>
              <h3>Tháng {Number(row.periodStart.slice(5, 7))}</h3>
              <Link className="salary-month-card" href={`/user/payroll?year=${activeYear}&cycle=${encodeURIComponent(row.id)}`}
                aria-current={row.id === selected ? "page" : undefined}>
                <span>{row.name}</span><strong>{formatPayrollAmount(row.net)} {row.currency}</strong>
                {row.status === "draft" && <span>Chưa chốt</span>}
              </Link>
            </article>
          ))}</div> : <EmptyState title="Chưa có phiếu lương để xem" />}
        </section>
        <aside className="salary-detail-panel" aria-labelledby="salary-detail-title">
          <header><h2 id="salary-detail-title">Chi tiết phiếu lương</h2></header>
          {detail && !detail.ok ? <ErrorState title={detail.error} /> : slip && (
            <div className="salary-detail-stack">
              <h3>{slip.name}</h3>
              <p>{dayFormat.format(new Date(slip.periodStart))} – {dayFormat.format(new Date(slip.periodEnd))}</p>
              <p>{payrollCycleStatusLabels[slip.status as keyof typeof payrollCycleStatusLabels] ?? slip.status}</p>
              <dl className="salary-detail-list">
                {slip.gross !== null && <div><dt>Tổng thu nhập</dt><dd>{formatPayrollAmount(slip.gross)} {slip.currency}</dd></div>}
                <div><dt>Thực lĩnh</dt><dd>{formatPayrollAmount(slip.net)} {slip.currency}</dd></div>
              </dl>
              <PayslipFields values={slip.values} />
              {slip.segments.map((values, index) => (
                <details key={index}><summary>Dòng {index + 1}</summary><PayslipFields values={values} /></details>
              ))}
              {slip.status !== "draft" && <PayslipFeedback key={slip.id} id={slip.id} own />}
            </div>
          )}
        </aside>
      </section>
    </main>
  );
}
