import { TimesheetSearch } from "@/components/attendance/timesheet-controls";
import styles from "@/components/attendance/timesheet.module.css";
import { TimesheetBoard } from "@/components/attendance/timesheet-board";
import { TimesheetReportPage } from "@/components/attendance/timesheet-report-page";
import { UserFrame } from "@/components/user/user-frame";
import { resolveAttendanceMonth } from "@/lib/attendance-api";
import { canEditAttendance, canLockAttendancePeriods, canManageConfirmation } from "@/lib/attendance-module";
import { getTimesheetData } from "@/lib/timesheet-api";

type TimesheetPageProps = {
  searchParams?: Promise<{ month?: string; department?: string; q?: string; page?: string; tab?: string; template?: string; view?: string }>;
};

export default async function TimesheetPage({ searchParams }: TimesheetPageProps) {
  const params = await searchParams;
  const month = resolveAttendanceMonth(params?.month);
  const page = Math.max(1, Math.floor(Number(params?.page) || 1));
  const q = params?.q ?? "";
  if (params?.view !== "period" && !params?.department) {
    return <TimesheetReportPage template={params?.template} month={month} page={page} q={q} detail={params?.tab === "detail"} />;
  }

  // A calendar month's confirmation and lock are independent of template periods.
  // Preserve links with the legacy department filter in this view.
  const departmentId = params?.department ?? "";
  const [data, canEdit, canLock, canConfirm] = await Promise.all([
    getTimesheetData({ month, departmentId: departmentId || undefined, q, page }),
    canEditAttendance(), canLockAttendancePeriods(), canManageConfirmation()
  ]);
  const departments = data.source === "api" ? data.departments : [];
  const department = departments.find(item => item.id === departmentId);
  return <UserFrame activeModule="attendance" sidebarItem="timesheet"
    title={<span className={styles.heading}>Kỳ công tháng {month.slice(5)}/{month.slice(0, 4)}{department && ` · ${department.name}`}
      {data.source === "api" && <small>Tiến trình tính công: {data.sheet.progress ?? 100}%</small>}</span>}
    search={<TimesheetSearch month={month} department={departmentId} q={q} departments={departments} />}>
    <main className={styles.page} aria-label="Quản lý kỳ công tháng">
      <TimesheetBoard canConfirm={canConfirm} canEdit={canEdit} canLock={canLock} data={data}
        departmentId={departmentId} key={`${month}-${departmentId}-${q}`} q={q} />
    </main>
  </UserFrame>;
}
