import { ScheduleSearch } from "@/components/hcns/shift-schedule-controls";
import styles from "@/components/hcns/shift-schedule.module.css";
import { ShiftScheduleBoard } from "@/components/hcns/shift-schedule-board";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getScheduleData, getShiftPatterns } from "@/lib/shift-api";
import { fetchPlanning } from "@/lib/shift-planning-api";
import { addCalendarDays, mondayOf, monthRange } from "@/lib/shift-format";

type ShiftSchedulePageProps = {
  searchParams?: Promise<{ from?: string; department?: string; view?: string; q?: string; template?: string }>;
};

function todayInVietnam() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
}

// "Công → Phân ca" (AT-07, AT-08), like 1Office's Chấm công → Phân ca. Shown to people whose
// permissions allow reading the schedule; the API applies their data scope.
export default async function ShiftSchedulePage({ searchParams }: ShiftSchedulePageProps) {
  const params = searchParams ? await searchParams : undefined;
  const requested = params?.from && /^\d{4}-\d{2}-\d{2}$/.test(params.from) ? params.from : todayInVietnam();
  // Month view like 1Office's "Phân ca"; week view for day-to-day edits.
  const view = params?.view === "week" ? "week" : "month";
  const range = view === "month" ? monthRange(requested) : { from: mondayOf(requested), to: addCalendarDays(mondayOf(requested), 6) };
  const templateId = typeof params?.template === "string" ? params.template.slice(0, 100) : "";
  const [data, patterns, user, options] = await Promise.all([
    getScheduleData(range.from, range.to, templateId), getShiftPatterns(), getCurrentSessionUserOrSignOut(),
    fetchPlanning<{ id: string; name: string }[]>("templates", new URLSearchParams())
  ]);
  const templates = options.data ?? [];
  const selectedTemplate = templates.find(({ id }) => id === templateId);
  const canManage = user?.account?.adminRole === "system_admin" || Boolean(user?.account?.effectivePermissionKeys?.includes("permission.attendance-timesheets.manage"));
  const departments = data.source === "api" ? [...new Map(data.grid.employees.map((employee) => [employee.department.id, employee.department])).values()] : [];

  return (
    <UserFrame activeModule="attendance" sidebarItem="schedule" moduleQuickCreateKeys={canManage ? ["attendance-shift-assignment"] : []} title={selectedTemplate ? `Bảng phân ca · ${selectedTemplate.name}` : "Bảng phân ca"} search={<ScheduleSearch key={`${range.from}-${params?.department ?? ""}-${params?.q ?? ""}`} from={range.from} view={view} templateId={templateId} department={params?.department ?? ""} q={params?.q ?? ""} departments={departments} />}>
      <main className={`${styles.page} shift-schedule-page`} aria-label="Phân ca">
        <ShiftScheduleBoard key={`${range.from}-${view}-${params?.department ?? ""}-${params?.q ?? ""}`} data={data} departmentId={params?.department ?? ""} patterns={patterns} view={view} templateId={templateId} templates={templates} q={params?.q ?? ""} canManage={canManage} />
      </main>
    </UserFrame>
  );
}
