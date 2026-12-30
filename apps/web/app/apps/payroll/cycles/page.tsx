import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { PayrollCycleDetail } from "@/components/payroll/payroll-cycle-detail";
import { PayrollCycleImportAction } from "@/components/payroll/payroll-cycle-import";
import { PayrollCycleTable } from "@/components/payroll/payroll-cycle-table";
import { PayrollCycleSearch } from "@/components/payroll/payroll-cycle-search";
import { PayrollCycleShortcuts } from "@/components/payroll/payroll-cycle-shortcuts";
import { PayrollListExport, PayrollCycleSelection } from "@/components/payroll/payroll-cycle-selection";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollListLayout, payrollListPage } from "@/components/payroll/payroll-list-layout";
import { cycleColumns, listView, matchesPayrollFilters, payrollFilterValues, payrollListUrl, visibleListColumns, type PayrollListParams } from "@/components/payroll/payroll-list-controls";
import styles from "@/components/payroll/payroll-list.module.css";
import { EmptyState, ErrorState } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { canViewPayrollCycles, payrollCyclePath, payrollCycleStatusLabels } from "@/lib/payroll-cycle";
import { payrollFormulaErrorSlot } from "@/lib/payroll-formula-errors";
import { canManagePayroll } from "@/lib/payroll-template";
import { listPayrollCycleSummaries } from "@/lib/payroll-template-actions";
import { payrollSettingsPath } from "@/lib/payroll-settings";
import { GearSix } from "@/lib/icons";

type Params = PayrollListParams & { cycle?: string; tab?: string };

const statusOptions = [{ value: "", label: "Tất cả trạng thái" }, ...Object.entries(payrollCycleStatusLabels).map(([value, label]) => ({ value, label }))];

export default async function PayrollCyclesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${payrollCyclePath}`);
  if (!canViewPayrollCycles(account)) notFound();

  const canManage = canManagePayroll(account);
  const [result, params] = await Promise.all([listPayrollCycleSummaries(), searchParams]);
  const rows = result.ok ? result.data : [];
  const departmentOptions = [...new Set(rows.flatMap((row) => row.applicationDepartmentNames ?? []))].sort((a, b) => a.localeCompare(b, "vi"));
  const positionOptions = [...new Set(rows.flatMap((row) => row.applicationPositionNames ?? []))].sort((a, b) => a.localeCompare(b, "vi"));
  const departments = payrollFilterValues(params.departments).filter((name) => departmentOptions.includes(name));
  const positions = payrollFilterValues(params.positions).filter((name) => positionOptions.includes(name));
  const filtered = rows.filter((row) => {
    const checks: boolean[] = [];
    if (departments.length) checks.push(row.applicationDepartments === "Tất cả" || departments.some((name) => row.applicationDepartmentNames?.includes(name)));
    if (positions.length) checks.push(row.applicationPositions === "Tất cả" || positions.some((name) => row.applicationPositionNames?.includes(name)));
    if (params.status) checks.push(row.status === params.status);
    return matchesPayrollFilters(checks, params);
  });
  const sorted = params.sort === "oldest"
    ? filtered.sort((left, right) => left.periodStart.localeCompare(right.periodStart) || left.name.localeCompare(right.name, "vi"))
    : params.sort === "name"
      ? filtered.sort((left, right) => right.periodStart.slice(0, 7).localeCompare(left.periodStart.slice(0, 7)) || left.name.localeCompare(right.name, "vi"))
      : filtered;
  const info = payrollListPage(params, sorted, (row) => {
    const period = row.periodStart.slice(0, 7);
    const [year, month] = period.split("-");
    return `${row.name} ${row.configurationKeyword ?? row.importedKeyword ?? row.pinnedTemplate?.template.code ?? ""} ${row.applicationDepartments ?? ""} ${row.applicationPositions ?? ""} ${period} ${month}/${year}`;
  });
  const mode = listView(params.view);
  const active = rows.find(({ id }) => id === params.cycle);
  const baseUrl = payrollListUrl(payrollCyclePath, params);
  const list = (
    <PayrollCycleSelection ids={info.rows.map(({ id }) => id)}>
      <PayrollListLayout path={payrollCyclePath} info={info} params={params} columns={cycleColumns}
        actions={<>{canManage && <>
          <PayrollListExport kind="cycles" filteredIds={info.matches.map(({ id }) => id)} />
          <PayrollCycleImportAction />
        </>}{account.adminRole === "system_admin" && (
          <Link className={styles.toolbarButton} href={`${payrollSettingsPath}?${new URLSearchParams({ back: baseUrl })}`}>
            <GearSix size={15} aria-hidden="true" /> Cài đặt
          </Link>
        )}</>}>
        {!result.ok ? (
          result.verification ? <PayrollTemplateAccess status={result.verification} /> : <ErrorState title={result.error} />
        ) : info.rows.length ? (
          <PayrollCycleTable rows={info.rows} canManage={canManage} columns={visibleListColumns(cycleColumns, params.cols)} baseUrl={baseUrl} activeId={active?.id} />
        ) : <EmptyState title={info.query || departments.length || positions.length || params.status ? "Không tìm thấy bảng lương" : "Chưa có bảng lương"} />}
      </PayrollListLayout>
    </PayrollCycleSelection>
  );

  return (
    <PayrollCycleShortcuts>
    <UserFrame activeModule="payroll" title={active && mode === "full" ? <>
      {active.name}
      {active.calculationProgress != null && <span className={styles.detailProgress}
        data-complete={active.calculationProgress === 100 || undefined}> {active.calculationProgress}%</span>}
      <span id={payrollFormulaErrorSlot} />
    </> : "Danh sách bảng lương"}
      moduleNavigation={<PayrollNavigation account={account} active="cycles" />}
      search={<PayrollCycleSearch key={`${info.query}:${params.departments}:${params.positions}:${params.status}:${params.match}`}
        path={payrollCyclePath} query={info.query} params={params} statusOptions={statusOptions} filters={[
          { key: "departments", label: "Phòng ban áp dụng", options: departmentOptions, selected: departments },
          { key: "positions", label: "Vị trí áp dụng", options: positionOptions, selected: positions }
        ]} />}>
      <div className={active && mode === "split" ? styles.split : undefined}>
        {(!active || mode !== "full") && list}
        {active && <PayrollCycleDetail cycle={active} canManage={canManage} baseUrl={baseUrl} tab={params.tab} mode={mode} history={rows} />}
      </div>
    </UserFrame>
    </PayrollCycleShortcuts>
  );
}
