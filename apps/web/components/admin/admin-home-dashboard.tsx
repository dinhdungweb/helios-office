import type { Route } from "next";
import Link from "next/link";
import { AdminApprovalAlertsBoard } from "@/components/admin/admin-approval-alerts-board";
import { DashboardCompanyNotices, DashboardDailyAttendance, DashboardEvents, DashboardWorkChart, DashboardWorkflow } from "@/components/admin/admin-home-widgets";
import { DashboardAttendanceStats } from "@/components/user/attendance-board";
import type { AdminDashboardData } from "@/lib/admin-dashboard-api";
import type { AdminApprovalAlertsData } from "@/lib/admin-approval-alerts-api";
import type { AttendanceData, MonthStandard, MyScheduleData } from "@/lib/attendance-api";
import { isContractActive, isContractExpiring, matchesPersonnelFilter } from "@/lib/dashboard-filters";
import type { EmployeeDirectoryData } from "@/lib/employee-directory-api";
import { Briefcase, CheckCircle, ClipboardText, Clock, FileClock, FileText, User, UserStatus, WarningCircle } from "@/lib/icons";
import type { PersonnelContractDirectoryData } from "@/lib/personnel-contract-directory-api";
import type { getRequestList } from "@/lib/request-api";
import type { HolidayRecord } from "@/lib/shift-format";

type RequestResult = Awaited<ReturnType<typeof getRequestList>>;

function DashboardMetric({ href, icon: Icon, label, tone, value }: {
  href: Route;
  icon: typeof User;
  label: string;
  tone: "positive" | "attention" | "critical" | "neutral";
  value: number | null;
}) {
  return (
    <Link className={`admin-home-metric admin-home-metric--${tone}`} href={href}>
      <span className="admin-home-metric-icon"><Icon size={36} aria-hidden="true" /></span>
      <span>
        <span className="admin-home-metric-label">{label}</span>
        <strong>{value === null ? "—" : value.toLocaleString("vi-VN")}</strong>
      </span>
    </Link>
  );
}

export function AdminHomeDashboard({
  alerts, assigned, attendance, contracts, data, day, employees, events, eventsAvailable, followed, myRequests, now, pending, queue, schedule, standard
}: {
  alerts?: AdminApprovalAlertsData;
  assigned: RequestResult;
  attendance: AttendanceData;
  contracts: PersonnelContractDirectoryData;
  data: AdminDashboardData;
  day: string;
  employees: EmployeeDirectoryData;
  events: HolidayRecord[];
  eventsAvailable: boolean;
  followed?: RequestResult;
  myRequests?: RequestResult;
  now: number;
  pending: RequestResult;
  queue: "all" | "to_approve";
  schedule: MyScheduleData;
  standard?: MonthStandard | null;
}) {
  const personnelMetrics = [
    { filter: "active", label: "Nhân sự đang làm việc", icon: User, tone: "positive" },
    { filter: "new", label: "Nhân sự mới tháng này", icon: Briefcase, tone: "attention" },
    { filter: "resigned", label: "Nhân sự nghỉ việc", icon: UserStatus, tone: "critical" }
  ] as const;
  const overdue = data.errors.some((error) => error.includes("/approvals/alerts")) ? null : data.approvals.overdueRequests;
  const contractRows = contracts.source === "api" ? contracts.contracts : null;
  const page = pending.ok ? pending.data.page : 1;
  const query = new URLSearchParams({ dashboardDate: day });
  if (page > 1) query.set("dashboardPage", String(page));
  const activity = queue === "to_approve" ? [assigned] : [myRequests, followed];
  const activityById = new Map(activity.flatMap((result) => result?.ok
    ? result.data.items.map((item) => [item.id, item] as const)
    : []));
  const activityRows = Array.from(activityById.values()).slice(0, 4);
  const assignedQuery = new URLSearchParams(query);
  assignedQuery.set("dashboardQueue", "mine");
  const activeQuery = queue === "to_approve" ? assignedQuery.toString() : query.toString();
  const queueTabs = (
    <section className="admin-home-activity admin-dashboard-panel">
      <nav className="admin-home-tabs" aria-label="Công việc của bạn">
        <Link href={`/user?${query}` as Route} aria-current={!alerts && queue === "all" ? "page" : undefined} scroll={false}>Việc bạn giao, theo dõi</Link>
        <Link href={`/user?${assignedQuery}` as Route} aria-current={!alerts && queue === "to_approve" ? "page" : undefined} scroll={false}>Việc cần thực hiện</Link>
      </nav>
      {!alerts && activityRows.length > 0 && (
        <ul className="admin-home-activity-list">
          {activityRows.map((request) => (
            <li key={request.id}><Link href={`/user/requests/detail?id=${encodeURIComponent(request.id)}`}>{request.title}</Link></li>
          ))}
        </ul>
      )}
      {!alerts && activity.some((result) => result?.ok === false) && <p className="admin-home-message">Một phần công việc cá nhân chưa tải được.</p>}
    </section>
  );

  return (
    <main className="admin-dashboard-page admin-home" aria-label="Dashboard tài khoản Admin">
      <div className="admin-home-summary">
        <section className="admin-home-row admin-home-row--personnel" aria-labelledby="admin-home-personnel">
          <h2 id="admin-home-personnel">Bảng tin nhân sự</h2>
          {personnelMetrics.map(({ filter, label, icon, tone }) => (
            <DashboardMetric
              key={filter}
              href={`/apps/personnel-profile-profile?filter=${filter}`}
              icon={icon}
              label={label}
              tone={tone}
              value={employees.source === "api" ? employees.employees.filter((employee) => matchesPersonnelFilter(employee, filter)).length : null}
            />
          ))}
        </section>
        <section className="admin-home-row admin-home-row--contracts" aria-labelledby="admin-home-contracts">
          <h2 id="admin-home-contracts">Bảng tin hợp đồng</h2>
          <DashboardMetric href="/apps/personnel-contract-contract" icon={FileText} label="Tổng số hợp đồng" tone="neutral"
            value={contractRows?.length ?? null} />
          <DashboardMetric href="/apps/personnel-contract-contract?filter=active" icon={CheckCircle} label="Hợp đồng còn hiệu lực" tone="positive"
            value={contractRows?.filter(isContractActive).length ?? null} />
          <DashboardMetric href="/apps/personnel-contract-contract?filter=expiring" icon={FileClock} label="Hết hạn trong 45 ngày tới" tone="attention"
            value={contractRows?.filter((contract) => isContractExpiring(contract)).length ?? null} />
        </section>
        <section className="admin-home-row admin-home-row--work" aria-labelledby="admin-home-work">
          <h2 id="admin-home-work">Bảng tin công việc</h2>
          <DashboardMetric href="/user/requests?box=all&status=pending" icon={ClipboardText} label="Đơn chờ duyệt" tone="neutral"
            value={pending.ok ? pending.data.total : null} />
          <DashboardMetric href="/user/requests?box=to_approve&status=pending" icon={Clock} label="Đơn cần tôi duyệt" tone="attention"
            value={assigned.ok ? assigned.data.total : null} />
          <DashboardMetric href="/user?dashboardQueue=alerts#section-approval" icon={WarningCircle} label="Quá hạn duyệt" tone="critical" value={overdue} />
        </section>
      </div>

      {alerts && <>{queueTabs}<AdminApprovalAlertsBoard data={alerts} /></>}
      {!alerts && (
        <div className="admin-home-details">
          <div className="admin-home-queue-column">
            {queueTabs}
            <DashboardWorkflow requests={pending} query={activeQuery} now={now} />
            <DashboardCompanyNotices announcements={data.internal.announcements} employeeEvents={data.internal.employeeEvents} />
          </div>
          <aside className="admin-home-widget-column" aria-label="Tình trạng công việc, lịch và chấm công">
            <DashboardWorkChart requests={pending} now={now} />
            <DashboardDailyAttendance attendance={attendance} schedule={schedule} day={day} query={activeQuery} />
            <DashboardEvents events={events} available={eventsAvailable} />
            <DashboardAttendanceStats data={attendance} schedule={schedule} standard={standard} />
          </aside>
        </div>
      )}
    </main>
  );
}
