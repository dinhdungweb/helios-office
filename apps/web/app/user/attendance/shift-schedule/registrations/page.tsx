import Link from "next/link";
import { PlanningMenu } from "@/components/hcns/shift-planning-menu";
import { FunnelSimple, Plus } from "@/lib/icons";
import ui from "@/components/attendance/timesheet.module.css";
import { PlanningExport } from "@/components/hcns/shift-planning-export";
import { PlanningPagination, PlanningSearch, PlanningSettingsLink, PlanningSort, planningHref } from "@/components/hcns/shift-planning-controls";
import styles from "@/components/hcns/shift-planning.module.css";
import { RegistrationMonth, RegistrationRows } from "@/components/hcns/shift-registration-grid";
import { StateBlock } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { ATTENDANCE_READ } from "@/lib/attendance-module";
import { formatDate, REQUEST_STATUS_LABEL } from "@/lib/request-format";
import { SHIFT_REGISTRATIONS_PATH, SHIFT_SETUP_PERMISSION, planningMonth, type PlanningPage, type RegistrationRow } from "@/lib/shift-planning";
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
    <main className={styles.workspace} aria-label="Bảng đăng ký ca">
      {data ? <>
        <div className={styles.toolbar}>
          <div className={styles.toolbarTitle}>
            <h2 className={styles.periodTitle}>Bảng đăng ký ca từ {formatDate(from)} đến {formatDate(to)}</h2>
          </div>
          <div className={styles.actions} aria-label="Công cụ bảng đăng ký" role="group">
            <RegistrationMonth key={month} month={month} query={query.toString()} />
            <PlanningExport kind="registrations" query={query.toString()} />
            {(admin || keys.has(SHIFT_SETUP_PERMISSION)) && <PlanningSettingsLink />}
            {user?.account?.employeeId && <Link className={ui.action} href="/user/requests/new?type=shift-registration"><Plus size={16} aria-hidden="true" />Tạo đơn đăng ký ca</Link>}
          </div>
        </div>
        <PlanningPagination data={data} path={SHIFT_REGISTRATIONS_PATH} query={query}
          trailing={<PlanningMenu label={`Trạng thái · ${tabs.find(({ key }) => key === (query.get("status") ?? ""))?.label ?? "Tất cả"}`} icon={<FunnelSimple size={16} aria-hidden="true" />}>
            {tabs.map(({ key, label }) => <Link key={key} aria-current={(query.get("status") ?? "") === key ? "page" : undefined}
              href={planningHref(SHIFT_REGISTRATIONS_PATH, query, { status: key, page: undefined })}>{label}</Link>)}
          </PlanningMenu>} />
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
                return <th key={date} className={`${styles.day} ${[0, 6].includes(weekday) ? styles.weekend : ""}`} aria-hidden="true">{weekdays[weekday]}</th>;
              })}
            </tr>
            <tr>
              {dates.map((date) => <th key={date} className={`${styles.day} ${[0, 6].includes(new Date(date).getUTCDay()) ? styles.weekend : ""}`}
                scope="col" aria-label={formatDate(date)} title={formatDate(date)}>{date.slice(8)}</th>)}
            </tr>
          </thead>} />
        </div>
      </> : <div className={styles.tableArea}><StateBlock tone="error" title="Chưa mở được Bảng đăng ký ca">{result.error}</StateBlock></div>}
    </main>
  </UserFrame>;
}
