import { redirect } from "next/navigation";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getAutomaticBatches } from "@/lib/automatic-attendance-actions";
import { UserFrame } from "@/components/user/user-frame";
import {
  AutomaticImport,
  AutomaticImportResults,
} from "@/components/attendance/automatic-import";
import styles from "@/components/attendance/attendance-machines.module.css";

export default async function AutomaticImportPage({
  searchParams,
}: {
  searchParams: Promise<{ job?: string; history?: string }>;
}) {
  const user = await getCurrentSessionUserOrSignOut();
  if (
    user?.account?.adminRole !== "system_admin" &&
    !user?.account?.effectivePermissionKeys?.includes(
      "permission.attendance-timesheets.manage",
    )
  )
    redirect("/user/attendance");
  const { job, history } = await searchParams;
  const results =
    job || history === "1" ? await getAutomaticBatches(job) : null;
  return (
    <UserFrame activeModule="attendance" sidebarItem="timesheet" title="">
      <main className={results ? styles.page : styles.importShell}>
        {!results ? (
          <AutomaticImport />
        ) : results.ok ? (
          <AutomaticImportResults batches={results.data} job={job} />
        ) : (
          <p role="alert">{results.error}</p>
        )}
      </main>
    </UserFrame>
  );
}
