import { notFound } from "next/navigation";
import { getRequestAccess } from "@/lib/request-api";
import {
  getLeaveImportHistories,
  leaveReportRequest,
} from "@/lib/leave-report-api";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import {
  LeaveReportImportHistories,
  LeaveImportDetailView,
  type LeaveImportDetail,
} from "@/components/attendance/leave-report-import";
export default async function LeaveReportHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ job?: string }>;
}) {
  if (!(await getRequestAccess()).canManageLeave) notFound();
  const { job } = await searchParams;
  if (job) {
    const detail = await leaveReportRequest<LeaveImportDetail>(
      "/import-histories/" + encodeURIComponent(job),
    );
    return (
      <UserFrame activeModule="attendance" sidebarItem="leave" title="">
        {detail.ok ? (
          <LeaveImportDetailView data={detail.data} />
        ) : (
          <StateBlock tone="error" title="Chưa tải được chi tiết">
            {detail.error}
          </StateBlock>
        )}
      </UserFrame>
    );
  }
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
