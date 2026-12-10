import { notFound } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { TimesheetWorkdayImport } from "@/components/attendance/timesheet-workday-import";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";

function currentMonth() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()).slice(0, 7);
}

// AT-40: Chấm công → Import → Import công ngày, for people who may change attendance days.
export default async function TimesheetImportPage({ searchParams }: { searchParams?: Promise<{ month?: string }> }) {
  const user = await getCurrentSessionUserOrSignOut();
  const account = user?.account;
  if (!(account?.adminRole === "system_admin" || account?.effectivePermissionKeys?.includes("permission.attendance.manage"))) notFound();
  const params = (await searchParams) ?? {};
  const month = params.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month) ? params.month : currentMonth();
  return (
    <UserFrame activeModule="attendance" sidebarItem="timesheet" title="Import công ngày">
      <TimesheetWorkdayImport month={month} />
    </UserFrame>
  );
}
