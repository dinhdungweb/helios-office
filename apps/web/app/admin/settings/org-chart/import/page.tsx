import { DepartmentImport, DepartmentImportHistory, DepartmentImportResult } from "@/components/admin/department-import";
import { UserFrame } from "@/components/user/user-frame";
import { getDepartmentImportsAction } from "@/lib/department-tools-actions";
import styles from "@/components/attendance/attendance-machines.module.css";

// HR-09: Import of the Phòng ban page. The API allows department managers only.
export default async function DepartmentImportPage({ searchParams }: { searchParams: Promise<{ history?: string; job?: string }> }) {
  const { history, job } = await searchParams;
  const result = await getDepartmentImportsAction(job);
  return (
    <UserFrame activeModule="admin" title="">
      <div className={history || job ? styles.page : styles.importShell}>
        {!result.ok ? <p role="alert">{result.error}</p>
          : job ? <DepartmentImportResult batch={result.data.batches[0]} labels={result.data.labels} />
            : history ? <DepartmentImportHistory batches={result.data.batches} />
              : <DepartmentImport labels={result.data.labels} />}
      </div>
    </UserFrame>
  );
}
