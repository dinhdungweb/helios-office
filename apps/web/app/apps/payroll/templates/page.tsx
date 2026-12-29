import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PayrollTemplateTable } from "@/components/payroll/payroll-template-table";
import { PayrollBulkActions, PayrollCycleSelection, PayrollListExport } from "@/components/payroll/payroll-cycle-selection";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollListLayout, payrollListPage } from "@/components/payroll/payroll-list-layout";
import { PayrollCycleSearch } from "@/components/payroll/payroll-cycle-search";
import { PayrollCycleShortcuts } from "@/components/payroll/payroll-cycle-shortcuts";
import { PayrollRecords } from "@/components/payroll/payroll-records";
import { listView, matchesPayrollFilters, payrollFilterValues, templateColumns, payrollListUrl, visibleListColumns, type PayrollListParams } from "@/components/payroll/payroll-list-controls";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { PayrollTemplatePreview } from "@/components/payroll/payroll-template-preview";
import { PayrollTemplateDetail } from "@/components/payroll/payroll-template-detail";
import { PayrollDatasetImport } from "@/components/payroll/payroll-dataset-import";
import listStyles from "@/components/payroll/payroll-list.module.css";
import styles from "@/components/payroll/payroll-template-preview.module.css";
import { EmptyState, ErrorState, ToolbarActions } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getPayrollRecordPreferences, getPayrollTemplate, getPayrollTemplateDatasets, getPayrollTemplateCodePolicy, listPayrollTemplates } from "@/lib/payroll-template-actions";
import { GearSix } from "@/lib/icons";
import { payrollSettingsPath } from "@/lib/payroll-settings";
import { canManagePayroll, payrollTemplatePath, type PayrollTemplateSummary } from "@/lib/payroll-template";

type Params = PayrollListParams & { mode?: string; id?: string; version?: string; data?: string };
const statusOptions = [{ value: "", label: "Hoạt động" }, { value: "off", label: "Không hoạt động" }, { value: "all", label: "Tất cả" }];
const payrollYear = new Intl.DateTimeFormat("en", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" });

export default async function PayrollTemplatesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${payrollTemplatePath}`);
  if (!canManagePayroll(account)) notFound();

  const params = await searchParams;
  const { mode, id, version } = params;
  const requestedVersion = version === undefined ? undefined : Number(version);
  if (requestedVersion !== undefined && (!Number.isSafeInteger(requestedVersion) || requestedVersion < 1 || requestedVersion > 2147483647)) notFound();
  const copying = mode === "copy" && Boolean(id);
  const editing = mode === "new" || mode === "preview" || copying || (mode === "edit" && Boolean(id));
  const view = listView(params.view);
  const viewing = Boolean(id) && !editing && mode !== "import";
  // "Trượt qua" and "Chia đôi" keep the list beside the open record.
  const showingTemplate = editing || (Boolean(id) && !(viewing && view !== "full"));
  const detail = id ? await getPayrollTemplate(id, requestedVersion) : undefined;
  const importing = mode === "import" && Boolean(id);
  // Imported rows need company-wide payroll access; without it the detail simply has no data tabs.
  const datasets = id && detail?.ok && !editing ? await getPayrollTemplateDatasets(id) : undefined;
  const list = showingTemplate ? undefined : await listPayrollTemplates();
  const policy = (mode === "new" && !id) || copying ? await getPayrollTemplateCodePolicy() : undefined;
  const preferences = editing || importing ? undefined : await getPayrollRecordPreferences("templates");
  const failure = detail && !detail.ok ? detail : importing && datasets && !datasets.ok ? datasets : list && !list.ok ? list : policy && !policy.ok ? policy : undefined;
  const currentYear = Number(payrollYear.format(new Date()));
  const all = list?.ok ? list.data : [];
  const names = (key: "departmentNames" | "positionNames") => [...new Set(all.flatMap((row) => row[key] ?? []))].sort((a, b) => a.localeCompare(b, "vi"));
  const departmentOptions = names("departmentNames");
  const positionOptions = names("positionNames");
  const departments = payrollFilterValues(params.departments).filter((name) => departmentOptions.includes(name));
  const positions = payrollFilterValues(params.positions).filter((name) => positionOptions.includes(name));
  // Only attendance-based templates carry an audience; an empty one means everyone.
  const applies = (row: PayrollTemplateSummary, selected: string[], audience: string[] = []) =>
    row.configuration?.source === "attendance" && (!audience.length || selected.some((name) => audience.includes(name)));
  const rows = all.filter((row) => matchesPayrollFilters([
    ...(departments.length ? [applies(row, departments, row.departmentNames)] : []),
    ...(positions.length ? [applies(row, positions, row.positionNames)] : [])
  ], params));
  const sorted = params.sort === "oldest"
    ? [...rows].sort((left, right) => left.updatedAt.localeCompare(right.updatedAt))
    : params.sort === "name" ? [...rows].sort((left, right) => left.name.localeCompare(right.name, "vi")) : rows;
  const tabs = ([
    { status: undefined, label: "Hoạt động", match: (row) => !row.archivedAt },
    { status: "off", label: "Không hoạt động", match: (row) => Boolean(row.archivedAt) },
    { status: "all", label: "Tất cả", match: () => true }
  ] satisfies { status?: string; label: string; match: (row: PayrollTemplateSummary) => boolean }[]).map((tab) => ({
    ...tab, info: payrollListPage(params, sorted.filter(tab.match), (row) => `${row.name} ${row.code}`)
  }));
  const current = tabs.find(({ status }) => status === params.status) ?? tabs[0];
  const { info } = current;
  const listUrl = payrollListUrl(payrollTemplatePath, params);
  const title = viewing && !showingTemplate ? "Danh sách loại bảng lương" : copying ? "Tạo mới loại bảng lương" : id ? (mode === "edit" ? "Sửa loại bảng lương" : importing ? "Import dữ liệu tính toán lương" : detail?.ok ? detail.data.snapshot.name : "Chi tiết loại bảng lương") : mode === "new" ? "Tạo mới loại bảng lương" :
    mode === "preview" ? "Tính thử mẫu bảng lương" : "Danh sách loại bảng lương";

  const openRecord = viewing && detail?.ok && preferences ? (
    <PayrollTemplateDetail key={detail.data.id} template={detail.data} currentYear={currentYear} listUrl={listUrl} mode={view}
      datasets={datasets?.ok ? datasets.data : []} keyword={params.data} preferences={preferences} />
  ) : null;

  return (
    <PayrollCycleShortcuts kind="templates">
    <UserFrame activeModule="payroll" title={title} moduleNavigation={<PayrollNavigation account={account} active="templates" />}
      moduleQuickCreateKeys={editing || importing ? [] : undefined} search={showingTemplate ? undefined : <PayrollCycleSearch key={listUrl} path={payrollTemplatePath} query={info.query} params={params} statusOptions={statusOptions} filters={[
        { key: "departments", label: "Phòng ban áp dụng", options: departmentOptions, selected: departments },
        { key: "positions", label: "Vị trí áp dụng", options: positionOptions, selected: positions }
      ]} />}>
      <PayrollRecords kind="templates">
      {importing && detail?.ok && datasets?.ok ? (
        <PayrollDatasetImport kind="templates" id={detail.data.id} datasets={datasets.data} returnTo={`${payrollTemplatePath}?id=${detail.data.id}`} />
      ) : openRecord && view === "full" ? openRecord : editing && !failure ? (
        <PayrollTemplatePreview
          key={detail?.ok ? `${mode}:${detail.data.id}:${detail.data.snapshot.number}:${detail.data.archivedAt}` : mode}
          mode={mode === "preview" && !id ? "preview" : "template"}
          template={detail?.ok ? detail.data : undefined}
          copy={copying}
          allowManualCode={policy?.ok ? policy.data.allowManual : undefined}
        />
      ) : showingTemplate ? (
        <main className={styles.workspace}>
          <section className={styles.panel} aria-labelledby="payroll-template-list">
            <header className={styles.header}>
              <h1 id="payroll-template-list">Loại bảng lương</h1>
              <ToolbarActions>
                <Link className="secondary-button" href={payrollTemplatePath}>Danh sách mẫu</Link>
              </ToolbarActions>
            </header>
            {failure?.verification ? <PayrollTemplateAccess status={failure.verification} /> :
              failure && <ErrorState title={failure.error} />}
          </section>
        </main>
      ) : (
        <div className={openRecord && view === "split" ? listStyles.split : undefined}>
        <PayrollCycleSelection ids={info.rows.map(({ id }) => id)}>
        <PayrollListLayout path={payrollTemplatePath} info={info} params={params} columns={templateColumns} bulk={<PayrollBulkActions kind="templates" />}
          tabs={tabs.map((tab) => ({ label: `${tab.label} (${tab.info.total})`, current: tab === current,
            href: payrollListUrl(payrollTemplatePath, params, { status: tab.status, page: undefined }) }))}
          actions={<>
            <PayrollListExport kind="templates" filteredIds={info.matches.map(({ id }) => id)} />
            {account.adminRole === "system_admin" && <Link className={listStyles.toolbarButton} href={`${payrollSettingsPath}?${new URLSearchParams({ back: listUrl })}`}>
              <GearSix size={15} aria-hidden="true" /> Cài đặt
            </Link>}
          </>}>
          {failure?.verification ? <PayrollTemplateAccess status={failure.verification} /> :
            failure ? <ErrorState title={failure.error} /> :
            info.rows.length ? <PayrollTemplateTable rows={info.rows} columns={visibleListColumns(templateColumns, params.cols)} currentYear={currentYear} listUrl={listUrl} activeId={openRecord ? id : undefined} rowActions={preferences?.rowActions} /> :
            <EmptyState title="Không tìm thấy kết quả nào" />}
        </PayrollListLayout>
        </PayrollCycleSelection>
        {openRecord}
        </div>
      )}
      </PayrollRecords>
    </UserFrame>
    </PayrollCycleShortcuts>
  );
}
