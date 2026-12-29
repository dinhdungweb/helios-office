import { notFound, redirect } from "next/navigation";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollListSearch } from "@/components/payroll/payroll-list-layout";
import { PayrollProducts } from "@/components/payroll/payroll-products";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { ErrorState } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { payrollProductsPath } from "@/lib/payroll-settings";
import { canManagePayroll } from "@/lib/payroll-template";
import { listPayrollProducts } from "@/lib/payroll-template-actions";

export default async function PayrollProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; new?: string }> }) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect("/login?redirectTo=/apps/payroll/products");
  if (!canManagePayroll(account)) notFound();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const creating = params.new === "1";
  const result = await listPayrollProducts();
  return <UserFrame activeModule="payroll" title="Sản phẩm khoán" moduleNavigation={<PayrollNavigation account={account} active="products" />}
    search={<PayrollListSearch path={payrollProductsPath} query={query} params={{}} />}>
    {result.ok ? <PayrollProducts key={creating ? "new" : "list"} query={query} creating={creating} data={result.data} canOpenSettings={account.adminRole === "system_admin"} />
      : result.verification ? <PayrollTemplateAccess status={result.verification} /> : <ErrorState title={result.error} />}
  </UserFrame>;
}
