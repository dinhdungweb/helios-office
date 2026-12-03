import { notFound, redirect } from "next/navigation";
import { PayrollCycleFieldImport } from "@/components/payroll/payroll-cycle-field-import";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { ErrorState } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { payrollCyclePath } from "@/lib/payroll-cycle";
import { canManagePayroll } from "@/lib/payroll-template";
import { getPayrollCycleItems, listPayrollCycleSummaries } from "@/lib/payroll-template-actions";

export default async function PayrollCycleFieldImportPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ mode?: string }>;
}) {
  const { id } = await params;
  const notes = (await searchParams).mode === "notes";
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${encodeURIComponent(`${payrollCyclePath}/${id}/import${notes ? "?mode=notes" : ""}`)}`);
  if (!canManagePayroll(account)) notFound();
  const cycles = await listPayrollCycleSummaries();
  const cycle = cycles.ok ? cycles.data.find((row) => row.id === id) : null;
  if (cycles.ok && !cycle) notFound();
  const result = !cycles.ok ? cycles : await getPayrollCycleItems(id);

  return <UserFrame activeModule="payroll" title="Import bảng lương"
    moduleNavigation={<PayrollNavigation account={account} active="cycles" />}>
    {!result.ok ? (result.verification ? <PayrollTemplateAccess status={result.verification} /> : <ErrorState title={result.error} />)
      : cycle?.status !== "draft" ? <ErrorState title="Chỉ import vào bảng lương chưa chốt." />
        : <PayrollCycleFieldImport id={id} notes={notes} fields={[
          ...result.data.templateColumns.filter(({ source }) => notes || source === "import" || source === "formula"),
          ...(result.data.templateColumns.length ? [] : [
            { key: "TONG_THUNHAP", label: "Tổng thu nhập" }, { key: "THUC_LINH", label: "Thực lĩnh" }
          ]),
          ...result.data.importedColumns
        ].map(({ key, label }) => ({ value: key, label }))} />}
  </UserFrame>;
}
