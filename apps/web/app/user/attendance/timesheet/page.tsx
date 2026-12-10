import {listAttendanceTemplates} from "@/lib/attendance-template-actions";
import { TimesheetSearch } from "@/components/attendance/timesheet-controls";
import styles from "@/components/attendance/timesheet.module.css";
import { TimesheetBoard } from "@/components/attendance/timesheet-board";
import { UserFrame } from "@/components/user/user-frame";
import { resolveAttendanceMonth } from "@/lib/attendance-api";
import { canEditAttendance, canLockAttendancePeriods, canManageConfirmation } from "@/lib/attendance-module";
import { getTimesheetData } from "@/lib/timesheet-api";

type TimesheetPageProps = {
  searchParams?: Promise<{ month?: string; department?: string; q?: string; page?: string; tab?: string }>;
};

// "Công → Bảng chấm công" (AT-16), like 1Office's monthly timesheet; cells open the day for
// details and manual changes (AT-15).
export default async function TimesheetPage({ searchParams }: TimesheetPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const month = resolveAttendanceMonth(params?.month);
  const page = Math.max(1, Number(params?.page) || 1);
  const [data, canEdit, canLock, canConfirm, templates] = await Promise.all([
    getTimesheetData({ month, departmentId: params?.department, q: params?.q, page }),
    canEditAttendance(),
    canLockAttendancePeriods(),
    canManageConfirmation(),
    listAttendanceTemplates("active","",1)
  ]);

  const departmentName = data.source === "api" ? data.departments.find((item) => item.id === params?.department)?.name ?? "toàn công ty" : "";
  const date = (value: string) => value.split("-").reverse().join("/");
  return (
    <UserFrame activeModule="attendance" sidebarItem="timesheet" title={
      <span className={styles.heading}>Bảng chấm công {departmentName}{data.source === "api" ? ` từ ${date(data.sheet.from)} đến ${date(data.sheet.to)}` : ""}
        {data.source === "api" ? <small>{data.sheet.period.status === "locked" ? "Kỳ công đã chốt" : "Kỳ công đang mở"}</small> : null}
      </span>
    } search={<TimesheetSearch month={month} department={params?.department ?? ""} q={params?.q ?? ""} tab={params?.tab} departments={data.source === "api" ? data.departments : []} />}>
      <main className={styles.page} aria-label="Bảng chấm công">
        <TimesheetBoard canConfirm={canConfirm} canEdit={canEdit} canLock={canLock} data={data} departmentId={params?.department ?? ""} key={`${month}-${params?.department ?? ""}-${params?.q ?? ""}`} q={params?.q ?? ""} templates={templates.ok?templates.data.items.map(t=>({id:t.id,name:t.name})):[]} />
      </main>
    </UserFrame>
  );
}
