import type { Route } from "next";
import Link from "next/link";
import { ModuleFlow, type ModuleFlowStep } from "@/components/ui/module-flow";
import { RequestModuleTabs } from "@/components/user/request-module-tabs";
import { UserFrame } from "@/components/user/user-frame";
import { Briefcase, CalendarCheck, CheckCircle, ClipboardText, FileText, GearSix, Users, WarningCircle } from "@/lib/icons";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getRequestAccess, getRequestDashboard, type RequestDashboardData } from "@/lib/request-api";
import { REQUEST_FORM_SLUG, REQUEST_TYPE_OPTIONS, formatDate } from "@/lib/request-format";

function CountChart({ heading, counts, columns = false }: { heading: string; counts: RequestDashboardData["byDepartment"]; columns?: boolean }) {
  const ordered = [...counts].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "vi"));
  const max = ordered[0]?.count ?? 1;

  return (
    <section className="admin-dashboard-panel request-dashboard-chart">
      <h2>{heading}</h2>
      {ordered.length > 0 ? (
        <ul className={columns ? "request-dashboard-columns" : undefined}>
          {ordered.map(({ label, count }, index) => (
            <li key={`${label}-${index}`}>
              <span>{label}</span>
              {columns
                ? <span className="request-dashboard-column" style={{ height: `${count / max * 126}px` }} aria-hidden="true" />
                : <meter min={0} max={max} value={count} aria-label={label} />}
              <strong>{count}</strong>
            </li>
          ))}
        </ul>
      ) : <p className="account-empty-state">Chưa có dữ liệu trong năm đã chọn.</p>}
    </section>
  );
}

function RequestDashboardSummary({ data }: { data: RequestDashboardData }) {
  const { metrics } = data;
  const total = (type: string) => data.byType.reduce((sum, row) => sum + (row.type === type ? row.count : 0), 0);
  const leaveCards = [
    { label: `Nhân sự nghỉ trong tháng ${metrics.month}`, count: metrics.leaveMonth, icon: Users, tone: "blue" },
    { label: "Nhân sự nghỉ không lương", count: metrics.unpaidLeave, icon: WarningCircle, tone: "red" },
    { label: `Nhân sự nghỉ phép tuần ${formatDate(metrics.weekStart)}`, count: metrics.leaveWeek, icon: ClipboardText, tone: "orange" },
    { label: "Số nhân sự thôi việc", count: metrics.resigned, icon: Users, tone: "red" }
  ];
  const otherCards = [
    { label: "Số nhân sự tăng ca", count: metrics.overtime, icon: Users, tone: "blue", type: "overtime", approved: true },
    { label: "Số nhân sự vắng mặt", count: metrics.absence, icon: Users, tone: "purple", type: "absence", approved: true },
    { label: "Tổng đơn công tác", count: total("business_trip"), icon: Briefcase, tone: "blue", type: "business_trip" },
    { label: "Tổng đơn check-in/out", count: total("checkin_out"), icon: CalendarCheck, tone: "green", type: "checkin_out" }
  ];
  const listHref = `/user/requests?box=${data.box}&year=${data.year}`;

  return (
    <>
      <p className="request-dashboard-scope">
        {data.box === "all" ? "Trong phạm vi quản lý" : "Đơn từ của bạn"} · Chỉ số nhân sự tính theo đơn đã duyệt
      </p>
      <div className="request-dashboard-grid">
        <div className="request-dashboard-cards">
          {leaveCards.map(({ label, count, icon: Icon, tone }) => (
            <section className="admin-dashboard-panel request-dashboard-card" key={label}>
              <span className={`request-dashboard-icon request-dashboard-icon--${tone}`}><Icon size={29} weight="duotone" aria-hidden="true" /></span>
              <div><h2>{label}</h2><strong>{count.toLocaleString("vi-VN")}</strong></div>
            </section>
          ))}
        </div>
        <CountChart heading="Số đơn theo loại nghỉ" counts={data.byLeaveType} columns />
        <CountChart heading="Số đơn nghỉ theo phòng ban" counts={data.byDepartment} />
        <div className="request-dashboard-cards">
          {otherCards.map(({ label, count, icon: Icon, tone, type, approved }) => (
            <Link className="admin-dashboard-panel request-dashboard-card" key={type} href={`${listHref}&type=${type}${approved ? "&status=approved" : ""}` as Route}>
              <span className={`request-dashboard-icon request-dashboard-icon--${tone}`}><Icon size={29} weight="duotone" aria-hidden="true" /></span>
              <div><h2>{label}</h2><strong>{count.toLocaleString("vi-VN")}</strong></div>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}

export default async function RequestDashboardPage({ searchParams }: { searchParams: Promise<{ tab?: string; year?: string }> }) {
  const { tab, year: rawYear } = await searchParams;
  const selectedYear = Number(rawYear);
  const yearFilter = Number.isInteger(selectedYear) && selectedYear >= 2000 && selectedYear <= 2100 ? selectedYear : undefined;
  const overview = tab === "overview";
  const [report, access, viewer] = await Promise.all([
    overview ? null : getRequestDashboard(yearFilter), getRequestAccess(), overview ? getCurrentSessionUserOrSignOut() : null
  ]);
  const year = report?.ok ? report.data.year : yearFilter;
  const currentPath = "/user/requests/dashboard";
  const flow: ModuleFlowStep[] = [];
  const isSystemAdmin = viewer?.account?.adminRole === "system_admin";
  if (access.canManageLeave || isSystemAdmin) {
    flow.push({ title: "Cài đặt đơn từ", role: "Quản trị", icon: GearSix, links: [
      ...(isSystemAdmin ? [{ label: "Quy trình duyệt", href: "/admin/settings/approval-workflows" }] : []),
      ...(access.canManageLeave ? [{ label: "Loại nghỉ", href: "/user/requests/settings/leave-types" }] : [])
    ] });
  }
  if (access.hasProfile) {
    flow.push({ title: "Tạo đơn", role: "Nhân viên", icon: FileText, links: REQUEST_TYPE_OPTIONS.map(({ type, label }) => ({
      label, href: `/user/requests/new?type=${REQUEST_FORM_SLUG[type]}`
    })) });
  }
  flow.push(
    { title: "Phê duyệt", role: "Người được giao duyệt", icon: CheckCircle, links: [{ label: "Đơn cần tôi duyệt", href: "/user/requests?box=to_approve" }] },
    { title: "Bảng công", role: "Công", icon: CalendarCheck, links: [{ label: "Mở bảng công", href: "/user/attendance" }] }
  );

  return (
    <UserFrame activeModule="requests" showRequestQuickCreate={access.hasProfile} title="Dashboard Đơn từ">
      <main className="requests-board-page request-dashboard-page">
        <RequestModuleTabs active="dashboard" />
        <div className="requests-toolbar">
          <nav className="attendance-board-tabs" aria-label="Báo cáo Đơn từ">
            <Link href={`${currentPath}${year ? `?year=${year}` : ""}` as Route} aria-current={overview ? undefined : "page"} className={overview ? undefined : "is-active"}>Tổng hợp</Link>
            <Link href={`${currentPath}?tab=overview${year ? `&year=${year}` : ""}` as Route} aria-current={overview ? "page" : undefined} className={overview ? "is-active" : undefined}>Tổng quan</Link>
          </nav>
          {!overview ? (
            <form className="requests-toolbar-right" action={currentPath}>
              <label htmlFor="request-dashboard-year">Năm</label>
              <input className="leave-control" id="request-dashboard-year" name="year" type="number" min={2000} max={2100} defaultValue={year} required />
              <button className="secondary-button" type="submit">Xem</button>
            </form>
          ) : null}
        </div>
        {overview ? <ModuleFlow title="Đơn từ" description="Tạo đơn, gửi duyệt và cập nhật bảng công theo nội dung đã duyệt." steps={flow} /> : null}
        {report?.ok ? <RequestDashboardSummary data={report.data} /> : null}
        {report && !report.ok ? <p className="account-api-banner" role="alert">{report.error}</p> : null}
      </main>
    </UserFrame>
  );
}
