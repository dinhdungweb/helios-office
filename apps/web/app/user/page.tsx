import UserRequestsPage from "@/app/user/requests/page";
import { personalRequestsPath, requestCreateUrl, requestDetailUrl, requestDisplayStatus, type RequestParams } from "@/lib/request-workspace";
import {
  ChatCircle,
  Clock,
  Heart,
  ThumbsUp
} from "@/lib/icons";
import {AttendancePersonalPage} from "@/components/attendance/attendance-personal-page";
import { notFound, redirect } from "next/navigation";
import { MyProfile } from "@/components/user/my-profile";
import { ProfileBoard, type ProfileTabKey } from "@/components/user/profile-board";
import { SalaryBoard } from "@/components/user/salary-board";
import { Badge } from "@/components/ui/badge";
import { CollapseButton } from "@/components/user/collapse-button";
import { UserFrame } from "@/components/user/user-frame";
import { AdminHomeDashboard } from "@/components/admin/admin-home-dashboard";
import { DashboardDailyAttendance } from "@/components/admin/admin-home-widgets";
import { PersonalWorkPanel } from "@/components/user/personal-work-panel";
import { newestFirst, requestWork, splitWorkflowWork } from "@/lib/personal-home-work";
import { getWorkflowRuns } from "@/lib/workflow-actions";
import { RUN_STATUS_LABEL } from "@/lib/workflows";
import { PersonalHomeEvents } from "@/components/user/personal-home-events";
import { getUpcomingEmployeeEvents } from "@/lib/employee-events";
import { getAdminDashboardData } from "@/lib/admin-dashboard-api";
import { getAdminApprovalAlertsData } from "@/lib/admin-approval-alerts-api";
import { getCurrentSessionUser, getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getEmployeeContracts, getPersonnelContractDirectoryData } from "@/lib/personnel-contract-directory-api";
import { getRequestList } from "@/lib/request-api";
import { getHolidayData } from "@/lib/shift-api";
import { announcements } from "@/lib/mock-data";
import { getEmployeeDirectoryData, getEmployeeJobLevels, getEmployeeProfileById } from "@/lib/employee-directory-api";
import { employeeRankLabel } from "@/lib/employee-profile-display";
import { getEmployeeAudit } from "@/lib/employee-audit-api";
import { getEmployeeRecords } from "@/lib/employee-records-api";
import { getEmployeeRewards } from "@/lib/employee-rewards-api";
import { getEmployeeDisciplines } from "@/lib/employee-disciplines-api";
import { getEmployeeWelfare } from "@/lib/employee-welfare-api";
import { getSalaryComponents, getSalaryHistory } from "@/lib/salary-profiles-api";
import { getWorkHistory } from "@/lib/work-history-api";
import { getMyAttendanceData, getMyMonthConfirmation, getMyShiftSchedule, getMyUpcomingHolidays } from "@/lib/attendance-api";

type UserPageProps = {
  searchParams?: Promise<RequestParams & {
    customMenu?: string;
    create?: string;
    dashboardDate?: string;
    dashboardPage?: string;
    dashboardQueue?: string;
    employeeId?: string;
    auditPage?: string;
    returnTab?: string;
    month?: string;
    profileTab?: string;
    tab?: string;
  }>;
};

const trainingEvent = {
  date: "25/06",
  year: "2024",
  title: "[ƯU ĐÃI LÊN TỚI 70%] KHÓA ĐÀO TẠO “QUẢN TRỊ HIỆU SUẤT BẰNG KPIs, OKRs”",
  time: "19:00 - 21:30",
  status: "Hết hạn"
};

function TrainingPanel() {
  return (
    <section className="user-panel" aria-labelledby="training-title">
      <header className="user-panel-header">
        <h2 id="training-title">Lịch đào tạo phần mềm HOffice</h2>
        <CollapseButton label="lịch đào tạo" />
      </header>

      <article className="training-row">
        <time dateTime="2024-06-25">
          <strong>{trainingEvent.date}</strong>
          <span>{trainingEvent.year}</span>
        </time>
        <div className="training-marker" aria-hidden="true" />
        <div>
          <h3>{trainingEvent.title}</h3>
          <p>{trainingEvent.time}</p>
        </div>
        <Badge className="training-status" tone="neutral">{trainingEvent.status}</Badge>
      </article>
    </section>
  );
}

function CompanyNoticesPanel() {
  return (
    <section className="user-panel" aria-labelledby="user-notice-title">
      <header className="user-panel-header">
        <h2 id="user-notice-title">Thông báo công ty</h2>
        <CollapseButton label="thông báo công ty" />
      </header>

      <div className="user-notice-list">
        {announcements.map((announcement, index) => {
          const comments = index === 0 ? 1 : 0;
          const reactions = index === 0 ? 2 : 1;

          return (
          <article className="user-notice-card" key={announcement.id}>
            <header>
              <span className="user-notice-author-avatar" aria-hidden="true" />
              <div>
                <strong>Admin</strong>
                <p>
                  <Clock size={13} weight="duotone" aria-hidden="true" />
                  {announcement.time}
                </p>
              </div>
            </header>
            <h3>{index === 0 || index === 2 ? announcement.title.toUpperCase() : announcement.title}</h3>
            <footer>
              <div className="user-notice-engagement">
                <span className="user-notice-reactions" aria-label={`${reactions} lượt tương tác`}>
                  <span className="reaction-dot reaction-dot--like">
                    <ThumbsUp size={12} weight="fill" aria-hidden="true" />
                  </span>
                  {index === 0 ? (
                    <span className="reaction-dot reaction-dot--heart">
                      <Heart size={12} weight="fill" aria-hidden="true" />
                    </span>
                  ) : null}
                </span>
                <span>{reactions}</span>
                <span aria-hidden="true">·</span>
                <span className="user-notice-comments">
                  <ChatCircle size={15} weight="duotone" aria-hidden="true" />
                  {comments} Thảo luận
                </span>
              </div>
              <div className="user-notice-targets" aria-label={announcement.audience}>
                <span>N</span>
                {index === 0 ? <span className="user-notice-target-photo" aria-hidden="true" /> : null}
              </div>
            </footer>
          </article>
          );
        })}
      </div>
    </section>
  );
}

async function UserHome({ dashboardDate, dashboardPage, dashboardQueue }: {
  dashboardDate?: string;
  dashboardPage?: string;
  dashboardQueue?: string;
}) {
  const { account } = (await getCurrentSessionUserOrSignOut()) ?? {};
  const now = new Date();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(now);
  const requestedDate = /^20\d{2}-\d{2}-\d{2}$/.test(dashboardDate ?? "") ? new Date(`${dashboardDate}T00:00:00Z`) : null;
  const day = requestedDate && Number.isFinite(requestedDate.getTime()) && requestedDate.toISOString().slice(0, 10) === dashboardDate
    ? dashboardDate
    : today;
  const month = day.slice(0, 7);
  const eventYear = Number(today.slice(0, 4));
  if (account?.adminRole === "system_admin" && account.accountStatus === "active") {
    const queue = dashboardQueue === "mine" ? "to_approve" : "all";
    const showAlerts = dashboardQueue === "alerts";
    const requestedPage = Number(dashboardPage);
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 10_000) : 1;
    const [data, employees, contracts, pending, assigned, alerts, myRequests, followed, attendance, schedule, monthConfirmation, holidays, nextHolidays] = await Promise.all([
      getAdminDashboardData(),
      getEmployeeDirectoryData(),
      getPersonnelContractDirectoryData(),
      getRequestList({ box: "all", status: "pending", page, limit: 50, includeProgress: !showAlerts }),
      getRequestList({ box: "to_approve", status: "pending", limit: 4 }),
      showAlerts ? getAdminApprovalAlertsData() : undefined,
      !showAlerts && queue === "all" && account.employeeId ? getRequestList({ box: "mine", status: "pending", limit: 4 }) : undefined,
      !showAlerts && queue === "all" && account.employeeId ? getRequestList({ box: "following", status: "pending", limit: 4 }) : undefined,
      !showAlerts && account.employeeId ? getMyAttendanceData(month) : undefined,
      !showAlerts && account.employeeId ? getMyShiftSchedule(month) : undefined,
      !showAlerts && account.employeeId ? getMyMonthConfirmation(month) : undefined,
      !showAlerts ? getHolidayData(eventYear) : undefined,
      !showAlerts ? getHolidayData(eventYear + 1) : undefined
    ]);
    return (
      <UserFrame activeModule="home" title="Trang chủ">
        <AdminHomeDashboard
          alerts={alerts}
          assigned={assigned}
          attendance={attendance ?? { source: "unavailable", days: [] }}
          contracts={contracts}
          data={data}
          day={day}
          employees={employees}
          events={[holidays, nextHolidays].flatMap((result) => result?.source === "api" ? result.holidays : [])
            .filter((event) => event.date.slice(0, 10) >= today)
            .sort((left, right) => left.date.localeCompare(right.date))
            .slice(0, 4)}
          eventsAvailable={holidays?.source === "api" || nextHolidays?.source === "api"}
          followed={followed}
          myRequests={myRequests}
          now={now.getTime()}
          pending={pending}
          queue={queue}
          schedule={schedule ?? { source: "unavailable", month, error: "Tài khoản chưa có lịch ca." }}
          standard={monthConfirmation?.standard}
        />
      </UserFrame>
    );
  }

  const employeeId = account?.employeeId;
  const pendingRequests = (box: "to_approve" | "mine" | "following") => employeeId
    ? getRequestList({ box, status: "pending", limit: 50, includeProgress: true }) : null;
  const [toApprove, mine, following, runs, attendance, schedule, holidays, employeeEvents] = await Promise.all([
    pendingRequests("to_approve"),
    pendingRequests("mine"),
    pendingRequests("following"),
    employeeId ? getWorkflowRuns({ status: "running" }) : null,
    account?.employeeId ? getMyAttendanceData(month) : null,
    account?.employeeId ? getMyShiftSchedule(month) : null,
    employeeId ? getMyUpcomingHolidays(today) : null,
    account?.effectivePermissionKeys.includes("hr.dashboard.birthdays.view") ? getUpcomingEmployeeEvents() : null
  ]);

  const requests = (result: typeof mine, box: "to_approve" | "mine" | "following") => requestWork(
    result?.ok ? result.data.items : [], employeeId, requestDisplayStatus,
    (id) => requestDetailUrl(id, "detail", box === "mine" ? personalRequestsPath : `/user/requests?box=${box}`));
  const workflows = splitWorkflowWork(runs?.ok ? runs.data.items : [], employeeId, RUN_STATUS_LABEL.running);

  return (
    <UserFrame activeModule="home">
      <main className="user-dashboard user-dashboard--personal" aria-label="Trang chủ cá nhân">
        <section className="user-dashboard-column" aria-label="Công việc cá nhân">
          <PersonalWorkPanel id="pending-work" title="Việc cần thực hiện" emptyMessage="Tuyệt vời. Bạn đã xử lý hết công việc!"
            items={newestFirst([...requests(toApprove, "to_approve"), ...workflows.assigned])}
            failed={toApprove?.ok === false || runs?.ok === false} allHref="/user/requests?box=to_approve" />
          <PersonalWorkPanel id="my-requests" title="Đề xuất của bạn" emptyMessage="Đề xuất của bạn đã được xử lý hết."
            items={newestFirst(requests(mine, "mine"))} failed={mine?.ok === false} allHref={personalRequestsPath} />
          <PersonalWorkPanel id="followed-work" title="Việc bạn giao, theo dõi" emptyMessage="Công việc bạn theo dõi đã được xử lý hết."
            items={newestFirst([...requests(following, "following"), ...workflows.followed])}
            failed={following?.ok === false || runs?.ok === false} allHref="/user/requests?box=following" />
        </section>

        <section className="user-dashboard-column" aria-label="Lịch và thông báo">
          <DashboardDailyAttendance
            attendance={attendance ?? { source: "unavailable", days: [] }}
            schedule={schedule ?? { source: "unavailable", month, error: "Tài khoản chưa có lịch ca." }}
            day={day}
            query=""
          />
          <TrainingPanel />
          <PersonalHomeEvents
            today={today}
            holidays={holidays ?? []}
            employeeEvents={employeeEvents}
            available={holidays !== null || employeeEvents !== null}
          />
          <CompanyNoticesPanel />
        </section>
      </main>
    </UserFrame>
  );
}

async function UserAttendance({ month }: { month?: string }) {
  return <AttendancePersonalPage month={month}/>;
}

function UserPayroll() {
  return (
    <UserFrame activeModule="payroll">
      <SalaryBoard />
    </UserFrame>
  );
}

// The personal entry shares data/components while keeping its own navigation context.
function UserRequests({ params }: { params?: RequestParams }) {
  return <UserRequestsPage searchParams={Promise.resolve({ ...params, context: "personal" })} />;
}

async function UserProfile({
  activeTab = "overview",
  auditPage,
  returnTab,
  employeeId
}: {
  activeTab?: ProfileTabKey | "audit";
  auditPage?: string;
  returnTab?: string;
  employeeId?: string;
}) {
  const [sessionUser, directory, auditEmployee, jobLevels] = await Promise.all([
    getCurrentSessionUser(),
    employeeId && activeTab !== "audit" ? getEmployeeDirectoryData() : undefined,
    employeeId && activeTab === "audit" ? getEmployeeProfileById(employeeId) : undefined,
    employeeId && activeTab === "work" ? getEmployeeJobLevels() : []
  ]);
  const employee = auditEmployee ?? directory?.employees.find((item) => (
    item.id === employeeId || item.code === employeeId || item.accountId === employeeId
  ));
  const isAdminView = Boolean(employee && sessionUser?.account?.adminRole === "system_admin");
  const permissionKeys = sessionUser?.account?.effectivePermissionKeys ?? [];
  const canManageTermination = isAdminView || permissionKeys.includes("employees.department.manage");
  if (activeTab === "audit" && (!employee || !canManageTermination)) notFound();
  const requestedAuditPage = Number(auditPage);
  const validAuditPage = Number.isInteger(requestedAuditPage) && requestedAuditPage >= 1 && requestedAuditPage <= 1_000_000
    ? requestedAuditPage : 1;
  const auditResult = employee && activeTab === "audit" ? await getEmployeeAudit(employee.id, validAuditPage) : undefined;
  if (employee && auditResult?.ok && auditResult.data.page > auditResult.data.pageCount) {
    const params = new URLSearchParams({ customMenu: "employee-profile", employeeId: employee.id, tab: "audit", auditPage: String(auditResult.data.pageCount) });
    if (returnTab) params.set("returnTab",returnTab);
    redirect(`/user?${params}`);
  }
  const showSettlements = activeTab === "overview" || activeTab === "allowance";
  const [rewards, disciplines, welfare] = await Promise.all([
    employee && showSettlements ? getEmployeeRewards(employee.id) : undefined,
    employee && showSettlements ? getEmployeeDisciplines(employee.id) : undefined,
    employee && activeTab === "benefit" ? getEmployeeWelfare(employee.id) : undefined
  ]);
  // Phase 4 task 3: the records (identity, bank, relatives…) for the resume and insurance tabs.
  const recordsResult = employee && (activeTab === "resume" || activeTab === "benefit" || (!isAdminView && canManageTermination && activeTab !== "audit")) ? await getEmployeeRecords(employee.id) : null;
  // Phase 4 task 4: the salary history only for the work tab; left out when the viewer may not see it.
  const [salaryResult, componentsResult, workHistoryResult, contractsResult] = employee && activeTab === "work"
    ? await Promise.all([getSalaryHistory(employee.id), getSalaryComponents(), getWorkHistory(employee.id), getEmployeeContracts(employee.id)])
    : [null, null, null, null];
  const workHistory = workHistoryResult ? (workHistoryResult.ok ? { history: workHistoryResult.data } : { history: null, error: workHistoryResult.error }) : undefined;
  const salary = salaryResult
    ? salaryResult.ok
      ? { history: salaryResult.data, components: salaryResult.data.permissions.canManage && componentsResult?.ok ? componentsResult.data : [] }
      : salaryResult.hidden
        ? undefined
        : { history: null, components: [], error: salaryResult.error }
    : undefined;

  if (employeeId && !employee) {
    return (
      <UserFrame activeModule="hcns-employees" showSearch title="Hồ sơ nhân sự">
        <main className="employee-profile-page">
          <section className="account-api-banner" role="alert">
            <strong>Không tìm thấy hồ sơ nhân sự</strong>
            <span>Hồ sơ có mã {employeeId} không tồn tại hoặc tài khoản hiện tại không có quyền xem.</span>
          </section>
        </main>
      </UserFrame>
    );
  }

  return (
    <UserFrame
      activeModule={employee ? "hcns-employees" : "profile"}
      showSearch={Boolean(employee)}
      title={employee?.fullName}
    >
      <ProfileBoard
        activeTab={activeTab}
        auditResult={auditResult}
        returnTab={returnTab}
        canViewAudit={Boolean(employee && canManageTermination)}
        employee={employee}
        rankLabel={employeeRankLabel(employee, jobLevels, directory?.jobTitles)}
        isAdminView={isAdminView}
        employmentAccess={employee && canManageTermination ? {
          canLock: isAdminView || permissionKeys.includes("system.accounts.manage")
        } : undefined}
        records={recordsResult?.ok ? recordsResult.data : null}
        recordsError={recordsResult && !recordsResult.ok ? recordsResult.error : undefined}
        rewards={rewards}
        disciplines={disciplines}
        welfare={welfare}
        salary={salary}
        workHistory={workHistory}
        ownContracts={contractsResult?.contracts}
        ownContractsError={contractsResult?.error}
      />
    </UserFrame>
  );
}

function resolveProfileTab(params?: { customMenu?: string; profileTab?: string; tab?: string }): ProfileTabKey {
  if (
    params?.customMenu === "user-board-profile-resume" ||
    params?.profileTab === "resume" ||
    params?.tab === "resume"
  ) {
    return "resume";
  }

  if (
    params?.customMenu === "user-board-profile-work" ||
    params?.profileTab === "work" ||
    params?.tab === "work"
  ) {
    return "work";
  }

  if (
    params?.customMenu === "user-board-profile-benefit" ||
    params?.profileTab === "benefit" ||
    params?.tab === "benefit"
  ) {
    return "benefit";
  }

  if (
    params?.customMenu === "user-board-profile-allowance" ||
    params?.customMenu === "user-board-profile-salary" ||
    params?.profileTab === "allowance" ||
    params?.profileTab === "salary" ||
    params?.tab === "allowance" ||
    params?.tab === "salary"
  ) {
    return "allowance";
  }

  if (
    params?.customMenu === "user-board-profile-furlough" ||
    params?.customMenu === "user-board-profile-leave" ||
    params?.profileTab === "furlough" ||
    params?.profileTab === "leave" ||
    params?.tab === "furlough" ||
    params?.tab === "leave"
  ) {
    return "furlough";
  }

  if (params?.customMenu !== "employee-profile" &&
    (params?.profileTab === "compensatory" || params?.tab === "compensatory")) return "compensatory";
  return "overview";
}

export default async function UserPage({ searchParams }: UserPageProps) {
  const params = searchParams ? await searchParams : undefined;

  if (params?.customMenu === "user-board-attendance") {
    return <UserAttendance month={params.month} />;
  }

  if (
    params?.customMenu === "user-board-payroll" ||
    params?.customMenu === "user-board-salary"
  ) {
    return <UserPayroll />;
  }

  if (
    params?.customMenu === "approval-approval" ||
    params?.customMenu === "user-board-requests" ||
    params?.customMenu === "user-board-request"
  ) {
    if (params?.create) redirect(requestCreateUrl(params.create, undefined, personalRequestsPath));
    return <UserRequests params={params} />;
  }

  if (
    params?.customMenu === "personnel-profile-profile" ||
    params?.customMenu === "personnel-profile" ||
    params?.customMenu === "hcns-employees"
  ) {
    redirect("/apps/personnel-profile-profile");
  }

  if (
    params?.customMenu === "user-board-profile" ||
    params?.customMenu === "user-board-profile-resume" ||
    params?.customMenu === "user-board-profile-work" ||
    params?.customMenu === "user-board-profile-benefit" ||
    params?.customMenu === "user-board-profile-allowance" ||
    params?.customMenu === "user-board-profile-salary" ||
    params?.customMenu === "user-board-profile-furlough" ||
    params?.customMenu === "user-board-profile-leave" ||
    params?.customMenu === "user-profile" ||
    params?.customMenu === "employee-profile"
  ) {
    const activeTab = resolveProfileTab(params);
    return params.customMenu === "employee-profile" && params.employeeId
      ? <UserProfile activeTab={params.tab === "audit" ? "audit" : activeTab} auditPage={params.auditPage} returnTab={params.returnTab} employeeId={params.employeeId} />
      : <MyProfile activeTab={activeTab} />;
  }

  return <UserHome dashboardDate={params?.dashboardDate} dashboardPage={params?.dashboardPage} dashboardQueue={params?.dashboardQueue} />;
}
