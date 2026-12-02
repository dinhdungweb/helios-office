import { notFound, redirect } from "next/navigation";
import { PayrollTemplatePreview } from "@/components/payroll/payroll-template-preview";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { canManagePayroll, payrollTemplatePath } from "@/lib/payroll-template";

export default async function PayrollTemplatesPage() {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${payrollTemplatePath}`);
  if (!canManagePayroll(account)) notFound();

  return (
    <UserFrame activeModule="payroll" title="Loại bảng lương">
      <PayrollTemplatePreview />
    </UserFrame>
  );
}
