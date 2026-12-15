import {OvertimeOpeningImport} from "@/components/attendance/overtime-opening-import";
import {getAttendanceTemplateReport} from "@/lib/attendance-template-actions";
import { notFound } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { TimesheetWorkdayImport } from "@/components/attendance/timesheet-workday-import";
import { TIMESHEET_IMPORTS, type TimesheetImportType } from "@/components/attendance/timesheet-imports";
import { getImportFieldsAction } from "@/lib/import-export-actions";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";

function currentMonth() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()).slice(0, 7);
}

// AT-40: Chấm công → Import (?type= picks one of the Trial import kinds), for people who may change attendance days.
export default async function TimesheetImportPage({ searchParams }: { searchParams?: Promise<{ month?: string; type?: string;template?:string }> }) {
  const user = await getCurrentSessionUserOrSignOut();
  const account = user?.account;
  if (!(account?.adminRole === "system_admin" || account?.effectivePermissionKeys?.includes("permission.attendance.manage"))) notFound();
  const params = (await searchParams) ?? {};
  const month = params.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month) ? params.month : currentMonth();
  const type: TimesheetImportType = params.type && params.type in TIMESHEET_IMPORTS ? params.type as TimesheetImportType : "attendance-workdays";
  const report=params.template?await getAttendanceTemplateReport(params.template,month,1,""):null;
  if(params.template&&(!report?.ok||report.data.period?.lockedAt||account?.adminRole!=="system_admin"&&report.data.template.createdById!==account?.id))notFound();
  const template=report?.ok?{id:report.data.template.id,name:report.data.template.name,from:report.data.from,to:report.data.to}:undefined;
  if(params.type==="overtime_opening")return (
    <UserFrame activeModule="attendance" sidebarItem="timesheet" title="Import số dư giờ làm thêm lũy kế">
      <OvertimeOpeningImport month={month} current={currentMonth()} templateId={template?.id}/>
    </UserFrame>
  );
  const fields = TIMESHEET_IMPORTS[type].mapping ? await getImportFieldsAction(type) : null;
  return (
    <UserFrame activeModule="attendance" sidebarItem="timesheet" title={TIMESHEET_IMPORTS[type].title}>
      <TimesheetWorkdayImport key={type+(template?.id??"")} template={template} month={month} type={type} fields={fields?.ok ? fields.data : []} />
    </UserFrame>
  );
}
