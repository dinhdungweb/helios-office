import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { UpcomingEmployeeEvents } from "@/lib/employee-events";

type AccountSummary = {
  totalAccounts: number;
  activeAccounts: number;
  pendingActivation: number;
  closedAccounts: number;
  systemAdmins: number;
  customizedAccounts: number;
};

type EmployeeRecord = {
  id: string;
  code: string;
  fullName?: string;
  name?: string;
  status?: "active" | "onboarding" | "offboarding" | "resigned";
  startDate?: string;
  endDate?: string | null;
  departmentId?: string;
  department?: string;
  accountId?: string | null;
};

type DepartmentRecord = {
  id: string;
  name: string;
  headcount?: number;
};

type ApprovalAlertsRecord = {
  summary: { pending: number; overdue: number };
  needsAttention: Array<{
    id: string;
    code: string;
    typeLabel: string;
    requester: { fullName: string };
  }>;
};

type AttendanceSummary = {
  totalRecords: number;
  validRecords: number;
  recordsNeedReview: number;
};

type DeviceAuthRequest = {
  id: string;
  employeeName: string;
  department: string;
  deviceName: string;
  status: "pending" | "approved" | "rejected" | "locked";
  submittedAt: string;
};

type AdminSettingsPayload = {
  overview: {
    configured: number;
    needsReview: number;
    planned: number;
  };
  events: Array<{
    id: string;
    time: string;
    actor: string;
    action: string;
    target: string;
    severity: "info" | "warning" | "critical";
  }>;
};

type AnnouncementRecord = {
  id: string;
  title: string;
  publishedAt: string;
  audience: string;
  readRate: number;
};

type DashboardFetchResult<T> = {
  value: T | null;
  source: "api" | "unavailable";
  error?: string;
};

export type AdminDashboardData = {
  source: "api" | "partial" | "unavailable";
  generatedAt: string;
  system: {
    totalEmployees: number;
    activeEmployees: number;
    activeAccounts: number;
    totalAccounts: number;
    accountUsagePercent: number;
  };
  approvals: {
    pendingRequests: number;
    overdueRequests: number;
    securityAlerts: number;
    devicePending: number;
    attendanceNeedReview: number;
    items: Array<{
      id: string;
      title: string;
      description: string;
      tone: "info" | "warning" | "critical";
      href: string;
    }>;
  };
  hrm: {
    newEmployeesThisMonth: number;
    resignedThisMonth: number;
    attendanceRate: number;
    departments: Array<{
      id: string;
      name: string;
      headcount: number;
      percent: number;
    }>;
    monthlyMovement: Array<{
      month: string;
      joined: number;
      resigned: number;
    }>;
  };
  internal: {
    announcements: AnnouncementRecord[];
    employeeEvents: UpcomingEmployeeEvents | null;
    averageReadRate: number;
  };
  operations: {
    settingsConfigured: number;
    settingsNeedReview: number;
    settingsPlanned: number;
    events: AdminSettingsPayload["events"];
  };
  errors: string[];
};

async function requestJson<T>(path: string): Promise<T> {
  const headers = new Headers();
  const accessToken = await getSessionAccessToken();

  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    headers,
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(`${path} returned ${response.status}`);
  }

  return response.json() as Promise<T>;
}

async function readData<T>(path: string): Promise<DashboardFetchResult<T>> {
  try {
    return {
      value: await requestJson<T>(path),
      source: "api"
    };
  } catch (error) {
    return {
      value: null,
      source: "unavailable",
      error: error instanceof Error ? error.message : `${path} unavailable`
    };
  }
}

function percent(value: number, total: number) {
  if (total <= 0) {
    return 0;
  }

  return Math.round((value / total) * 100);
}

function isThisMonth(value?: string | null) {
  if (!value) {
    return false;
  }

  const date = new Date(value);
  const now = new Date();

  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
}

function buildDepartmentBreakdown(employees: EmployeeRecord[], departments: DepartmentRecord[]) {
  const counts = new Map<string, { id: string; name: string; headcount: number }>();

  departments.forEach((department) => {
    counts.set(department.id, {
      id: department.id,
      name: department.name,
      headcount: department.headcount ?? 0
    });
  });

  employees.forEach((employee) => {
    const key = employee.departmentId ?? employee.department ?? "unknown";
    const existing = counts.get(key);

    if (existing) {
      existing.headcount = Math.max(existing.headcount, 0);
      return;
    }

    counts.set(key, {
      id: key,
      name: employee.department ?? "Chưa gán phòng ban",
      headcount: 1
    });
  });

  const total = employees.length || Array.from(counts.values()).reduce((sum, item) => sum + item.headcount, 0);

  return Array.from(counts.values())
    .sort((a, b) => b.headcount - a.headcount || a.name.localeCompare(b.name))
    .slice(0, 5)
    .map((department) => ({
      ...department,
      percent: percent(department.headcount, total)
    }));
}

function buildMonthlyMovement(employees: EmployeeRecord[]) {
  const formatter = new Intl.DateTimeFormat("vi-VN", { month: "2-digit" });
  const now = new Date();

  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    const month = `${formatter.format(date)}/${date.getFullYear()}`;
    const joined = employees.filter((employee) => {
      if (!employee.startDate) {
        return false;
      }

      const startedAt = new Date(employee.startDate);
      return startedAt.getFullYear() === date.getFullYear() && startedAt.getMonth() === date.getMonth();
    }).length;
    const resigned = employees.filter((employee) => {
      if (!employee.endDate) {
        return false;
      }

      const endedAt = new Date(employee.endDate);
      return endedAt.getFullYear() === date.getFullYear() && endedAt.getMonth() === date.getMonth();
    }).length;

    return { month, joined, resigned };
  });
}

function buildApprovalItems(
  alerts: ApprovalAlertsRecord | null,
  devices: DeviceAuthRequest[],
  attendanceSummary: AttendanceSummary | null
) {
  const pendingDevices = devices.filter((request) => request.status === "pending");
  const items = [
    ...(alerts?.needsAttention ?? []).slice(0, 2).map((request) => ({
      id: request.id,
      title: request.typeLabel + " cần kiểm tra",
      description: request.requester.fullName + " · " + request.code,
      tone: "warning" as const,
      href: "/user/requests/detail?id=" + encodeURIComponent(request.id)
    })),
    ...pendingDevices.slice(0, 2).map((request) => ({
      id: request.id,
      title: "Thiết bị chờ xác thực",
      description: `${request.employeeName} · ${request.deviceName}`,
      tone: "critical" as const,
      href: "/admin/settings/accounts/device-auth"
    }))
  ];

  if (attendanceSummary?.recordsNeedReview) {
    items.push({
      id: "attendance-review",
      title: "Dữ liệu công cần rà soát",
      description: `${attendanceSummary.recordsNeedReview} bản ghi chưa hợp lệ`,
      tone: "warning",
      href: "/user/attendance/timesheet"
    });
  }

  return items;
}

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const [
    accountResult,
    employeeResult,
    departmentResult,
    alertsResult,
    attendanceResult,
    deviceResult,
    settingsResult,
    announcementResult,
    employeeEventResult
  ] = await Promise.all([
    readData<AccountSummary>("/account-access/summary"),
    readData<EmployeeRecord[]>("/employees?view=legacy"),
    readData<DepartmentRecord[]>("/departments"),
    readData<ApprovalAlertsRecord>("/approvals/alerts"),
    readData<AttendanceSummary>("/attendance/summary"),
    readData<DeviceAuthRequest[]>("/device-auth/requests"),
    readData<AdminSettingsPayload>("/admin-settings"),
    readData<AnnouncementRecord[]>("/announcements"),
    readData<UpcomingEmployeeEvents>("/employees/upcoming-events")
  ]);
  const employees = employeeResult.value ?? [];
  const departments = departmentResult.value ?? [];
  const accounts = accountResult.value ?? {
    totalAccounts: 0,
    activeAccounts: 0,
    pendingActivation: 0,
    closedAccounts: 0,
    systemAdmins: 0,
    customizedAccounts: 0
  };
  const approvalAlerts = alertsResult.value;
  const attendanceSummary = attendanceResult.value;
  const deviceRequests = deviceResult.value ?? [];
  const settings = settingsResult.value;
  const announcements = announcementResult.value ?? [];
  const errors = [
    accountResult,
    employeeResult,
    departmentResult,
    alertsResult,
    attendanceResult,
    deviceResult,
    settingsResult,
    announcementResult,
    employeeEventResult
  ]
    .filter((result) => result.source === "unavailable" && result.error)
    .map((result) => result.error as string);
  const activeEmployees = employees.filter((employee) => employee.status === "active").length;
  const devicePending = deviceRequests.filter((request) => request.status === "pending").length;
  const attendanceNeedReview = attendanceSummary?.recordsNeedReview ?? 0;
  const validRecords = attendanceSummary?.validRecords ?? 0;
  const totalRecords = attendanceSummary?.totalRecords ?? 0;

  return {
    source: errors.length === 0 ? "api" : errors.length >= 6 ? "unavailable" : "partial",
    generatedAt: new Intl.DateTimeFormat("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    }).format(new Date()),
    system: {
      totalEmployees: employees.length,
      activeEmployees,
      activeAccounts: accounts.activeAccounts,
      totalAccounts: accounts.totalAccounts,
      accountUsagePercent: percent(accounts.activeAccounts, accounts.totalAccounts || employees.length || 1)
    },
    approvals: {
      pendingRequests: approvalAlerts?.summary.pending ?? 0,
      overdueRequests: approvalAlerts?.summary.overdue ?? 0,
      securityAlerts: devicePending + accounts.pendingActivation,
      devicePending,
      attendanceNeedReview,
      items: buildApprovalItems(approvalAlerts, deviceRequests, attendanceSummary)
    },
    hrm: {
      newEmployeesThisMonth: employees.filter((employee) => isThisMonth(employee.startDate)).length,
      resignedThisMonth: employees.filter((employee) => isThisMonth(employee.endDate)).length,
      attendanceRate: totalRecords > 0 ? percent(validRecords, totalRecords) : 0,
      departments: buildDepartmentBreakdown(employees, departments),
      monthlyMovement: buildMonthlyMovement(employees)
    },
    internal: {
      announcements: announcements.slice(0, 3),
      employeeEvents: employeeEventResult.value,
      averageReadRate: announcements.length
        ? Math.round(announcements.reduce((sum, announcement) => sum + announcement.readRate, 0) / announcements.length)
        : 0
    },
    operations: {
      settingsConfigured: settings?.overview.configured ?? 0,
      settingsNeedReview: settings?.overview.needsReview ?? 0,
      settingsPlanned: settings?.overview.planned ?? 0,
      events: settings?.events.slice(0, 6) ?? []
    },
    errors
  };
}
