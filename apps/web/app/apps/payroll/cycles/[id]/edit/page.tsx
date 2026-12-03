import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PayrollCycleEdit } from "@/components/payroll/payroll-cycle-edit";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { ErrorState } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { payrollCycleDetailUrl, payrollCycleEditUrl, payrollCyclePath } from "@/lib/payroll-cycle";
import { canManagePayroll } from "@/lib/payroll-template";
import { getPayrollCycleConfiguration } from "@/lib/payroll-template-actions";

export default async function PayrollCycleEditPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ back?: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { back } = await searchParams;
  const [path, query] = (typeof back === "string" ? back : "").split("?", 2);
  const returnTo = path === payrollCyclePath
    ? query ? `${payrollCyclePath}?${new URLSearchParams(query)}` as const : payrollCyclePath
    : payrollCycleDetailUrl(payrollCyclePath, id, "items");
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${encodeURIComponent(payrollCycleEditUrl(id, returnTo))}`);
  if (!canManagePayroll(account)) notFound();
  const result = await getPayrollCycleConfiguration(id);

  return <UserFrame activeModule="payroll" title="Sửa cấu hình bảng lương"
    moduleNavigation={<PayrollNavigation account={account} active="cycles" />}>
    {!result.ok ? (
      result.verification ? <PayrollTemplateAccess status={result.verification} /> : <ErrorState title={result.error}
        action={<Link className="secondary-button" href={returnTo}>Hủy bỏ</Link>} />
    ) : result.data.status === "draft" ? <PayrollCycleEdit id={id} initial={result.data} returnTo={returnTo} /> :
      <ErrorState title="Chỉ sửa được bảng lương chưa chốt." action={<Link className="secondary-button" href={returnTo}>Hủy bỏ</Link>} />}
  </UserFrame>;
}
