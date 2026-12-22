import { notFound } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { CompensationBoard, type CompensationReport } from "@/components/attendance/compensation-board";
import { DaysOffQuick, DaysOffSearch } from "@/components/attendance/days-off-search";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getHolidayList } from "@/lib/shift-api";
import { getRequestAccess } from "@/lib/request-api";
import { leaveReportRequest } from "@/lib/leave-report-api";

export default async function CompensationPage({
  searchParams,
}: {
  searchParams: Promise<{
    year?: string;
    month?: string;
    employeeId?: string;
    q?: string;
    filter?: string;
    add?: string;
  }>;
}) {
  if (!(await getRequestAccess()).canViewBalances) notFound();
  const params = await searchParams;
  const year =
    params.year ||
    new Intl.DateTimeFormat("en", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" }).format(new Date());
  const query = new URLSearchParams({ year });
  if (params.employeeId) query.set("employeeId", params.employeeId);
  else {
    if (params.month) query.set("month", params.month);
    if (params.q && !params.filter) query.set("q", params.q);
  }
  const [report, previous, account, days] = await Promise.all([
    leaveReportRequest<CompensationReport>("/compensatory?" + query),
    params.employeeId && Number(year) > 2000
      ? leaveReportRequest<CompensationReport>(
          "/compensatory?" + new URLSearchParams({ year: String(Number(year) - 1), employeeId: params.employeeId }),
        )
      : null,
    getCurrentSessionUserOrSignOut(),
    getHolidayList(),
  ]);
  return (
    <UserFrame
      activeModule="attendance"
      sidebarItem="leave"
      title="Bảng tổng hợp nghỉ bù"
      quickCreateAction={
        report.ok && !params.employeeId && report.data.items.some((r) => r.editable) ? (
          <DaysOffQuick holiday={!!days?.canCreate} compensation />
        ) : (
          false
        )
      }
      search={
        !params.employeeId && report.ok ? (
          <DaysOffSearch
            storage={account?.account?.id ?? ""}
            q={params.q}
            fields={[
              {
                key: "dept",
                title: "Phòng ban",
                options: report.data.items.map((r) => r.employee.department?.name ?? ""),
              },
              {
                key: "position",
                title: "Vị trí",
                options: report.data.items.map((r) => r.employee.position?.name ?? ""),
              },
              {
                key: "status",
                title: "Trạng thái",
                options: ["Đang làm việc", "Đang tiếp nhận", "Đang nghỉ việc", "Đã nghỉ việc"],
              },
              { key: "end", title: "Ngày thôi việc" },
            ]}
          />
        ) : (
          false
        )
      }
    >
      {report.ok ? (
        <CompensationBoard
          key={JSON.stringify(params)}
          filter={params.filter}
          add={params.add === "1" && !params.employeeId}
          data={report.data}
          previous={previous?.ok ? previous.data : undefined}
          person={params.employeeId}
          q={params.q}
        />
      ) : (
        <StateBlock tone="error" title="Không tải được bảng nghỉ bù">
          {report.error}
        </StateBlock>
      )}
    </UserFrame>
  );
}
