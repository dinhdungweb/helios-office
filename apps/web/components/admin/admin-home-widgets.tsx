import type { Route } from "next";
import Link from "next/link";
import { AdminHomeDatePicker } from "@/components/admin/admin-home-date-picker";
import { CollapseButton } from "@/components/user/collapse-button";
import { UpcomingEmployeeEventList } from "@/components/user/upcoming-employee-events";
import { ResponsiveTable } from "@/components/ui/primitives";
import type { AdminDashboardData } from "@/lib/admin-dashboard-api";
import type { AttendanceData, MyScheduleData } from "@/lib/attendance-api";
import { CaretLeft, CaretRight, Clock, WarningCircle } from "@/lib/icons";
import type { getRequestList } from "@/lib/request-api";
import type { RequestListItem } from "@/lib/request-format";
import { addCalendarDays, minuteToTime, type HolidayRecord } from "@/lib/shift-format";

type RequestResult = Awaited<ReturnType<typeof getRequestList>>;
const timezone = "Asia/Ho_Chi_Minh";
const dayFormat = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit", month: "2-digit", year: "numeric", timeZone: timezone
});
const timeFormat = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: timezone });
const numberFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

function weekday(date: string) {
  const index = new Date(`${date}T00:00:00Z`).getUTCDay();
  return index === 0 ? "Chủ nhật" : `Thứ ${index + 1}`;
}

function overdueDays(request: RequestListItem, now: number) {
  const due = request.currentStep?.dueAt;
  return due && Date.parse(due) < now ? Math.ceil((now - Date.parse(due)) / 86_400_000) : 0;
}

function dashboardHref(query: string, key: string, value: string) {
  const params = new URLSearchParams(query);
  params.set(key, value);
  return `/user?${params.toString()}` as Route;
}

export function DashboardWorkflow({ requests, query, now }: { requests: RequestResult; query: string; now: number }) {
  const list = requests.ok ? requests.data : null;
  const first = list?.items.length ? (list.page - 1) * list.limit + 1 : 0;
  const last = list && first ? first + list.items.length - 1 : 0;

  return (
    <section className="admin-dashboard-panel admin-home-workflow" aria-labelledby="admin-home-queue">
      <header className="admin-home-widget-header"><h2 id="admin-home-queue">Quy trình đang thực hiện</h2></header>
      {list ? (
        <>
          <ResponsiveTable className="admin-home-workflow-table" label="Quy trình đang thực hiện">
            <table className="admin-home-queue">
              <thead>
                <tr>
                  <th scope="col">Tên công việc</th><th scope="col">Tiến độ</th>
                  <th scope="col">Quá hạn</th><th scope="col">Theo dõi/phối hợp thực hiện</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((request) => {
                  const progress = request.progress;
                  const percent = progress?.opened ? Math.round(progress.completed / progress.opened * 100) : null;
                  const overdue = overdueDays(request, now);
                  return (
                    <tr key={request.id}>
                      <th scope="row">
                        <Link href={`/user/requests/detail?id=${encodeURIComponent(request.id)}`}>
                          {request.title}
                        </Link>
                      </th>
                      <td>
                        {percent !== null && progress ? (
                          <div className="admin-home-workflow-progress" title={`${progress.completed}/${progress.opened} bước đã mở hoàn tất`}>
                            <div className="admin-home-workflow-meter">
                              <progress aria-label="Tiến độ các bước đã mở" max={100} value={percent} />
                              <span style={{ left: `${percent}%` }} aria-hidden="true">{percent}</span>
                            </div>
                            <Clock size={15} aria-hidden="true" />
                          </div>
                        ) : "—"}
                      </td>
                      <td>{overdue ? `${overdue} ngày` : "—"}</td>
                      <td>{progress?.followers || "—"}</td>
                    </tr>
                  );
                })}
                {list.items.length === 0 && <tr><td colSpan={4}>Không có quy trình đang thực hiện.</td></tr>}
              </tbody>
            </table>
          </ResponsiveTable>
          <nav className="admin-home-workflow-pagination" aria-label="Phân trang quy trình">
            <span>Hiển thị {first} - {last} / {numberFormat.format(list.total)} bản ghi</span>
            <span>Trang {String(list.page).padStart(2, "0")} / {list.pageCount}</span>
            {list.page > 1 && <Link aria-label="Trang trước" href={dashboardHref(query, "dashboardPage", String(list.page - 1))} scroll={false}><CaretLeft size={16} /></Link>}
            {list.page < list.pageCount && <Link aria-label="Trang sau" href={dashboardHref(query, "dashboardPage", String(list.page + 1))} scroll={false}><CaretRight size={16} /></Link>}
          </nav>
        </>
      ) : <p className="admin-home-message" role="status">Không tải được danh sách quy trình.</p>}
    </section>
  );
}

export function DashboardWorkChart({ requests, now }: { requests: RequestResult; now: number }) {
  const assignees = new Map<string, { id: string; name: string; pending: number; overdue: number }>();
  for (const request of requests.ok ? requests.data.items : []) {
    const late = overdueDays(request, now) > 0;
    for (const assignee of request.currentStep?.assignees ?? []) {
      if (assignee.status !== "pending") continue;
      const count = assignees.get(assignee.id) ?? { id: assignee.id, name: assignee.fullName, pending: 0, overdue: 0 };
      if (late) count.overdue++;
      else count.pending++;
      assignees.set(assignee.id, count);
    }
  }
  const values = Array.from(assignees.values())
    .sort((a, b) => (b.pending + b.overdue) - (a.pending + a.overdue) || a.name.localeCompare(b.name, "vi"))
    .slice(0, 4);
  const max = Math.max(2, ...values.map((value) => value.pending + value.overdue));
  const ceiling = Math.ceil(max / 2) * 2;

  return (
    <section className="admin-dashboard-panel admin-home-work-chart" aria-labelledby="admin-home-work-chart-title">
      <h2 id="admin-home-work-chart-title">Tình trạng thực hiện Công việc</h2>
      {values.length > 0 ? (
        <div className="admin-home-work-chart-content" role="group" aria-label="Đơn chờ duyệt theo người ở bước hiện tại">
          <div className="admin-home-work-chart-scale" aria-hidden="true"><span>{ceiling}</span><span>{ceiling / 2}</span><span>0</span></div>
          <ul className="admin-home-work-chart-series">
            {values.map(({ id, name, pending, overdue }) => (
              <li key={id} title={`${name}: ${pending} chờ duyệt, ${overdue} quá hạn`}>
                <span className="admin-home-work-chart-bars" aria-label={`${pending} chờ duyệt, ${overdue} quá hạn`}>
                  <span className="admin-home-work-chart-overdue" style={{ height: `${overdue / ceiling * 100}%` }} />
                  <span className="admin-home-work-chart-pending" style={{ height: `${pending / ceiling * 100}%` }} />
                </span>
                <span>{name}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : <p className="admin-home-message">{requests.ok ? "Chưa có công việc phê duyệt trong danh sách." : "Không tải được dữ liệu công việc."}</p>}
    </section>
  );
}

export function DashboardCompanyNotices({ announcements, employeeEvents }: Pick<AdminDashboardData["internal"], "announcements" | "employeeEvents">) {
  return (
    <section className="user-panel" aria-labelledby="admin-home-notices">
      <header className="user-panel-header">
        <h2 id="admin-home-notices">Thông báo công ty</h2>
        <CollapseButton label="thông báo công ty" />
      </header>
      <UpcomingEmployeeEventList data={employeeEvents} />
      {announcements.length > 0 ? (
        <div className="user-notice-list">
          <span className="admin-home-muted">Thông báo mẫu</span>
          {announcements.map((announcement) => {
            const published = new Date(announcement.publishedAt);
            return (
              <article className="user-notice-card" key={announcement.id}>
                <header>
                  <span className="admin-home-notice-avatar" aria-hidden="true">H</span>
                  <div>
                    <strong>Thông báo hệ thống</strong>
                    {Number.isFinite(published.getTime()) && (
                      <p>
                        <Clock size={13} aria-hidden="true" />
                        <time dateTime={announcement.publishedAt}>{timeFormat.format(published)} ngày {dayFormat.format(published)}</time>
                      </p>
                    )}
                  </div>
                </header>
                <h3>{announcement.title}</h3>
                <footer>{announcement.audience === "company" ? "Toàn công ty" : announcement.audience === "operations" ? "Vận hành" : announcement.audience}</footer>
              </article>
            );
          })}
        </div>
      ) : <p className="admin-home-message">Chưa có thông báo.</p>}
    </section>
  );
}

export function DashboardDailyAttendance({ attendance, schedule, day, query }: {
  attendance: AttendanceData;
  schedule: MyScheduleData;
  day: string;
  query: string;
}) {
  const result = attendance.days.find((item) => item.workDate.slice(0, 10) === day);
  const shift = schedule.source === "api" ? schedule.days.find((item) => item.date === day)?.shift : null;
  const minutes = result?.workedMinutes ?? 0;
  const duration = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}p`;
  const dailyPunches = [
    { label: "Giờ vào", time: result?.checkIn, planned: shift?.startMinute, missing: "Chưa check in" },
    { label: "Giờ ra", time: result?.checkOut, planned: shift?.endMinute, missing: "Chưa check out" }
  ];

  return (
    <section className="user-panel user-attendance-panel" aria-labelledby="admin-home-attendance">
      <header className="user-panel-header">
        <h2 id="admin-home-attendance">{weekday(day)}, {dayFormat.format(new Date(`${day}T00:00:00+07:00`))}</h2>
        <div className="user-panel-tools">
          <Link aria-label="Ngày trước" className="icon-button" href={dashboardHref(query, "dashboardDate", addCalendarDays(day, -1))} scroll={false}><CaretLeft size={17} /></Link>
          <Link aria-label="Ngày sau" className="icon-button" href={dashboardHref(query, "dashboardDate", addCalendarDays(day, 1))} scroll={false}><CaretRight size={17} /></Link>
          <AdminHomeDatePicker day={day} query={query} />
          <CollapseButton label="chấm công" />
        </div>
      </header>
      <div className="attendance-grid">
        {dailyPunches.map(({ label, time, planned, missing }) => (
          <article className={time ? "attendance-card admin-home-attendance-recorded" : "attendance-card attendance-card--danger"} key={label}>
            <div>
              <span>{label}</span><strong>{time ? timeFormat.format(new Date(time)) : shift ? minuteToTime(planned) : "Không phân ca"}</strong>
              <small><Clock size={13} aria-hidden="true" /> {time ? "Đã ghi nhận" : missing}</small>
            </div>
            {!time && <WarningCircle size={19} aria-hidden="true" />}
          </article>
        ))}
        <article className="attendance-total"><span>Công</span><strong>{numberFormat.format(result?.workUnits ?? 0)}</strong><small>{duration}</small></article>
      </div>
      {!result && <p className="attendance-note"><Clock size={14} aria-hidden="true" /> Chưa có dữ liệu chấm công</p>}
    </section>
  );
}

export function DashboardEvents({ events, available }: { events: HolidayRecord[]; available: boolean }) {
  return (
    <section className="user-panel" aria-labelledby="admin-home-events">
      <header className="user-panel-header">
        <h2 id="admin-home-events">Lịch và sự kiện</h2>
        <CollapseButton label="lịch và sự kiện" />
      </header>
      {events.length > 0 ? (
        <ul className="admin-home-event-list">
          {events.map((event) => {
            const date = event.date.slice(0, 10);
            const [, month, day] = date.split("-");
            return (
              <li key={event.id}>
                <time dateTime={date}><strong>{weekday(date)}</strong><small>Ngày {day}/{month}</small></time>
                <div><strong>{event.name}</strong><small><Clock size={13} aria-hidden="true" /> {event.type === "compensatory_workday" ? "Ngày làm bù" : "Cả ngày"}</small></div>
              </li>
            );
          })}
        </ul>
      ) : <p className="admin-home-message">{available ? "Chưa có sự kiện sắp tới." : "Không tải được lịch sự kiện."}</p>}
    </section>
  );
}
