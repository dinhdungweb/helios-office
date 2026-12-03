import { notFound, redirect } from "next/navigation";
import { PayrollCycleImport } from "@/components/payroll/payroll-cycle-import";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { payrollImportPath } from "@/lib/payroll-cycle";
import { canManagePayroll } from "@/lib/payroll-template";

export default async function PayrollImportPage() {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${payrollImportPath}`);
  if (!canManagePayroll(account)) notFound();

  const month = new Intl.DateTimeFormat("vi-VN", { month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });
  const parts = month.formatToParts(new Date());
  const currentMonth = `${parts.find(({ type }) => type === "month")?.value}/${parts.find(({ type }) => type === "year")?.value}`;

  return <UserFrame activeModule="payroll" title="Bảng lương" moduleNavigation={<PayrollNavigation account={account} active="cycles" />}
    moduleQuickCreateKeys={["payroll-template"]}>
    <PayrollCycleImport currentMonth={currentMonth} />
  </UserFrame>;
}
