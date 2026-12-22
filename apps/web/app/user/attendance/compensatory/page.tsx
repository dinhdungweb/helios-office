import { notFound } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { CompensationBoard, type CompensationReport } from "@/components/attendance/compensation-board";
import { getRequestAccess } from "@/lib/request-api";
import { leaveReportRequest } from "@/lib/leave-report-api";

export default async function CompensationPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string; employeeId?: string; q?: string }>;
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
    if (params.q) query.set("q", params.q);
  }
  const [report, previous] = await Promise.all([
    leaveReportRequest<CompensationReport>("/compensatory?" + query),
    params.employeeId && Number(year) > 2000
      ? leaveReportRequest<CompensationReport>(
          "/compensatory?" + new URLSearchParams({ year: String(Number(year) - 1), employeeId: params.employeeId }),
        )
      : null,
  ]);
  return (
    <UserFrame
      activeModule="attendance"
      sidebarItem="leave"
      title="Bảng tổng hợp nghỉ bù"
      quickCreateAction={false}
      search={
        !params.employeeId ? (
          <form role="search" className="user-top-search">
            <input name="year" type="hidden" value={year} />
            {params.month && <input type="hidden" name="month" value={params.month} />}
            <input
              type="search"
              aria-label="Tìm theo tên hoặc mã nhân sự"
              placeholder="Tìm kiếm"
              name="q"
              defaultValue={params.q}
            />
          </form>
        ) : (
          false
        )
      }
    >
      {report.ok ? (
        <CompensationBoard
          key={query.toString()}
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
