import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PayrollTemplateTable } from "@/components/payroll/payroll-template-table";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollListLayout, PayrollListSearch, payrollListPage } from "@/components/payroll/payroll-list-layout";
import { templateColumns, visibleListColumns, type PayrollListParams } from "@/components/payroll/payroll-list-controls";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { PayrollTemplatePreview } from "@/components/payroll/payroll-template-preview";
import { PayrollTemplateDetail } from "@/components/payroll/payroll-template-detail";
import { PayrollDatasetImport } from "@/components/payroll/payroll-dataset-import";
import styles from "@/components/payroll/payroll-template-preview.module.css";
import { EmptyState, ErrorState, ToolbarActions } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getPayrollTemplate, getPayrollTemplateDatasets, getPayrollTemplateCodePolicy, listPayrollTemplates } from "@/lib/payroll-template-actions";
import { canManagePayroll, payrollTemplatePath } from "@/lib/payroll-template";

type Params = PayrollListParams & { mode?: string; id?: string; version?: string; data?: string };
const payrollYear = new Intl.DateTimeFormat("en", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" });

export default async function PayrollTemplatesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${payrollTemplatePath}`);
  if (!canManagePayroll(account)) notFound();

  const params = await searchParams;
  const { mode, id, version } = params;
  const requestedVersion = version === undefined ? undefined : Number(version);
  if (requestedVersion !== undefined && (!Number.isSafeInteger(requestedVersion) || requestedVersion < 1 || requestedVersion > 2147483647)) notFound();
  const showingTemplate = Boolean(id || mode === "new" || mode === "preview");
  const editing = mode === "new" || mode === "preview" || (mode === "edit" && Boolean(id));
  const detail = id ? await getPayrollTemplate(id, requestedVersion) : undefined;
  const importing = mode === "import" && Boolean(id);
  // Imported rows need company-wide payroll access; without it the detail simply has no data tabs.
  const datasets = id && detail?.ok && !editing ? await getPayrollTemplateDatasets(id) : undefined;
  const list = showingTemplate ? undefined : await listPayrollTemplates();
  const policy = mode === "new" && !id ? await getPayrollTemplateCodePolicy() : undefined;
  const failure = detail && !detail.ok ? detail : importing && datasets && !datasets.ok ? datasets : list && !list.ok ? list : policy && !policy.ok ? policy : undefined;
  const currentYear = Number(payrollYear.format(new Date()));
  const rows = list?.ok ? list.data : [];
  const sorted = params.sort === "oldest"
    ? [...rows].sort((left, right) => left.updatedAt.localeCompare(right.updatedAt))
    : params.sort === "name" ? [...rows].sort((left, right) => left.name.localeCompare(right.name, "vi")) : rows;
  const info = payrollListPage(params, sorted, (row) => `${row.name} ${row.code}`);
  const title = id ? (mode === "edit" ? "Sửa loại bảng lương" : importing ? "Import dữ liệu tính toán lương" : detail?.ok ? detail.data.snapshot.name : "Chi tiết loại bảng lương") : mode === "new" ? "Tạo mới loại bảng lương" :
    mode === "preview" ? "Tính thử mẫu bảng lương" : "Danh sách loại bảng lương";

  return (
    <UserFrame activeModule="payroll" title={title} moduleNavigation={<PayrollNavigation account={account} active="templates" />}
      moduleQuickCreateKeys={showingTemplate ? [] : ["payroll-template"]} search={showingTemplate ? undefined : <PayrollListSearch path={payrollTemplatePath} query={info.query} params={params} />}>
      {importing && detail?.ok && datasets?.ok ? (
        <PayrollDatasetImport kind="templates" id={detail.data.id} datasets={datasets.data} returnTo={`${payrollTemplatePath}?id=${detail.data.id}`} />
      ) : detail?.ok && !editing && !importing ? (
        <PayrollTemplateDetail key={detail.data.id} template={detail.data} currentYear={currentYear}
          datasets={datasets?.ok ? datasets.data : []} keyword={params.data} />
      ) : editing && !failure ? (
        <PayrollTemplatePreview
          key={detail?.ok ? `${detail.data.id}:${detail.data.snapshot.number}:${detail.data.archivedAt}` : mode}
          mode={mode === "preview" && !id ? "preview" : "template"}
          template={detail?.ok ? detail.data : undefined}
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
        <PayrollListLayout path={payrollTemplatePath} info={info} params={params} columns={templateColumns} actions={null}>
          {failure?.verification ? <PayrollTemplateAccess status={failure.verification} /> :
            failure ? <ErrorState title={failure.error} /> :
            info.rows.length ? <PayrollTemplateTable rows={info.rows} columns={visibleListColumns(templateColumns, params.cols)} currentYear={currentYear} /> :
            <EmptyState title={info.query ? "Không tìm thấy mẫu bảng lương" : "Chưa có mẫu bảng lương"} />}
        </PayrollListLayout>
      )}
    </UserFrame>
  );
}
