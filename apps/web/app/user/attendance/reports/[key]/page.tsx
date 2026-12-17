import { reportPeriod, scrollingReports } from "@/lib/attendance-report-display";
import { notFound } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { ErrorState } from "@/components/ui/primitives";
import { AttendanceReportView } from "@/components/attendance/attendance-reports";
import { getAttendanceReport, getAttendanceReportCatalog } from "@/lib/attendance-report-actions";
import { listAttendanceTemplates } from "@/lib/attendance-template-actions";
import { REPORTS_WITH_BOARD } from "@/lib/attendance-report-types";

const day = (value?: string) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined);
const recordId = (value?: string) => (value && /^[A-Za-z0-9_-]{1,100}$/.test(value) ? value : undefined);

// AT-39: one attendance report with 1Office's Xem theo / Bộ lọc / Export / Người xem toolbar.
export default async function AttendanceReportPage({ params, searchParams }: {
  params: Promise<{ key: string }>;
  searchParams?: Promise<Record<string, string | undefined>>;
}) {
  const { key } = await params;
  const query = (await searchParams) ?? {};
  const catalog = await getAttendanceReportCatalog();
  if (!catalog.ok && catalog.status === 403) notFound();
  const item = catalog.ok ? catalog.data.items.find((entry) => entry.key === key) : undefined;
  if (catalog.ok && !item) notFound();
  const templateId = REPORTS_WITH_BOARD.has(key) ? recordId(query.templateId) : undefined;
  const filters = {
    from: day(query.from), to: day(query.to),
    month: query.month && /^\d{4}-\d{2}$/.test(query.month) ? query.month : undefined,
    viewBy: key==="overtime-total"?(query.viewBy==="year"?"year" as const:query.viewBy==="quarter"?"quarter" as const:"month" as const):undefined,
    workStatus: key === "overtime-actual" ? query.workStatus === "yes" ? "yes" as const : query.workStatus === "no" ? "no" as const : undefined : undefined,
    positionId: ["leave", "absence", "overtime", "overtime-actual", "late", "early", "summary"].includes(key) ? recordId(query.positionId) : undefined,
    departmentIds: query.departmentIds || recordId(query.departmentId), templateId,
    limit: scrollingReports.has(key) && !(Number(query.page) > 1) ? 200 : undefined,
    q: query.q?.slice(0, 100), page: Math.max(1, Number(query.page) || 1)
  };
  const [report, templates] = await Promise.all([
    getAttendanceReport(key, filters),
    REPORTS_WITH_BOARD.has(key) ? listAttendanceTemplates("active", "", 1) : Promise.resolve(null)
  ]);
  const title = report.ok
    ? report.data.heading + " " + reportPeriod(report.data.month, report.data.from, report.data.to, filters.viewBy)
    : item?.title ?? "Báo cáo chấm công";
  return (
    <UserFrame activeModule="attendance" sidebarItem="reports" quickCreateAction={false} title={title}>
      {catalog.ok && item && report.ok ? (
        <AttendanceReportView
          key={JSON.stringify([key, filters, report.data.total, report.data.from, report.data.to])}
          data={report.data}
          item={item}
          canManage={catalog.data.canManage}
          people={catalog.data.people}
          templatePages={templates?.ok ? templates.data.pageCount : null}
          templates={templates?.ok ? templates.data.items.map((template) => ({ id: template.id, name: template.name })) : []}
          templateId={templateId ?? ""}
          query={{ positionId: filters.positionId, workStatus:filters.workStatus, from:filters.from, to:filters.to, viewBy:filters.viewBy,departmentIds: filters.departmentIds ?? "", q: filters.q ?? "" }}
        />
      ) : (
        <ErrorState title="Không tải được báo cáo">{!catalog.ok ? catalog.error : !report.ok ? report.error : "Không tìm thấy báo cáo."}</ErrorState>
      )}
    </UserFrame>
  );
}
