import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PayrollBulkActions, PayrollCycleSelection, PayrollListExport } from "@/components/payroll/payroll-cycle-selection";
import { PayrollCycleSearch } from "@/components/payroll/payroll-cycle-search";
import { PayrollCycleShortcuts } from "@/components/payroll/payroll-cycle-shortcuts";
import { listView, matchesPayrollFilters, payrollFilterValues, payrollListUrl, productColumns, visibleListColumns, type PayrollListParams } from "@/components/payroll/payroll-list-controls";
import { PayrollListLayout, payrollListPage } from "@/components/payroll/payroll-list-layout";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollProductDetail, PayrollProductImport, PayrollProductTable } from "@/components/payroll/payroll-products";
import { PayrollProductEditor } from "@/components/payroll/payroll-product-editor";
import { PayrollRecords } from "@/components/payroll/payroll-records";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import styles from "@/components/payroll/payroll-list.module.css";
import { EmptyState, ErrorState } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { GearSix } from "@/lib/icons";
import { payrollProductsPath, payrollSettingsPath } from "@/lib/payroll-settings";
import { canManagePayroll } from "@/lib/payroll-template";
import { getPayrollProductHistory, getPayrollRecordPreferences, listPayrollProducts } from "@/lib/payroll-template-actions";

const statusOptions = [{ value: "", label: "Tất cả" }, { value: "active", label: "Hoạt động" }, { value: "off", label: "Không hoạt động" }];

export default async function PayrollProductsPage({ searchParams }: { searchParams: Promise<PayrollListParams & { id?: string; mode?: string; new?: string }> }) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect("/login?redirectTo=/apps/payroll/products");
  if (!canManagePayroll(account)) notFound();

  const params = await searchParams;
  const id = typeof params.id === "string" ? params.id : undefined;
  const creating = params.new === "1";
  const changing = Boolean(id) && (params.mode === "edit" || params.mode === "copy");
  const [result, history, preferences] = await Promise.all([listPayrollProducts(), id && !changing ? getPayrollProductHistory(id) : undefined, getPayrollRecordPreferences("products")]);
  const data = result.ok ? result.data : undefined;
  const items = data?.items ?? [];
  const active = items.find((item) => item.id === id);

  if (data && (creating || (changing && active))) {
    const copy = params.mode === "copy";
    return <PayrollCycleShortcuts kind="products">
      <UserFrame activeModule="payroll" title={active && !creating && !copy ? "Sửa sản phẩm khoán" : "Thêm mới sản phẩm khoán"} moduleNavigation={<PayrollNavigation account={account} active="products" />}
        moduleQuickCreateKeys={[]}>
        <PayrollProductEditor key={creating ? "new" : `${params.mode}:${id}`} data={data} source={creating ? undefined : active} copy={copy} />
      </UserFrame>
    </PayrollCycleShortcuts>;
  }

  const departmentRows = data?.audienceOptions.departmentIds ?? [];
  const departmentOptions = [...new Set(departmentRows.map(({ name }) => name))].sort((a, b) => a.localeCompare(b, "vi"));
  const unitOptions = [...new Set(items.map(({ unit }) => unit).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi"));
  const departments = payrollFilterValues(params.departments).filter((name) => departmentOptions.includes(name));
  const units = payrollFilterValues(params.units).filter((unit) => unitOptions.includes(unit));
  const departmentIds = new Set(departmentRows.filter(({ name }) => departments.includes(name)).map((department) => department.id));
  const filtered = items.filter((item) => {
    const checks: boolean[] = [];
    // A product without an audience applies to everyone.
    if (departments.length) checks.push(!item.audience || !Object.values(item.audience).some((ids) => ids.length) || item.audience.departmentIds.some((value) => departmentIds.has(value)));
    if (units.length) checks.push(units.includes(item.unit));
    if (params.status === "active" || params.status === "off") checks.push(item.active === (params.status === "active"));
    return matchesPayrollFilters(checks, params);
  });
  const sorted = filtered.sort((left, right) => params.sort === "name" ? left.name.localeCompare(right.name, "vi")
    : (params.sort === "oldest" ? 1 : -1) * left.createdAt.localeCompare(right.createdAt));
  const info = payrollListPage(params, sorted, (item) => `${item.code} ${item.name}`);
  const mode = listView(params.view);
  const listUrl = payrollListUrl(payrollProductsPath, params);

  const list = data && <PayrollCycleSelection ids={info.rows.map((item) => item.id)}>
    <PayrollListLayout path={payrollProductsPath} info={info} params={params} columns={productColumns} tabs={[]} bulk={<PayrollBulkActions kind="products" />}
      actions={<>
        <PayrollListExport kind="products" filteredIds={info.matches.map((item) => item.id)} />
        <PayrollProductImport />
        {account.adminRole === "system_admin" && <Link className={styles.toolbarButton} href={`${payrollSettingsPath}?${new URLSearchParams({ section: "product-types", back: listUrl })}`}>
          <GearSix size={15} aria-hidden="true" /> Cài đặt
        </Link>}
      </>}>
      {info.rows.length ? <PayrollProductTable rows={info.rows} columns={visibleListColumns(productColumns, params.cols)} audienceOptions={data.audienceOptions} listUrl={listUrl} activeId={active?.id} rowActions={preferences.rowActions} />
        : <EmptyState title="Không tìm thấy kết quả nào" />}
    </PayrollListLayout>
  </PayrollCycleSelection>;

  return <PayrollCycleShortcuts kind="products">
    <UserFrame activeModule="payroll" title={active && mode === "full" ? active.name : "Sản phẩm khoán"} moduleNavigation={<PayrollNavigation account={account} active="products" />}
      search={<PayrollCycleSearch key={listUrl} path={payrollProductsPath} query={info.query} params={params} statusOptions={statusOptions} filters={[
        { key: "departments", label: "Phòng ban áp dụng", options: departmentOptions, selected: departments },
        { key: "units", label: "Đơn vị", options: unitOptions, selected: units }
      ]} />}>
      {data ? <PayrollRecords kind="products">
        <div className={active && mode === "split" ? styles.split : undefined}>
          {(!active || mode !== "full") && list}
          {active && <PayrollProductDetail key={active.id} product={active} data={data} history={history?.ok ? history.data : null} listUrl={listUrl} mode={mode} preferences={preferences} />}
        </div>
      </PayrollRecords> : !result.ok && (result.verification ? <PayrollTemplateAccess status={result.verification} /> : <ErrorState title={result.error} />)}
    </UserFrame>
  </PayrollCycleShortcuts>;
}
