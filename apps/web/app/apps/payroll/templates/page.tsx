import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PayrollCycleCreate } from "@/components/payroll/payroll-cycle-create";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { PayrollTemplatePreview } from "@/components/payroll/payroll-template-preview";
import styles from "@/components/payroll/payroll-template-preview.module.css";
import { EmptyState, ErrorState, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { payrollCyclePath } from "@/lib/payroll-cycle";
import { getPayrollTemplate, listPayrollTemplates } from "@/lib/payroll-template-actions";
import { canManagePayroll, payrollTemplatePath } from "@/lib/payroll-template";

type Params = { mode?: string; id?: string; version?: string };
const payrollYear = new Intl.DateTimeFormat("en", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" });
const updatedDate = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export default async function PayrollTemplatesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${payrollTemplatePath}`);
  if (!canManagePayroll(account)) notFound();

  const { mode, id, version } = await searchParams;
  const requestedVersion = version === undefined ? undefined : Number(version);
  if (requestedVersion !== undefined && (!Number.isSafeInteger(requestedVersion) || requestedVersion < 1 || requestedVersion > 2147483647)) notFound();
  const editing = Boolean(id || mode === "new" || mode === "preview");
  const detail = id ? await getPayrollTemplate(id, requestedVersion) : undefined;
  const list = editing ? undefined : await listPayrollTemplates();
  const failure = detail && !detail.ok ? detail : list && !list.ok ? list : undefined;
  const currentYear = payrollYear.format(new Date());

  return (
    <UserFrame activeModule="payroll" title="Loại bảng lương">
      {editing && !failure ? (
        <PayrollTemplatePreview
          key={detail?.ok ? `${detail.data.id}:${detail.data.snapshot.number}:${detail.data.archivedAt}` : mode}
          mode={mode === "preview" && !id ? "preview" : "template"}
          template={detail?.ok ? detail.data : undefined}
        />
      ) : (
        <main className={styles.workspace}>
          <section className={styles.panel} aria-labelledby="payroll-template-list">
            <header className={styles.header}>
              <h1 id="payroll-template-list">{editing ? "Loại bảng lương" : "Danh sách loại bảng lương"}</h1>
              <ToolbarActions>
                {editing ? <Link className="secondary-button" href={payrollTemplatePath}>Danh sách mẫu</Link> : (
                  <>
                    <Link className="secondary-button" href={payrollCyclePath}>Kỳ lương</Link>
                    <Link className="secondary-button" href={`${payrollTemplatePath}?mode=preview`}>Tính thử mẫu</Link>
                    <Link className="primary-button" href={`${payrollTemplatePath}?mode=new`}>Tạo mẫu</Link>
                  </>
                )}
              </ToolbarActions>
            </header>
            {failure?.verification ? <PayrollTemplateAccess status={failure.verification} /> :
              failure ? <ErrorState title={failure.error} /> :
              list?.ok && !list.data.length ? <EmptyState title="Chưa có mẫu bảng lương" /> :
              list?.ok && (
                <ResponsiveTable label="Danh sách mẫu bảng lương">
                  <table>
                    <thead><tr><th>Mã loại bảng lương</th><th>Tên bảng lương</th><th>Phiên bản</th><th>Trạng thái</th><th>Cập nhật</th><th>Thao tác</th></tr></thead>
                    <tbody>
                      {list.data.map((row) => (
                        <tr key={row.id}>
                          <td>{row.code}</td>
                          <th scope="row"><Link href={`${payrollTemplatePath}?id=${row.id}`}>{row.name}</Link></th>
                          <td>{row.currentVersion}</td>
                          <td>{row.archivedAt ? "Ngừng sử dụng" : "Đang sử dụng"}</td>
                          <td>{updatedDate.format(new Date(row.updatedAt))}</td>
                          <td>{!row.archivedAt && (
                            <PayrollCycleCreate
                              template={{ id: row.id, name: row.name, currentVersion: row.currentVersion }}
                              currentYear={currentYear}
                            />
                          )}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ResponsiveTable>
              )}
          </section>
        </main>
      )}
    </UserFrame>
  );
}
