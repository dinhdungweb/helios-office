import { ShiftSearch } from "@/components/hcns/shift-search";
import { SCHEDULE_SHORTCUTS, scheduleSearchFields } from "@/lib/shift-search-fields";
import { parseScheduleFilter, scheduleTemplateIds } from "@/lib/shift-schedule-filter";
import styles from "@/components/hcns/shift-schedule.module.css";
import { ShiftScheduleBoard } from "@/components/hcns/shift-schedule-board";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getScheduleData, getShiftPatterns } from "@/lib/shift-api";
import { fetchPlanning } from "@/lib/shift-planning-api";
import { addCalendarDays, mondayOf, monthRange } from "@/lib/shift-format";

type ShiftSchedulePageProps = {
  searchParams?: Promise<{ from?: string; department?: string; view?: string; q?: string; template?: string; filter?: string }>;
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
    getScheduleData(range.from, range.to, templateId, scheduleTemplateIds(parseScheduleFilter(params?.filter))), getShiftPatterns(), getCurrentSessionUserOrSignOut(),
    fetchPlanning<{ id: string; name: string }[]>("templates", new URLSearchParams())
  ]);
  const templates = options.data ?? [];
  const selectedTemplate = templates.find(({ id }) => id === templateId);
  const canManage = user?.account?.adminRole === "system_admin" || Boolean(user?.account?.effectivePermissionKeys?.includes("permission.attendance-timesheets.manage"));
  const employees = data.source === "api" ? data.grid.employees : [];
  const optionsOf = (items: Array<{ id: string; name: string } | null | undefined>) =>
    [...new Map(items.flatMap((item) => item ? [[item.id, item] as const] : [])).values()].sort((left, right) => left.name.localeCompare(right.name, "vi"));
  const fields = scheduleSearchFields({
    templateId: templates,
    departmentId: optionsOf(employees.map(({ department }) => department)),
    positionId: optionsOf(employees.map(({ position }) => position)),
    jobTitleId: optionsOf(employees.map(({ jobTitle }) => jobTitle)),
    shiftId: data.source === "api" ? optionsOf(data.grid.shifts.map(({ id, code, name }) => ({ id, name: code === name ? name : `${code} · ${name}` }))) : []
  });
  const searchKey = [range.from, view, templateId, params?.department, params?.q, params?.filter].join("|");
  const search = <ShiftSearch key={searchKey} path="/user/attendance/shift-schedule" label="Tìm nhân sự phân ca" fields={fields} shortcuts={SCHEDULE_SHORTCUTS} month={range.from.slice(0, 7)} />;

  return (
    <UserFrame activeModule="attendance" sidebarItem="schedule" moduleQuickCreateKeys={canManage ? ["attendance-shift-assignment"] : []} title={selectedTemplate ? `Bảng phân ca ${selectedTemplate.name}` : "Bảng phân ca"} search={search}>
      <main className={`${styles.page} shift-schedule-page`} aria-label="Phân ca">
        <ShiftScheduleBoard key={searchKey} filter={params?.filter ?? ""} search={search} data={data} departmentId={params?.department ?? ""} patterns={patterns} view={view} templateId={templateId} templates={templates} q={params?.q ?? ""} today={todayInVietnam()} canManage={canManage} />
      </main>
    </UserFrame>
  );
}
