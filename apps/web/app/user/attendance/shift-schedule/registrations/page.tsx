import machine from "@/components/attendance/attendance-machines.module.css";
import { ShiftSearch, ShiftShortcuts } from "@/components/hcns/shift-search";
import { RegistrationExport } from "@/components/hcns/shift-planning-export";
import { PlanningPagination, PlanningSettingsLink, PlanningSort } from "@/components/hcns/shift-planning-controls";
import styles from "@/components/hcns/shift-planning.module.css";
import { RegistrationMonth, RegistrationRows } from "@/components/hcns/shift-registration-grid";
import { StateBlock } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { ATTENDANCE_READ } from "@/lib/attendance-module";
import { formatDate } from "@/lib/request-format";
import { SHIFT_REGISTRATIONS_PATH, SHIFT_SETUP_PERMISSION, planningMonth, type PlanningPage, type RegistrationRow } from "@/lib/shift-planning";
import { addCalendarDays, monthRange } from "@/lib/shift-format";
import { fetchPlanning } from "@/lib/shift-planning-api";
import { REGISTRATION_SEARCH_DEFAULTS, registrationSearchFields } from "@/lib/shift-search-fields";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

const SHORTCUTS = "attendance.shift-registrations.shortcuts";

const sortFields = ["employee", "department", "position"];
const weekdays = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

export default async function ShiftRegistrationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, user] = await Promise.all([searchParams, getCurrentSessionUserOrSignOut()]);
  const month = planningMonth(typeof params.month === "string" ? params.month : undefined);
  const query = new URLSearchParams({ month });
  if (typeof params.q === "string" && params.q.trim()) query.set("q", params.q.trim().slice(0, 160));
  if (typeof params.filter === "string" && params.filter.length <= 24000) query.set("filter", params.filter);
  if (typeof params.sort === "string" && sortFields.includes(params.sort)) query.set("sort", params.sort);
  if (params.direction === "asc" || params.direction === "desc") query.set("direction", params.direction);
  if (typeof params.page === "string" && /^[1-9]\d{0,5}$/.test(params.page)) query.set("page", params.page);

  const admin = user?.account?.adminRole === "system_admin";
  const keys = new Set(user?.account?.effectivePermissionKeys ?? []);
  const allowed = admin || ATTENDANCE_READ.some((key) => keys.has(key));
  const result = allowed ? await fetchPlanning<PlanningPage<RegistrationRow>>("registrations", query) : { error: "Bạn không có quyền xem bảng đăng ký ca." };
  const data = result.data;
  const { from, to } = monthRange(`${month}-01`);
  const dates = Array.from({ length: Number(to.slice(-2)) }, (_, index) => addCalendarDays(from, index));
  const search = <ShiftSearch key={query.toString()} path={SHIFT_REGISTRATIONS_PATH} label="Tìm nhân sự đăng ký ca" fields={registrationSearchFields(data?.options)} defaults={REGISTRATION_SEARCH_DEFAULTS} shortcuts={SHORTCUTS} />;
  // Trial shades Sunday a little darker than Saturday.
  const weekend = (date: string) => ({ 0: styles.sunday, 6: styles.weekend } as Record<number, string>)[new Date(date).getUTCDay()] ?? "";

  return <UserFrame activeModule="attendance" sidebarItem="schedule" title="Bảng đăng ký ca"
    search={allowed ? search : undefined}>
    <main className={`${styles.workspace} ${styles.fullHeight} shift-schedule-page`} aria-label="Bảng đăng ký ca">
      {data ? <>
        <div className={styles.toolbar}>
          <div className={styles.toolbarTitle}>
            <h2 className={styles.periodTitle}>Bảng đăng ký ca từ {formatDate(from)} đến {formatDate(to)}</h2>
          </div>
          <ToolbarMenu className={styles.actions} aria-label="Công cụ bảng đăng ký" role="group">
            <RegistrationMonth key={month} month={month} query={query.toString()} />
            <ShiftShortcuts scope={SHORTCUTS} path={SHIFT_REGISTRATIONS_PATH} />
            <RegistrationExport query={query.toString()} />
            {(admin || keys.has(SHIFT_SETUP_PERMISSION)) && <PlanningSettingsLink />}
          </ToolbarMenu>
        </div>
        <div className={machine.mobileSearch}>{search}</div>
        <PlanningPagination data={data} path={SHIFT_REGISTRATIONS_PATH} query={query} />
        <div className={styles.tableArea}>
          <RegistrationRows rows={data.items} dates={dates} offset={(data.page - 1) * data.limit} header={<thead>
            <tr>
              <th scope="col" rowSpan={2} className={styles.rowNumber}>STT</th>
              <PlanningSort path={SHIFT_REGISTRATIONS_PATH} query={query} field="employee" defaultSort="employee" rowSpan={2} className={styles.code}>Mã NV</PlanningSort>
              <th scope="col" rowSpan={2} className={styles.name}>Họ và tên</th>
              <PlanningSort path={SHIFT_REGISTRATIONS_PATH} query={query} field="department" defaultSort="employee" rowSpan={2} className={styles.registrationDepartment}>Phòng ban</PlanningSort>
              <PlanningSort path={SHIFT_REGISTRATIONS_PATH} query={query} field="position" defaultSort="employee" rowSpan={2} className={styles.registrationPosition}>Vị trí</PlanningSort>
              {dates.map((date) => {
                const weekday = new Date(date).getUTCDay();
                return <th key={date} className={`${styles.day} ${weekend(date)}`} aria-hidden="true">{weekdays[weekday]}</th>;
              })}
            </tr>
            <tr>
              {dates.map((date) => <th key={date} className={`${styles.day} ${weekend(date)}`}
                scope="col" aria-label={formatDate(date)} title={formatDate(date)}>{date.slice(8)}</th>)}
            </tr>
          </thead>} />
        </div>
      </> : <div className={styles.tableArea}><StateBlock tone="error" title="Chưa mở được Bảng đăng ký ca">{result.error}</StateBlock></div>}
    </main>
  </UserFrame>;
}
