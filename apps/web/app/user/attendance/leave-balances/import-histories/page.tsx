import { notFound } from "next/navigation";
import { getRequestAccess } from "@/lib/request-api";
import { getLeaveImportHistories } from "@/lib/leave-report-api";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { LeaveReportImportHistories } from "@/components/attendance/leave-report-import";
export default async function LeaveReportHistoryPage() {
  if (!(await getRequestAccess()).canManageLeave) notFound();
  const result = await getLeaveImportHistories();
  return (
    <UserFrame activeModule="attendance" sidebarItem="leave" title="">
      {result.ok ? (
        <LeaveReportImportHistories items={result.data} />
      ) : (
        <StateBlock tone="error" title="Chưa tải được lịch sử">
          {result.error}
        </StateBlock>
      )}
    </UserFrame>
  );
}
