import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { EmptyState, ErrorState, ResponsiveTable } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import styles from "@/components/payroll/payroll-import.module.css";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { payrollCycleDetailUrl, payrollCyclePath, payrollImportHistoryPath, payrollImportPath } from "@/lib/payroll-cycle";
import { canManagePayroll } from "@/lib/payroll-template";
import { getPayrollImportHistory } from "@/lib/payroll-template-actions";

const timestamp = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
});

export default async function PayrollImportHistoryPage() {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${payrollImportHistoryPath}`);
  if (!canManagePayroll(account)) notFound();
  const result = await getPayrollImportHistory();
  return <UserFrame activeModule="payroll" title="Bảng lương" moduleNavigation={<PayrollNavigation account={account} active="cycles" />}
    moduleQuickCreateKeys={["payroll-template"]}>
    <main className={styles.page}>
      <div className={styles.topBar}>
        <h2>Lịch sử import bảng lương</h2>
        <Link href={payrollImportPath}>Import trực tiếp bảng lương</Link>
      </div>
      <div className={styles.historyTable}>
        {!result.ok ? (
          result.verification ? <PayrollTemplateAccess status={result.verification} /> : <ErrorState title={result.error} />
        ) : result.data.length ? <ResponsiveTable label="Lịch sử import bảng lương">
          <table className={styles.historyGrid}>
            <thead><tr><th>Bắt đầu</th><th>Cập nhật</th><th>Thành công</th><th>Trạng thái</th><th>Tiến độ</th><th>Thực hiện</th><th>Bảng lương</th></tr></thead>
            <tbody>{result.data.map((entry) => <tr key={entry.id}>
              <td>{timestamp.format(new Date(entry.createdAt))}</td>
              <td>{timestamp.format(new Date(entry.finishedAt))}</td>
              <td>{entry.employees == null ? "—" : `${entry.employees}/${entry.employees}`}</td>
              <td>Kết thúc</td><td>100%</td><td>{entry.actor ?? "—"}</td>
              <td><Link href={payrollCycleDetailUrl(payrollCyclePath, entry.id)}>{entry.name}</Link></td>
            </tr>)}</tbody>
          </table>
        </ResponsiveTable> : <EmptyState title="Chưa có lịch sử import bảng lương" />}
      </div>
    </main>
  </UserFrame>;
}
