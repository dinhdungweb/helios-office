import Link from "next/link";
import { MealReportExport } from "@/components/attendance/meal-report-export";
import { PlanningPagination, PlanningSearch, PlanningSettingsLink, PlanningSort, planningHref } from "@/components/hcns/shift-planning-controls";
import styles from "@/components/hcns/shift-planning.module.css";
import { RegistrationMonth, RegistrationRows } from "@/components/hcns/shift-registration-grid";
import { StateBlock } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { ATTENDANCE_READ } from "@/lib/attendance-module";
import { formatDate, REQUEST_STATUS_LABEL } from "@/lib/request-format";
import { registrationsByDate, SHIFT_REGISTRATIONS_PATH, SHIFT_SETUP_PERMISSION, planningMonth, type PlanningPage, type RegistrationRow } from "@/lib/shift-planning";
import { addCalendarDays, monthRange } from "@/lib/shift-format";
import { fetchPlanning } from "@/lib/shift-planning-api";

const statuses = ["pending", "approved", "returned", "rejected", "cancelled"] as const;
const sortFields = ["employee", "department", "position"];
const weekdays = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

export default async function ShiftRegistrationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, user] = await Promise.all([searchParams, getCurrentSessionUserOrSignOut()]);
  const month = planningMonth(typeof params.month === "string" ? params.month : undefined);
  const query = new URLSearchParams({ month });
  if (typeof params.q === "string" && params.q.trim()) query.set("q", params.q.trim().slice(0, 160));
  if (typeof params.status === "string" && statuses.some((status) => status === params.status)) query.set("status", params.status);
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
  const tabs = [{ key: "", label: "Tất cả" }, ...statuses.map((key) => ({ key, label: REQUEST_STATUS_LABEL[key] }))];

  return <UserFrame activeModule="attendance" sidebarItem="schedule" title="Bảng đăng ký ca"
    search={allowed ? <PlanningSearch action={SHIFT_REGISTRATIONS_PATH} query={query} label="Tìm nhân sự đăng ký ca" /> : undefined}>
    <main className={styles.page} aria-label="Bảng đăng ký ca">
      {data ? <section className={styles.panel} aria-labelledby="registration-grid-heading">
        <div className={styles.toolbar}>
          <h1 id="registration-grid-heading">Đăng ký ca · {month.slice(5)}/{month.slice(0, 4)}</h1>
          <div className={styles.actions}>
            <RegistrationMonth key={month} month={month} query={query.toString()} />
            <MealReportExport sheetName="Đăng ký ca" label="Xuất trang" fileName={`dang-ky-ca-${month}.xlsx`} headers={["Mã NV", "Họ và tên", "Phòng ban", "Vị trí", ...dates.map(formatDate)]}
              rows={data.items.map(({ employee, entries }) => {
                const byDay = registrationsByDate(entries);
                return [employee.code, employee.fullName, employee.department.name, employee.position?.name ?? "",
                  ...dates.map((date) => byDay.get(date)?.map((entry) => `${entry.code} (${REQUEST_STATUS_LABEL[entry.status]})`).join("; ") ?? "")];
              })} />
            {(admin || keys.has(SHIFT_SETUP_PERMISSION)) && <PlanningSettingsLink />}
            {user?.account?.employeeId && <Link className="primary-button" href="/user/requests/new?type=shift-registration">Tạo đơn đăng ký ca</Link>}
          </div>
        </div>
        <nav className={styles.tabs} aria-label="Trạng thái đăng ký">
          {tabs.map(({ key, label }) => <Link key={key} className={styles.tab} aria-current={(query.get("status") ?? "") === key ? "page" : undefined}
            href={planningHref(SHIFT_REGISTRATIONS_PATH, query, { status: key, page: undefined })}>{label}</Link>)}
        </nav>
        <PlanningPagination data={data} path={SHIFT_REGISTRATIONS_PATH} query={query} />
        <div className={styles.tableWrap} tabIndex={0} aria-label="Bảng đăng ký ca có thể cuộn ngang">
          <table className={styles.table}>
            <thead><tr>
              <th scope="col">STT</th>
              <PlanningSort path={SHIFT_REGISTRATIONS_PATH} query={query} field="employee" defaultSort="employee" className={styles.code}>Mã NV</PlanningSort>
              <th scope="col" className={styles.name}>Họ và tên</th>
              <PlanningSort path={SHIFT_REGISTRATIONS_PATH} query={query} field="department" defaultSort="employee">Phòng ban</PlanningSort>
              <PlanningSort path={SHIFT_REGISTRATIONS_PATH} query={query} field="position" defaultSort="employee">Vị trí</PlanningSort>
              {dates.map((date) => {
                const weekday = new Date(date).getUTCDay();
                return <th key={date} scope="col" className={`${styles.day} ${weekday === 0 || weekday === 6 ? styles.weekend : ""}`} title={formatDate(date)}>
                  {date.slice(8)}<small>{weekdays[weekday]}</small>
                </th>;
              })}
            </tr></thead>
            <RegistrationRows rows={data.items} dates={dates} offset={(data.page - 1) * data.limit} />
          </table>
        </div>
      </section> : <StateBlock tone="error" title="Chưa mở được Bảng đăng ký ca">{result.error}</StateBlock>}
    </main>
  </UserFrame>;
}
