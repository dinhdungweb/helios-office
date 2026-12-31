import { AccountImport, AccountImportResult } from "@/components/admin/account-import";
import { UserFrame } from "@/components/user/user-frame";
import { getAccountAccessData, getAccountImport } from "@/lib/account-access-api";
import styles from "@/components/attendance/attendance-machines.module.css";

// AU-05: Import of the Chưa kích hoạt tab. The API allows account managers only.
export default async function AccountImportPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const { job } = await searchParams;
  const result = job ? await getAccountImport(job).catch(() => null) : null;
  return (
    <UserFrame activeModule="admin" title="">
      <div className={job ? styles.page : styles.importShell}>
        {!job ? <AccountImport groups={(await getAccountAccessData()).groups} />
          : result ? <AccountImportResult result={result} />
            : <p role="alert">Không tìm thấy lần import.</p>}
      </div>
    </UserFrame>
  );
}
