import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import styles from "@/components/payroll/payroll-template-preview.module.css";
import { EmptyState, ErrorState, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { canViewPayrollCycles, payrollCyclePath, payrollCycleStatusLabels } from "@/lib/payroll-cycle";
import { canManagePayroll, payrollTemplatePath } from "@/lib/payroll-template";
import { listPayrollCycleSummaries } from "@/lib/payroll-template-actions";

const periodDate = new Intl.DateTimeFormat("vi-VN", { timeZone: "UTC" });

export default async function PayrollCyclesPage() {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${payrollCyclePath}`);
  if (!canViewPayrollCycles(account)) notFound();

  const canManage = canManagePayroll(account);
  const result = await listPayrollCycleSummaries();
  return (
    <UserFrame activeModule="payroll" title="Kỳ lương">
      <main className={styles.workspace}>
        <section className={styles.panel} aria-labelledby="payroll-cycles">
          <header className={styles.header}>
            <h1 id="payroll-cycles">Danh sách kỳ lương</h1>
            {canManage && (
              <ToolbarActions><Link className="secondary-button" href={payrollTemplatePath}>Loại bảng lương</Link></ToolbarActions>
            )}
          </header>
          {!result.ok ? (
            result.verification ? <PayrollTemplateAccess status={result.verification} /> : <ErrorState title={result.error} />
          ) : result.data.length ? (
            <ResponsiveTable label="Danh sách kỳ lương">
              <table>
                <thead><tr><th>Tên kỳ lương</th><th>Từ ngày</th><th>Đến ngày</th><th>Mẫu</th><th>Phiên bản mẫu</th><th>Trạng thái</th></tr></thead>
                <tbody>
                  {result.data.map((cycle) => (
                    <tr key={cycle.id}>
                      <th scope="row">{cycle.name}</th>
                      <td>{periodDate.format(new Date(cycle.periodStart))}</td>
                      <td>{periodDate.format(new Date(cycle.periodEnd))}</td>
                      <td>{cycle.pinnedTemplate?.template.code ?? "Chưa gắn mẫu"}</td>
                      <td>
                        {canManage && cycle.templateId && cycle.templateVersion ? (
                          <Link href={`${payrollTemplatePath}?id=${cycle.templateId}&version=${cycle.templateVersion}`}
                            aria-label={`Xem mẫu ${cycle.pinnedTemplate?.name}, phiên bản ${cycle.templateVersion}`}>{cycle.templateVersion}</Link>
                        ) : cycle.templateVersion ?? "—"}
                      </td>
                      <td>{payrollCycleStatusLabels[cycle.status]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTable>
          ) : <EmptyState title="Chưa có kỳ lương" />}
        </section>
      </main>
    </UserFrame>
  );
}
