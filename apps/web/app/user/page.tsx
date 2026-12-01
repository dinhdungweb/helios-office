import {
  CalendarBlank,
  CaretDown,
  CaretLeft,
  CaretRight,
  ChatCircle,
  ClipboardText,
  Clock,
  Heart,
  ThumbsUp,
  WarningCircle
} from "@/lib/icons";
import { AbsenceRequestCreateBoard } from "@/components/user/absence-request-create-board";
import { AttendanceConfirmationBanner } from "@/components/attendance/attendance-confirmation-banner";
import { AttendanceModuleTabs } from "@/components/attendance/attendance-module-tabs";
import { AttendanceBoard } from "@/components/user/attendance-board";
import { CheckinOutRequestCreateBoard } from "@/components/user/checkin-out-request-create-board";
import { EmployeeTerminationPanel } from "@/components/user/employee-termination-panel";
import { redirect } from "next/navigation";
import { OvertimeRequestCreateBoard } from "@/components/user/overtime-request-create-board";
import { PersonnelDirectoryBoard } from "@/components/user/personnel-directory-board";
import { MyProfile } from "@/components/user/my-profile";
import { ProfileBoard, type ProfileTabKey } from "@/components/user/profile-board";
import { ResignationRequestCreateBoard } from "@/components/user/resignation-request-create-board";
import { SalaryBoard } from "@/components/user/salary-board";
import { ShiftChangeRequestCreateBoard } from "@/components/user/shift-change-request-create-board";
import { Badge } from "@/components/ui/badge";
import { CollapseButton } from "@/components/user/collapse-button";
import { UserFrame } from "@/components/user/user-frame";
import { AdminHomeDashboard } from "@/components/admin/admin-home-dashboard";
import { getAdminDashboardData } from "@/lib/admin-dashboard-api";
import { getAdminApprovalAlertsData } from "@/lib/admin-approval-alerts-api";
import { getCurrentSessionUser, getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getPersonnelContractDirectoryData } from "@/lib/personnel-contract-directory-api";
import { getRequestList } from "@/lib/request-api";
import { getHolidayData } from "@/lib/shift-api";
import { announcements } from "@/lib/mock-data";
import { getEmployeeDirectoryData, getEmployeeImportType } from "@/lib/employee-directory-api";
import { getEmployeeTermination } from "@/lib/employee-lifecycle-api";
import { getEmployeeRecords } from "@/lib/employee-records-api";
import { getEmployeeRewards } from "@/lib/employee-rewards-api";
import { getEmployeeDisciplines } from "@/lib/employee-disciplines-api";
import { getEmployeeWelfare } from "@/lib/employee-welfare-api";
import { getSalaryComponents, getSalaryHistory } from "@/lib/salary-profiles-api";
import { getWorkHistory } from "@/lib/work-history-api";
import { getMyAttendanceData, getMyMonthConfirmation, getMyShiftSchedule, resolveAttendanceMonth } from "@/lib/attendance-api";
import { getAttendanceModuleTabs } from "@/lib/attendance-module";

type UserPageProps = {
  searchParams?: Promise<{
    customMenu?: string;
    create?: string;
    dashboardDate?: string;
    dashboardPage?: string;
    dashboardQueue?: string;
    employeeId?: string;
    month?: string;
    profileTab?: string;
    tab?: string;
  }>;
};

type EmptyPanel = {
  id: string;
  title: string;
  message: string;
  filter: string;
};

const emptyPanels: EmptyPanel[] = [
  {
    id: "pending-work",
    title: "Việc cần thực hiện",
    message: "Tuyệt vời. Bạn đã xử lý hết công việc!",
    filter: "Tất cả"
  },
  {
    id: "my-requests",
    title: "Đề xuất của bạn",
    message: "Đề xuất của bạn đã được xử lý hết.",
    filter: "Đơn vắng mặt"
  },
  {
    id: "followed-work",
    title: "Việc bạn giao, theo dõi",
    message: "Công việc bạn theo dõi đã được xử lý hết.",
    filter: "Tất cả"
  }
];

const trainingEvent = {
  date: "25/06",
  year: "2024",
  title: "[ƯU ĐÃI LÊN TỚI 70%] KHÓA ĐÀO TẠO “QUẢN TRỊ HIỆU SUẤT BẰNG KPIs, OKRs”",
  time: "19:00 - 21:30",
  status: "Hết hạn"
};

function EmptyWorkPanel({ panel }: { panel: EmptyPanel }) {
  return (
    <section className="user-panel" aria-labelledby={`${panel.id}-title`}>
      <header className="user-panel-header">
        <h2 id={`${panel.id}-title`}>{panel.title}</h2>
        <div className="user-panel-tools">
          <button className="secondary-button" type="button" aria-label={`Lọc ${panel.title}`}>
            {panel.filter}
            <CaretDown size={14} weight="duotone" aria-hidden="true" />
          </button>
          <CollapseButton label={panel.title} />
        </div>
      </header>

      <div className="user-empty-state">
        <ClipboardText size={36} weight="duotone" aria-hidden="true" />
        <p>{panel.message}</p>
      </div>
    </section>
  );
}

function AttendancePanel() {
  return (
    <section className="user-panel user-attendance-panel" aria-labelledby="attendance-title">
      <header className="user-panel-header">
        <h2 id="attendance-title">Thứ 5, 09/07/2026</h2>
        <div className="user-panel-tools">
          <button className="icon-button" type="button" aria-label="Ngày trước">
            <CaretLeft size={17} weight="duotone" aria-hidden="true" />
          </button>
          <button className="icon-button" type="button" aria-label="Ngày sau">
            <CaretRight size={17} weight="duotone" aria-hidden="true" />
          </button>
          <button className="icon-button" type="button" aria-label="Chọn ngày">
            <CalendarBlank size={17} weight="duotone" aria-hidden="true" />
          </button>
          <CollapseButton label="chấm công" />
        </div>
      </header>

      <div className="attendance-grid">
        <article className="attendance-card attendance-card--danger">
          <div>
            <span>Giờ vào</span>
            <strong>--</strong>
            <small>
              <Clock size={13} weight="duotone" aria-hidden="true" />
              Chưa check in
            </small>
          </div>
          <WarningCircle size={19} weight="duotone" aria-hidden="true" />
        </article>

        <article className="attendance-card attendance-card--warning">
          <div>
            <span>Giờ ra</span>
            <strong>--</strong>
            <small>
              <Clock size={13} weight="duotone" aria-hidden="true" />
              Chưa đến giờ
            </small>
          </div>
          <Clock size={19} weight="duotone" aria-hidden="true" />
        </article>

        <article className="attendance-total">
          <span>Công</span>
          <strong>0</strong>
          <small>00:00p</small>
        </article>
      </div>

      <p className="attendance-note">
        <Clock size={14} weight="duotone" aria-hidden="true" />
        Chưa có dữ liệu chấm công
      </p>
    </section>
  );
}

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
  if (account?.adminRole === "system_admin" && account.accountStatus === "active") {
    const queue = dashboardQueue === "mine" ? "to_approve" : "all";
    const showAlerts = dashboardQueue === "alerts";
    const now = new Date();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(now);
    const requestedDate = /^20\d{2}-\d{2}-\d{2}$/.test(dashboardDate ?? "") ? new Date(`${dashboardDate}T00:00:00Z`) : null;
    const day = requestedDate && Number.isFinite(requestedDate.getTime()) && requestedDate.toISOString().slice(0, 10) === dashboardDate
      ? dashboardDate
      : today;
    const requestedPage = Number(dashboardPage);
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 10_000) : 1;
    const month = day.slice(0, 7);
    const eventYear = Number(today.slice(0, 4));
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

  return (
    <UserFrame activeModule="home">
      <main className="user-dashboard" aria-label="Trang chủ cá nhân">
        <section className="user-dashboard-column" aria-label="Công việc cá nhân">
          {emptyPanels.map((panel) => (
            <EmptyWorkPanel key={panel.title} panel={panel} />
          ))}
        </section>

        <section className="user-dashboard-column" aria-label="Lịch và thông báo">
          <AttendancePanel />
          <TrainingPanel />
          <CompanyNoticesPanel />
        </section>
      </main>
    </UserFrame>
  );
}

async function UserAttendance({ month }: { month?: string }) {
  const attendanceMonth = resolveAttendanceMonth(month);
  const [data, schedule, tabs, confirmation] = await Promise.all([
    getMyAttendanceData(attendanceMonth),
    getMyShiftSchedule(attendanceMonth),
    getAttendanceModuleTabs("personal"),
    getMyMonthConfirmation(attendanceMonth)
  ]);

  return (
    <UserFrame activeModule="attendance">
      <AttendanceBoard
        banner={<AttendanceConfirmationBanner data={confirmation} />}
        data={data}
        key={schedule.month}
        moduleTabs={<AttendanceModuleTabs tabs={tabs} />}
        schedule={schedule}
      />
    </UserFrame>
  );
}

function UserPayroll() {
  return (
    <UserFrame activeModule="payroll">
      <SalaryBoard />
    </UserFrame>
  );
}

// The request list and leave form live on their own pages since they read real data (Phase 3).
function UserRequests(): never {
  redirect("/user/requests");
}

function UserLeaveCreate(): never {
  redirect("/user/requests/new?type=leave");
}

function UserAbsenceCreate() {
  return (
    <UserFrame activeModule="requests" showSearch title="Tạo mới đơn vắng mặt">
      <AbsenceRequestCreateBoard />
    </UserFrame>
  );
}

function UserOvertimeCreate() {
  return (
    <UserFrame activeModule="requests" showSearch title="Tạo mới đơn làm thêm">
      <OvertimeRequestCreateBoard />
    </UserFrame>
  );
}

function UserCheckinOutCreate() {
  return (
    <UserFrame activeModule="requests" showSearch title="Tạo mới đơn checkin/out">
      <CheckinOutRequestCreateBoard />
    </UserFrame>
  );
}

function UserShiftChangeCreate() {
  return (
    <UserFrame activeModule="requests" showSearch title="Tạo mới đơn đổi ca">
      <ShiftChangeRequestCreateBoard />
    </UserFrame>
  );
}

function UserResignationCreate() {
  return (
    <UserFrame activeModule="requests" showSearch title="Tạo mới đơn xin thôi việc">
      <ResignationRequestCreateBoard />
    </UserFrame>
  );
}

async function UserProfile({
  activeTab = "overview",
  employeeId
}: {
  activeTab?: ProfileTabKey;
  employeeId?: string;
}) {
  const [sessionUser, directoryData] = employeeId
    ? await Promise.all([getCurrentSessionUser(), getEmployeeDirectoryData()])
    : [await getCurrentSessionUser(), null] as const;
  const employee = directoryData?.employees.find((item) => (
    item.id === employeeId ||
    item.code === employeeId ||
    item.accountId === employeeId
  ));
  const isAdminView = Boolean(employee && sessionUser?.account?.adminRole === "system_admin");
  const permissionKeys = sessionUser?.account?.effectivePermissionKeys ?? [];
  const canManageTermination = isAdminView || permissionKeys.includes("employees.department.manage");
  const isOverview = activeTab === "overview" || (isAdminView && activeTab === "furlough");
  const [terminationResult, rewards, disciplines, welfare] = await Promise.all([
    employee && canManageTermination && activeTab === "overview" ? getEmployeeTermination(employee.id) : null,
    employee && isOverview ? getEmployeeRewards(employee.id) : undefined,
    employee && isOverview ? getEmployeeDisciplines(employee.id) : undefined,
    employee && activeTab === "benefit" ? getEmployeeWelfare(employee.id) : undefined
  ]);
  // Phase 4 task 3: the records (identity, bank, relatives…) only for the resume tab, where they show.
  const recordsResult = employee && activeTab === "resume" ? await getEmployeeRecords(employee.id) : null;
  // Phase 4 task 4: the salary history only for the work tab; left out when the viewer may not see it.
  const [salaryResult, componentsResult, workHistoryResult] = employee && activeTab === "work" ? await Promise.all([getSalaryHistory(employee.id), getSalaryComponents(), getWorkHistory(employee.id)]) : [null, null, null];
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
        employee={employee}
        isAdminView={isAdminView}
        overviewActions={employee && terminationResult && (terminationResult.ok ? (
          terminationResult.termination || employee.status !== "resigned" ? (
            <EmployeeTerminationPanel
              key={employee.id}
              employeeId={employee.id}
              canLock={isAdminView || permissionKeys.includes("system.accounts.manage")}
              termination={terminationResult.termination}
            />
          ) : null
        ) : <p className="account-api-banner" role="alert">{terminationResult.error}</p>)}
        records={recordsResult?.ok ? recordsResult.data : null}
        recordsError={recordsResult && !recordsResult.ok ? recordsResult.error : undefined}
        rewards={rewards}
        disciplines={disciplines}
        welfare={welfare}
        salary={salary}
        workHistory={workHistory}
      />
    </UserFrame>
  );
}

async function UserPersonnelDirectory() {
  const [data, importType] = await Promise.all([getEmployeeDirectoryData(), getEmployeeImportType()]);

  return (
    <UserFrame activeModule="hcns-employees" showSearch title="Danh sách nhân sự">
      <PersonnelDirectoryBoard data={data} importType={importType} />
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
    params?.customMenu === "user-board-requests" ||
    params?.customMenu === "user-board-request"
  ) {
    if (params?.create === "leave") {
      return <UserLeaveCreate />;
    }

    if (params?.create === "absence") {
      return <UserAbsenceCreate />;
    }

    if (params?.create === "overtime") {
      return <UserOvertimeCreate />;
    }

    if (params?.create === "checkin-out") {
      return <UserCheckinOutCreate />;
    }

    if (params?.create === "shift-change") {
      return <UserShiftChangeCreate />;
    }

    if (params?.create === "resignation") {
      return <UserResignationCreate />;
    }

    return <UserRequests />;
  }

  if (
    params?.customMenu === "personnel-profile-profile" ||
    params?.customMenu === "personnel-profile" ||
    params?.customMenu === "hcns-employees"
  ) {
    return <UserPersonnelDirectory />;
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
      ? <UserProfile activeTab={activeTab} employeeId={params.employeeId} />
      : <MyProfile activeTab={activeTab} />;
  }

  return <UserHome dashboardDate={params?.dashboardDate} dashboardPage={params?.dashboardPage} dashboardQueue={params?.dashboardQueue} />;
}
