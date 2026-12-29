import { notFound, redirect } from "next/navigation";
import { PayrollDatasetImport } from "@/components/payroll/payroll-dataset-import";
import { PayrollCycleFieldImport } from "@/components/payroll/payroll-cycle-field-import";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { ErrorState } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { payrollCycleDetailUrl, payrollCyclePath } from "@/lib/payroll-cycle";
import { canManagePayroll } from "@/lib/payroll-template";
import { getPayrollCycleDatasets, getPayrollCycleItems, listPayrollCycleSummaries } from "@/lib/payroll-template-actions";

export default async function PayrollCycleFieldImportPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ mode?: string }>;
}) {
  const { id } = await params;
  const { mode } = await searchParams;
  const notes = mode === "notes";
  const calculationData = mode === "data";
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${encodeURIComponent(`${payrollCyclePath}/${id}/import${notes || calculationData ? `?mode=${mode}` : ""}`)}`);
  if (!canManagePayroll(account)) notFound();
  const cycles = await listPayrollCycleSummaries();
  const cycle = cycles.ok ? cycles.data.find((row) => row.id === id) : null;
  if (cycles.ok && !cycle) notFound();
  const result = !cycles.ok ? cycles : await getPayrollCycleItems(id);

  const datasets = calculationData && result.ok ? await getPayrollCycleDatasets(id) : null;
  const failure = !result.ok ? result : datasets && !datasets.ok ? datasets : null;

  return <UserFrame activeModule="payroll" title="Import bảng lương"
    moduleNavigation={<PayrollNavigation account={account} active="cycles" />}>
    {failure || !result.ok ? (failure?.verification ? <PayrollTemplateAccess status={failure.verification} /> : <ErrorState title={failure?.error ?? ""} />)
      : cycle?.status !== "draft" ? <ErrorState title="Chỉ import vào bảng lương chưa chốt." />
        : datasets?.ok ? <PayrollDatasetImport kind="cycles" id={id} datasets={datasets.data} returnTo={payrollCycleDetailUrl(payrollCyclePath, id, "items")} />
        : <PayrollCycleFieldImport id={id} notes={notes} fields={[
          ...result.data.templateColumns.filter(({ source }) => notes || source === "import" || source === "formula"),
          ...(result.data.templateColumns.length ? [] : [
            { key: "TONG_THUNHAP", label: "Tổng thu nhập" }, { key: "THUC_LINH", label: "Thực lĩnh" }
          ]),
          ...result.data.importedColumns
        ].map(({ key, label }) => ({ value: key, label }))} />}
  </UserFrame>;
}
