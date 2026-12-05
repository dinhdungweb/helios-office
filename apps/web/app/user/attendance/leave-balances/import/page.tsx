import { notFound } from "next/navigation";
import { getRequestAccess } from "@/lib/request-api";
import { UserFrame } from "@/components/user/user-frame";
import { LeaveReportImport } from "@/components/attendance/leave-report-import";
export default async function LeaveReportImportPage() {
  if (!(await getRequestAccess()).canManageLeave) notFound();
  return (
    <UserFrame activeModule="attendance" sidebarItem="leave" title="">
      <LeaveReportImport />
    </UserFrame>
  );
}
