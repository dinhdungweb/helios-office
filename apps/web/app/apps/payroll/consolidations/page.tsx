import { notFound, redirect } from "next/navigation";
import { PayrollConsolidationDetail, PayrollConsolidations } from "@/components/payroll/payroll-consolidations";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { ErrorState } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { payrollConsolidationsPath } from "@/lib/payroll-reporting";
import { canManagePayroll } from "@/lib/payroll-template";
import { getPayrollConsolidation, listPayrollConsolidations } from "@/lib/payroll-template-actions";

export default async function PayrollConsolidationsPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${payrollConsolidationsPath}`);
  if (!canManagePayroll(account)) notFound();
  const { id } = await searchParams;
  const report = id ? await getPayrollConsolidation(id) : null;
  const list = id ? null : await listPayrollConsolidations();
  const result = report ?? list;

  return <UserFrame activeModule="payroll" title={report?.ok ? report.data.name : "Bảng lương tổng hợp"}
    moduleNavigation={<PayrollNavigation account={account} active="reports" />} showSearch={false}>
    {result?.ok === false ? result.verification ? <PayrollTemplateAccess status={result.verification} /> : <ErrorState title={result.error} />
      : report?.ok ? <PayrollConsolidationDetail report={report.data} /> : list?.ok && <PayrollConsolidations data={list.data} />}
  </UserFrame>;
}
