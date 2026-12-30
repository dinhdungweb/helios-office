import {payrollAttendanceSourceNotice} from "@/lib/payroll-cycle";
import Link from "next/link";
import { ErrorState } from "@/components/ui/primitives";
import { formatPayrollAmount, payrollCycleDetailUrl, payrollCycleStatusLabels, payrollDetailTabs, type PayrollCycleListUrl, type PayrollCycleSummary } from "@/lib/payroll-cycle";
import { getPayrollCycleApproval, getPayrollCycleAttachments, getPayrollCycleConfiguration, getPayrollCycleItems, getPayrollPiecework, getPayrollTemplate } from "@/lib/payroll-template-actions";
import { payrollFormulaErrors } from "@/lib/payroll-formula-errors";
import { payrollTemplatePath } from "@/lib/payroll-template";
import { PayrollFormulaColumns } from "./payroll-formula-columns";
import { PayrollPiecework } from "./payroll-piecework";
import { PayrollCycleWorkspace } from "./payroll-cycle-workspace";
import { PayrollFormulaErrors } from "./payroll-formula-errors";
import { PayrollCycleGrid } from "./payroll-cycle-grid";
import { PayrollCycleSummaryTable } from "./payroll-cycle-summary";
import { PayrollCycleDashboard } from "./payroll-cycle-dashboard";
import { PayrollCycleAttachments } from "./payroll-cycle-attachments";
import { PayrollTemplateAccess } from "./payroll-template-access";
import styles from "./payroll-detail.module.css";

const date = new Intl.DateTimeFormat("vi-VN", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });

const summaryGroups = [
  { key: "department", name: "Phòng ban", tab: "summary" },
  { key: "position", name: "Vị trí", tab: "summary-position" },
  { key: "jobTitle", name: "Chức vụ", tab: "summary-title" },
  { key: "businessUnit", name: "Khối nghiệp vụ", tab: "summary-unit" }
] as const;

type CycleDetailProps = {
  cycle: PayrollCycleSummary;
  canManage: boolean;
  baseUrl: PayrollCycleListUrl;
  tab: string | undefined;
  mode: "full" | "slide" | "split";
  history: PayrollCycleSummary[];
};

export async function PayrollCycleDetail({ cycle, canManage, baseUrl, tab, mode, history }: CycleDetailProps) {
  const group = summaryGroups.find((item) => item.tab === tab);
  const hasPiecework = canManage && cycle.usesPiecework === true;
  const active = tab === "piecework" && hasPiecework ? "piecework" : tab === "approval" ? "approval" : group ? "summary" : payrollDetailTabs.find(({ value }) => value === tab)?.value ?? "items";
  const formula = active === "formula";
  const [formulaResult, configurationResult, approvalResult] = await Promise.all([
    formula && canManage && cycle.templateId && cycle.templateVersion ? getPayrollTemplate(cycle.templateId, cycle.templateVersion) : null,
    formula && canManage ? getPayrollCycleConfiguration(cycle.id) : null,
    getPayrollCycleApproval(cycle.id)
  ]);
  const approval = approvalResult.ok ? approvalResult.data : null;
  const configuration = configurationResult?.ok ? configurationResult.data : null;
  const configuredColumns = new Map(configuration?.columns.map((column) => [column.key, column]));
  const people = (ids: string[] | undefined) => configuration?.people.filter(({ id }) => ids?.includes(id)).map(({ fullName }) => fullName).join(", ");
  const attachmentResult = active === "attachments" ? await getPayrollCycleAttachments(cycle.id) : null;
  const piecework = active === "piecework" ? await getPayrollPiecework(cycle.id) : null;
  const itemsResult = formula || active === "attachments" || active === "approval" || active === "piecework" ? null : await getPayrollCycleItems(cycle.id);
  const failure = [formulaResult, attachmentResult, itemsResult, piecework, active === "approval" ? approvalResult : null].find((result) => result?.ok === false);
  const data = itemsResult?.ok ? itemsResult.data : null;
  const rows = group ? data?.summaries[group.key] : undefined;

  return (
    <PayrollCycleWorkspace key={cycle.id} id={cycle.id} active={active} baseUrl={baseUrl} mode={mode} canExport={canManage}
      name={cycle.name} source={cycle.source} attendanceTemplate={cycle.attendanceTemplate} status={cycle.status} currentTab={group?.tab ?? active} hasTemplate={Boolean(cycle.pinnedTemplate)} hasPiecework={hasPiecework} showPayslip={cycle.showPayslip !== false} approval={approval}>
        {mode !== "full" && <div className={styles.cycleHeading}><h2>{cycle.name}</h2><span>{payrollCycleStatusLabels[cycle.status]}</span></div>}
        {canManage && data && <PayrollFormulaErrors errors={payrollFormulaErrors(data.items)} />}
        {failure?.ok === false ? (
          failure.verification ? <PayrollTemplateAccess status={failure.verification} /> : <ErrorState title={failure.error} />
        ) : active === "approval" ? (
          <section className={styles.panel}>
            <h2>Quy trình duyệt</h2>
            {approval?.request && approval.requestId ? <>
              <dl className={styles.definition}>
                <div><dt>Trạng thái bảng lương</dt><dd>{payrollCycleStatusLabels[cycle.status]}</dd></div>
                <div><dt>Quy trình</dt><dd>{approval.request.workflowVersion?.workflow.name} · Phiên bản {approval.request.workflowVersion?.version}</dd></div>
              </dl>
              {approval.request.needsAttention && <p role="status">Quy trình cần điều chỉnh người duyệt.</p>}
              <Link className="secondary-button" href={`/user/requests/detail?id=${encodeURIComponent(approval.requestId)}`}>Xem quy trình và các bước duyệt</Link>
            </> : <p>Kỳ lương chưa được gửi vào quy trình duyệt.</p>}
          </section>
        ) : formula ? (
          <div className={styles.stack}>
            <details open className={styles.panel}>
              <summary><h2>Thông tin chung</h2></summary>
              <dl className={styles.definition}>
                <div><dt>Tên bảng lương</dt><dd>{cycle.name}</dd></div>
                <div><dt>Loại bảng lương</dt><dd>{cycle.pinnedTemplate && canManage ? (
                  <Link href={`${payrollTemplatePath}?id=${cycle.templateId}&version=${cycle.templateVersion}`} title={`Phiên bản ${cycle.templateVersion}`}>{cycle.pinnedTemplate.name}</Link>
                ) : cycle.pinnedTemplate?.name ?? (cycle.importedKind ? (cycle.importedKind === "primary" ? "Chính" : "Phụ") : "Chưa gắn mẫu")}</dd></div>
                <div><dt>Từ khóa</dt><dd>{cycle.configurationKeyword ?? cycle.importedKeyword ?? cycle.pinnedTemplate?.template.code}</dd></div>
                <div><dt>Danh sách nhân sự lấy từ</dt><dd>{cycle.importedKind ? "Import Excel" : cycle.source === "attendance" ? "Lấy từ bảng chấm công" : "Cập nhật thủ công"}</dd></div>
                <div><dt>Phòng ban áp dụng</dt><dd>{cycle.applicationDepartments || "—"}</dd></div>
                <div><dt>Vị trí áp dụng</dt><dd>{cycle.applicationPositions || "—"}</dd></div>
                <div><dt>Nhân sự lấy từ bảng chấm công</dt><dd>{cycle.source === "attendance" ? cycle.attendanceTemplate?.name??"Bảng công toàn bộ công ty" : "—"}</dd></div>
                <div><dt>Người quản lý</dt><dd>{people(configuration?.managerIds) || "—"}</dd></div>
                <div><dt>Người theo dõi</dt><dd>{people(configuration?.followerIds) || "—"}</dd></div>
                <div><dt>Hiển thị phiếu lương</dt><dd>{cycle.showPayslip === false ? "Không" : "Có"}</dd></div>
                <div><dt>Quyền xem bảng lương</dt><dd>{configuration?.viewerDescriptions?.length ? configuration.viewerDescriptions.map((rule, index) => (
                  <div key={index}>{rule.names.join(", ")} — {({ all: "Xem tất cả", company: "Xem theo công ty", branch: "Xem theo chi nhánh", department: "Xem theo phòng ban" })[rule.scope]}</div>
                )) : "—"}</dd></div>
                <div><dt>Ngày chi lương</dt><dd>{configuration?.payDate ? date.format(new Date(configuration.payDate)) : "—"}</dd></div>
                <div><dt>Thời gian áp dụng</dt><dd>Tháng {cycle.periodStart.slice(0, 7).split("-").reverse().join("/")}</dd></div>
                <div><dt>Số nhân sự</dt><dd>{cycle.employeeCount ?? cycle._count?.items}</dd></div>
                <div><dt>Tổng tiền</dt><dd>{cycle.totals?.map(({ amount, currency }) => `${formatPayrollAmount(amount)} ${currency}`).join(" · ")}</dd></div>
                <div className={styles.description}><dt>Mô tả</dt><dd>{configuration?.description || "—"}</dd></div>
              </dl>
            </details>
            {formulaResult?.ok && <PayrollFormulaColumns includeEmployee columns={formulaResult.data.snapshot.columns.map((column) => {
              const configured = configuredColumns.get(column.key);
              return configured ? { ...column, label: configured.label, showOnPayslip: configured.showOnPayslip ?? column.showOnPayslip } : column;
            })} />}
          </div>
        ) : piecework?.ok ? (
          <PayrollPiecework cycleId={cycle.id} data={piecework.data} />
        ) : attachmentResult?.ok ? (
          <PayrollCycleAttachments id={cycle.id} files={attachmentResult.data} canManage={canManage} />
        ) : group ? (
          <PayrollCycleSummaryTable group={group.name} rows={rows ?? []}
            notice={cycle.source === "attendance" ? payrollAttendanceSourceNotice(cycle.attendanceTemplate) : undefined}
            columns={[
              ...(data?.templateColumns ?? []).filter(({ inputType, showInSummary }) => inputType !== "text" && showInSummary !== false)
                .map(({ key, label }) => ({ key: `calc_${key}`, label })),
              ...(data?.importedColumns ?? []).map(({ key, label }) => ({ key: `excel_${key}`, label }))
            ]}
            showAmounts={!data?.templateColumns.length || data.items.some((item) => !item.calculation)}
            tabs={summaryGroups.map(({ name, tab: target }) => (
              <Link key={target} href={payrollCycleDetailUrl(baseUrl, cycle.id, target)} prefetch={false} scroll={false}
                aria-current={group.tab === target ? "page" : undefined}>{name}</Link>
            ))} />
        ) : active === "dashboard" && data ? (
          <PayrollCycleDashboard cycle={cycle} data={data} history={history} />
        ) : <PayrollCycleGrid cycle={cycle} canManage={canManage} data={data} />}
    </PayrollCycleWorkspace>
  );
}
