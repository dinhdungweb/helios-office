import { notFound, redirect } from "next/navigation";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollReportView } from "@/components/payroll/payroll-reports";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { ErrorState } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { isPayrollReportKey, payrollReportQuery, payrollReportsPath } from "@/lib/payroll-reports";
import { getPayrollReport, listPayrollReports } from "@/lib/payroll-template-actions";

export default async function PayrollReportPage({ params, searchParams }: {
  params: Promise<{ key: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { key } = await params;
  if (!isPayrollReportKey(key)) notFound();
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${payrollReportsPath}/${key}`);
  const search = await searchParams;
  const query = payrollReportQuery(search);
  const [result, catalog] = await Promise.all([getPayrollReport(key, query), listPayrollReports()]);
  const text = (name: string) => typeof search[name] === "string" ? search[name] : "";

  return <UserFrame activeModule="payroll" title={result.ok ? result.data.heading : "Báo cáo"}
    moduleNavigation={<PayrollNavigation account={account} active="reports" />} showSearch={false}>
    {result.ok ? <PayrollReportView key={query} report={result.data} item={catalog.ok ? catalog.data.items.find((item) => item.key === key) : undefined} people={catalog.ok ? catalog.data.people : []}
      filter={{ level: text("level"), departments: text("departments").split(",").filter(Boolean), status: text("status"), keyword: text("keyword"), q: text("q") }} />
      : result.verification ? <PayrollTemplateAccess status={result.verification} /> : <ErrorState title={result.error} />}
  </UserFrame>;
}
