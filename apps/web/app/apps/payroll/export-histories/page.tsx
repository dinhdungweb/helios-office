import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PayrollCreator } from "@/components/payroll/payroll-cells";
import styles from "@/components/payroll/payroll-list.module.css";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { EmptyState, ErrorState, ResponsiveTable } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { CaretLeft, CaretRight } from "@/lib/icons";
import { payrollExportsPath, payrollListKinds, type PayrollExportKind } from "@/lib/payroll-list-kinds";
import { canManagePayroll } from "@/lib/payroll-template";
import { getPayrollExportHistory } from "@/lib/payroll-template-actions";

const timestamp = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });

export default async function PayrollExportHistoriesPage({ searchParams }: { searchParams: Promise<{ kind?: string; page?: string }> }) {
  const params = await searchParams;
  if (typeof params.kind !== "string" || !Object.hasOwn(payrollListKinds, params.kind)) notFound();
  const kind = params.kind as PayrollExportKind;
  const { label, path } = payrollListKinds[kind];
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?${new URLSearchParams({ redirectTo: `${payrollExportsPath}?kind=${kind}` })}`);
  if (!canManagePayroll(account)) notFound();

  const requested = Number(params.page ?? 1);
  const result = await getPayrollExportHistory(kind, Number.isSafeInteger(requested) && requested > 0 && requested <= 1_000_000 ? requested : 1);
  const pageUrl = (page: number) => `${payrollExportsPath}?kind=${kind}&page=${page}`;
  const offset = result.ok ? (result.data.page - 1) * result.data.limit : 0;

  return <UserFrame activeModule="payroll" title={`Lịch sử export ${label}`} moduleNavigation={<PayrollNavigation account={account} active={kind} />}>
    <main className={`${styles.workspace} ${styles.cycleList}`}>
      <div className={styles.toolbar}>
        <Link className="icon-button" href={path} aria-label={`Danh sách ${label.toLocaleLowerCase("vi")}`}><CaretLeft size={16} /></Link>
        {result.ok && <>
          <span>Hiển thị {result.data.items.length ? `${offset + 1} - ${offset + result.data.items.length}` : 0} / {result.data.total} bản ghi</span>
          <nav className={styles.pager} aria-label="Phân trang">
            {result.data.page > 1 && <a className="icon-button" href={pageUrl(result.data.page - 1)} aria-label="Trang trước"><CaretLeft size={16} /></a>}
            {offset + result.data.items.length < result.data.total && <a className="icon-button" href={pageUrl(result.data.page + 1)} aria-label="Trang sau"><CaretRight size={16} /></a>}
          </nav>
        </>}
      </div>
      <div className={styles.tableArea}>
        {!result.ok ? (result.verification ? <PayrollTemplateAccess status={result.verification} /> : <ErrorState title={result.error} />)
          : result.data.items.length ? <ResponsiveTable label={`Lịch sử export ${label}`}>
            <table className={styles.table}>
              <thead><tr>{["Bắt đầu", "Cập nhật", "Số bản ghi", "Trạng thái", "Tiến độ", "Người thực hiện"].map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead>
              <tbody>{result.data.items.map((row) => {
                const time = timestamp.format(new Date(row.createdAt));
                return <tr key={row.id}><td>{time}</td><td>{time}</td><td>{row.rowCount ?? "--"}</td><td>Hoàn thành (Đã xoá file)</td><td>100%</td><td><PayrollCreator name={row.actor} /></td></tr>;
              })}</tbody>
            </table>
          </ResponsiveTable> : <EmptyState title="Không tìm thấy kết quả nào" />}
      </div>
    </main>
  </UserFrame>;
}
