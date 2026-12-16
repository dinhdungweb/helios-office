import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { notFound } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { ErrorState } from "@/components/ui/primitives";
import { AttendanceReportList } from "@/components/attendance/attendance-reports";
import { getAttendanceReportCatalog } from "@/lib/attendance-report-actions";

// AT-39: "Chấm công → Báo cáo" like 1Office's Danh sách báo cáo chấm công.
export default async function AttendanceReportsPage() {
  const [catalog, user] = await Promise.all([getAttendanceReportCatalog(), getCurrentSessionUserOrSignOut()]);
  if (!catalog.ok && catalog.status === 403) notFound();
  return (
    <UserFrame activeModule="attendance" sidebarItem="reports" quickCreateAction={false} title="Danh sách báo cáo chấm công">
      {catalog.ok ? <AttendanceReportList accountId={user?.account?.id ?? user?.sub} catalog={catalog.data} /> : <ErrorState title="Không tải được danh sách báo cáo">{catalog.error}</ErrorState>}
    </UserFrame>
  );
}
