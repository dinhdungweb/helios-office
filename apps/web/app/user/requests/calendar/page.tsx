import { LeaveCalendarBoard } from "@/components/user/leave-calendar-board";
import { RequestModuleTabs } from "@/components/user/request-module-tabs";
import { UserFrame } from "@/components/user/user-frame";
import { getLeaveCalendar } from "@/lib/request-api";

type CalendarPageProps = { searchParams?: Promise<{ month?: string; departmentId?: string; view?: string }> };

// LV-25: Đơn từ → Lịch nghỉ.
export default async function LeaveCalendarPage({ searchParams }: CalendarPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const result = await getLeaveCalendar(params?.month, params?.departmentId);

  return (
    <UserFrame activeModule="requests" showSearch title="Lịch nghỉ phòng ban">
      <LeaveCalendarBoard
        calendar={result.ok ? result.data : null}
        loadError={result.ok ? undefined : result.error}
        moduleTabs={<RequestModuleTabs active="calendar" />}
        view={params?.view === "people" ? "people" : "month"}
      />
    </UserFrame>
  );
}
