import { redirect } from "next/navigation";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollReportList } from "@/components/payroll/payroll-reports";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { ErrorState } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { payrollReportsPath } from "@/lib/payroll-reports";
import { listPayrollReports } from "@/lib/payroll-template-actions";

// Open to every account: the API only returns the reports this person may see.
export default async function PayrollReportsPage() {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${payrollReportsPath}`);
  const result = await listPayrollReports();

  return <UserFrame activeModule="payroll" title="Danh sách báo cáo" moduleNavigation={<PayrollNavigation account={account} active="reports" />} showSearch={false}>
    {result.ok ? <PayrollReportList catalog={result.data} accountId={account.id} />
      : result.verification ? <PayrollTemplateAccess status={result.verification} /> : <ErrorState title={result.error} />}
  </UserFrame>;
}
