import { notFound, redirect } from "next/navigation";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollTax } from "@/components/payroll/payroll-tax";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { ErrorState } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { payrollTaxPath, payrollTaxQuery } from "@/lib/payroll-tax";
import { canManagePayroll } from "@/lib/payroll-template";
import { getPayrollTax } from "@/lib/payroll-template-actions";

export default async function PayrollTaxPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${payrollTaxPath}`);
  if (!canManagePayroll(account)) notFound();
  const params = await searchParams;
  const query = payrollTaxQuery(params);
  const result = await getPayrollTax(query);

  return <UserFrame activeModule="payroll" title={result.ok ? `Thuế thu nhập cá nhân ${result.data.label}` : "Thuế thu nhập cá nhân"}
    moduleNavigation={<PayrollNavigation account={account} active="tax" />} showSearch={false}>
    {result.ok ? <PayrollTax key={query} report={result.data} term={typeof params.q === "string" ? params.q : ""} />
      : result.verification ? <PayrollTemplateAccess status={result.verification} /> : <ErrorState title={result.error} />}
  </UserFrame>;
}
