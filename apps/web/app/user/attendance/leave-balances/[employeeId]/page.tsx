import { notFound } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { getRequestAccess } from "@/lib/request-api";
import { isLeaveEmployeeId } from "@/lib/leave-report-format";
import { leaveReportRequest } from "@/lib/leave-report-api";
import {
  PersonalLeave,
  type PersonalReport,
} from "@/components/attendance/personal-leave";

export default async function PersonalLeavePage({
  params,
}: {
  params: Promise<{ employeeId: string }>;
}) {
  const access = await getRequestAccess();
  if (!access.canViewBalances) notFound();
  const { employeeId } = await params;
  if (!isLeaveEmployeeId(employeeId)) notFound();
  const result = await leaveReportRequest<PersonalReport>(
    "/" + encodeURIComponent(employeeId) + "/detail",
  );
  return (
    <UserFrame
      activeModule="attendance"
      sidebarItem="leave"
      title="Bảng tổng hợp phép"
    >
      {result.ok ? (
        <PersonalLeave data={result.data} canAdjust={access.canManageLeave && result.data.canAdjust === true} />
      ) : (
        <StateBlock tone="error" title="Chưa tải được chi tiết nghỉ phép">
          {result.error}
        </StateBlock>
      )}
    </UserFrame>
  );
}
