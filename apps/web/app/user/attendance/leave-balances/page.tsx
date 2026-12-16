import { notFound } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { LeaveReportBoard } from "@/components/attendance/leave-report-board";
import { LeaveReportSearch } from "@/components/attendance/leave-report-search";
import { getRequestAccess } from "@/lib/request-api";
import { getLeaveReport, getLeaveReportOptions } from "@/lib/leave-report-api";

export default async function AttendanceLeaveBalancesPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | undefined>>;
}) {
  const access = await getRequestAccess();
  if (!access.canViewBalances) notFound();
  const params = (await searchParams) ?? {};
  const query = new URLSearchParams({ limit: "50" });
  for (const key of ["year", "month", "q", "page", "sort", "order", "filter"])
    if (params[key]) query.set(key, params[key]!);
  const [report, metadata] = await Promise.all([
    getLeaveReport(query),
    getLeaveReportOptions(),
  ]);
  const options = metadata.ok
    ? metadata.data
    : { departmentId: [], positionId: [], jobTitleId: [] };
  return (
    <UserFrame
      activeModule="attendance"
      sidebarItem="leave"
      title={
        report.ok && report.data.month
          ? "Danh sách nghỉ phép theo tháng"
          : "Bảng tổng hợp phép"
      }
      search={
        <LeaveReportSearch
          key={`${params.month}-${params.q}-${params.filter}`}
          options={options}
        />
      }
    >
      <>
        {report.ok ? (
          <LeaveReportBoard
            key={query.toString()}
            data={report.data}
            canAdjust={access.canManageLeave}
            options={options}
          />
        ) : (
          <StateBlock tone="error" title="Chưa tải được bảng phép">
            {report.error}
          </StateBlock>
        )}
      </>
    </UserFrame>
  );
}
