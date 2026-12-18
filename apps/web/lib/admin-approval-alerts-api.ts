import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import { isProbationEmployee } from "@/lib/employee-profile-display";

type FetchResult<T> = {
  error?: string;
  source: "api" | "unavailable";
  value: T | null;
};

// GET /approvals/alerts (AP-24).
type AlertPerson = { id: string; code?: string; fullName: string; department?: { name?: string } | null };
type AlertStep = {
  stepId: string;
  stepName: string;
  dueAt: string | null;
  overdueHours: number;
  handledAt: string | null;
  assignees: Array<{ id: string; fullName: string; resolvedFrom: string; onBehalfOfId: string | null }>;
  request: { id: string; code: string; type: string; typeLabel: string; title: string; submittedAt: string | null; requester: AlertPerson };
};
type ApprovalAlertsRecord = {
  summary: { pending: number; overdue: number; dueSoon: number; needsAttention: number; unassigned: number; defaultWorkflow: number };
  overdue: AlertStep[];
  dueSoon: AlertStep[];
  unassigned: AlertStep[];
  needsAttention: Array<{ id: string; code: string; typeLabel: string; title: string; submittedAt: string | null; requester: AlertPerson; problem: string }>;
};

type DeviceAuthRequestRecord = {
  id: string;
  employeeCode?: string;
  employeeName: string;
  department: string;
  deviceName: string;
  deviceId: string;
  status: "pending" | "approved" | "rejected" | "locked";
  submittedAt: string;
  note?: string | null;
};

type EmployeeRecord = {
  id: string;
  code: string;
  fullName?: string;
  title?: string;
  status?: string;
  startDate?: string;
  officialStartDate?: string | null;
  employeeType?: string | null;
  department?: {
    name?: string;
  } | string | null;
};

type AttendanceSummary = {
  totalRecords: number;
  validRecords: number;
  recordsNeedReview: number;
};

type AccountSummary = {
  pendingActivation: number;
};

type AdminSettingsPayload = {
  overview: {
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

export type AdminApprovalCategory = "approval" | "security" | "deadline" | "workflow" | "system";
export type AdminApprovalPriority = "normal" | "high" | "critical";
export type AdminApprovalStatus = "pending" | "assigned" | "approved" | "rejected" | "resolved";

export type AdminApprovalItem = {
  id: string;
  assignee: string;
  category: AdminApprovalCategory;
  createdAt: string;
  department: string;
  description: string;
  dueAt: string;
  href: string;
  priority: AdminApprovalPriority;
  requester: string;
  source: string;
  status: AdminApprovalStatus;
  title: string;
};

export type AdminAlertGroup = {
  category: AdminApprovalCategory;
  count: number;
  description: string;
  href: string;
  id: string;
  priority: AdminApprovalPriority;
  title: string;
};

export type AdminSystemNotification = {
  description: string;
  id: string;
  status: "info" | "warning" | "critical";
  time: string;
  title: string;
};

export type AdminApprovalAlertsData = {
  alerts: AdminAlertGroup[];
  errors: string[];
  generatedAt: string;
  items: AdminApprovalItem[];
  notifications: AdminSystemNotification[];
  source: "api" | "partial" | "unavailable";
  summary: {
    pendingApprovals: number;
    securityAlerts: number;
    deadlineAlerts: number;
    workflowAlerts: number;
    systemNotifications: number;
  };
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

async function readData<T>(path: string): Promise<FetchResult<T>> {
  try {
    return {
      source: "api",
      value: await requestJson<T>(path)
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : `${path} unavailable`,
      source: "unavailable",
      value: null
    };
  }
}

function formatDate(value?: string | null) {
  if (!value) {
    return "Chưa xác định";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(date);
}

function formatDateTime(value?: string | null) {
  if (!value) {
    return "Chưa xác định";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

function getDepartmentName(employee: EmployeeRecord) {
  if (typeof employee.department === "string") {
    return employee.department;
  }

  return employee.department?.name ?? "Chưa gán phòng ban";
}

function daysUntil(value?: string | null) {
  if (!value) {
    return Number.POSITIVE_INFINITY;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return Number.POSITIVE_INFINITY;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  date.setHours(0, 0, 0, 0);

  return Math.ceil((date.getTime() - today.getTime()) / 86400000);
}

const requestHref = (id: string) => `/user/requests/detail?id=${id}`;
const assigneeNames = (step: AlertStep) => (step.assignees.length > 0 ? step.assignees.map((item) => item.fullName).join(", ") : "Chưa có người duyệt");

// AP-24: approval problems from the engine itself — overdue and due-soon steps, requests nobody can
// approve, steps left with nobody to decide.
function buildApprovalRequests(alerts: ApprovalAlertsRecord | null): AdminApprovalItem[] {
  if (!alerts) return [];
  const fromStep = (step: AlertStep, kind: "overdue" | "due_soon" | "unassigned"): AdminApprovalItem => ({
    id: `${kind}-${step.stepId}`,
    assignee: assigneeNames(step),
    category: kind === "unassigned" ? "workflow" : kind === "overdue" ? "approval" : "deadline",
    createdAt: formatDateTime(step.request.submittedAt),
    department: step.request.requester.department?.name ?? "Chưa rõ phòng ban",
    description: [
      `${step.request.code} · ${step.stepName}`,
      kind === "overdue" ? `quá hạn ${step.overdueHours} giờ` : null,
      kind === "unassigned" ? "không còn ai chờ duyệt ở bước này" : null
    ]
      .filter(Boolean)
      .join(" · "),
    dueAt: formatDateTime(step.dueAt),
    href: requestHref(step.request.id),
    priority: kind === "due_soon" ? "high" : "critical",
    requester: step.request.requester.fullName,
    source: step.request.typeLabel,
    status: "pending",
    title: kind === "overdue" ? "Đơn quá hạn duyệt" : kind === "due_soon" ? "Đơn sắp hết hạn duyệt" : "Bước duyệt không có người xử lý"
  });
  return [
    ...alerts.overdue.map((step) => fromStep(step, "overdue")),
    ...alerts.dueSoon.map((step) => fromStep(step, "due_soon")),
    ...alerts.unassigned.map((step) => fromStep(step, "unassigned")),
    ...alerts.needsAttention.map((request) => ({
      id: `attention-${request.id}`,
      assignee: "Quản trị quy trình",
      category: "workflow" as const,
      createdAt: formatDateTime(request.submittedAt),
      department: request.requester.department?.name ?? "Chưa rõ phòng ban",
      description: `${request.code} · ${request.problem}`,
      dueAt: "Cần xử lý",
      href: requestHref(request.id),
      priority: "critical" as const,
      requester: request.requester.fullName,
      source: request.typeLabel,
      status: "pending" as const,
      title: "Đơn cần kiểm tra quy trình"
    }))
  ];
}

function buildSecurityAlerts(deviceRequests: DeviceAuthRequestRecord[], accounts: AccountSummary | null): AdminApprovalItem[] {
  const deviceItems = deviceRequests
    .filter((request) => request.status === "pending")
    .map((request) => ({
      id: `device-${request.id}`,
      assignee: "IT Admin",
      category: "security" as const,
      createdAt: request.submittedAt,
      department: request.department,
      description: `${request.deviceName} · ${request.deviceId}`,
      dueAt: "Hôm nay",
      href: "/admin/settings/accounts/device-auth",
      priority: "critical" as const,
      requester: request.employeeName,
      source: "Xác thực thiết bị",
      status: "pending" as const,
      title: "Thiết bị mới chờ xác thực"
    }));

  if ((accounts?.pendingActivation ?? 0) === 0) {
    return deviceItems;
  }

  return [
    ...deviceItems,
    {
      id: "account-pending-activation",
      assignee: "System Admin",
      category: "security",
      createdAt: "Hôm nay",
      department: "Toàn hệ thống",
      description: `${accounts?.pendingActivation ?? 0} tài khoản đã cấp nhưng chưa kích hoạt đăng nhập.`,
      dueAt: "Hôm nay",
      href: "/admin/settings/accounts",
      priority: "high",
      requester: "Hệ thống",
      source: "Tài khoản",
      status: "assigned",
      title: "Tài khoản chưa kích hoạt"
    }
  ];
}

type ExpiringContract = {
  id: string;
  type: string;
  endDate: string;
  daysRemaining: number;
  employee: { fullName: string; department: string };
};

function buildDeadlineAlerts(employees: EmployeeRecord[], contracts: ExpiringContract[]): AdminApprovalItem[] {
  const contractItems: AdminApprovalItem[] = contracts.map((contract) => ({
    id: `contract-${contract.id}`,
    assignee: "HCNS",
    category: "deadline",
    createdAt: "Tự động",
    department: contract.employee.department,
    description: `${contract.type} · Còn ${contract.daysRemaining} ngày`,
    dueAt: formatDate(contract.endDate),
    href: `/apps/personnel-contract-contract/view?ID=${encodeURIComponent(contract.id)}`,
    priority: contract.daysRemaining <= 15 ? "critical" : "high",
    requester: contract.employee.fullName,
    source: "Hợp đồng",
    status: "pending",
    title: "Hợp đồng sắp hết hạn"
  }));

  const probationItems = employees
    .filter((employee) => {
      const isProbation = isProbationEmployee(employee);
      const remainingDays = daysUntil(employee.officialStartDate);

      return isProbation && remainingDays >= 0 && remainingDays <= 30;
    })
    .map((employee) => ({
      id: `probation-${employee.id}`,
      assignee: "HCNS",
      category: "deadline" as const,
      createdAt: "Tự động",
      department: getDepartmentName(employee),
      description: `${employee.title ?? "Nhân sự"} · cần đánh giá thử việc trước khi chính thức.`,
      dueAt: formatDate(employee.officialStartDate),
      href: "/apps/personnel-profile-profile",
      priority: "high" as const,
      requester: employee.fullName ?? employee.code,
      source: "Thử việc",
      status: "pending" as const,
      title: "Hết hạn thử việc"
    }));

  return [...contractItems, ...probationItems].slice(0, 8);
}

function buildWorkflowAlerts(
  attendance: AttendanceSummary | null,
  settings: AdminSettingsPayload | null
): AdminApprovalItem[] {
  const items: AdminApprovalItem[] = [];

  if ((attendance?.recordsNeedReview ?? 0) > 0) {
    items.push({
      id: "attendance-review",
      assignee: "HR Ops",
      category: "workflow",
      createdAt: "Hôm nay",
      department: "Toàn công ty",
      description: `${attendance?.recordsNeedReview ?? 0} bản ghi công cần rà soát trước khi khóa bảng công.`,
      dueAt: "Hôm nay",
      href: "/user?customMenu=user-board-attendance",
      priority: "high",
      requester: "Hệ thống chấm công",
      source: "Chấm công",
      status: "assigned",
      title: "Dữ liệu công cần xử lý"
    });
  }

  if ((settings?.overview.needsReview ?? 0) > 0) {
    items.push({
      id: "settings-review",
      assignee: "System Admin",
      category: "workflow",
      createdAt: "Hôm nay",
      department: "Hệ thống",
      description: `${settings?.overview.needsReview ?? 0} cấu hình đang ở trạng thái cần rà soát.`,
      dueAt: "Tuần này",
      href: "/admin/settings",
      priority: "normal",
      requester: "Hệ thống",
      source: "Cấu hình",
      status: "assigned",
      title: "Cấu hình cần rà soát"
    });
  }

  return items;
}

function buildSystemNotifications(settings: AdminSettingsPayload | null): AdminSystemNotification[] {
  const eventNotifications: AdminSystemNotification[] =
    settings?.events.slice(0, 4).map((event) => ({
      id: `event-${event.id}`,
      description: `${event.actor} · ${event.target}`,
      status: event.severity,
      time: event.time,
      title: event.action
    })) ?? [];
  return eventNotifications;
}

function buildAlertGroups(items: AdminApprovalItem[], notifications: AdminSystemNotification[]): AdminAlertGroup[] {
  const countByCategory = (category: AdminApprovalCategory) => items.filter((item) => item.category === category).length;

  return [
    {
      id: "approval-requests",
      category: "approval",
      count: countByCategory("approval"),
      description: "Đơn quá hạn duyệt (bước còn mở sau thời hạn của quy trình).",
      href: "#approval-table",
      priority: "high",
      title: "Đơn quá hạn duyệt"
    },
    {
      id: "security-alerts",
      category: "security",
      count: countByCategory("security"),
      description: "Thiết bị mới, tài khoản chưa kích hoạt và cảnh báo quyền hạn.",
      href: "#approval-table",
      priority: "critical",
      title: "Bảo mật & tài khoản"
    },
    {
      id: "deadline-alerts",
      category: "deadline",
      count: countByCategory("deadline"),
      description: "Hợp đồng, thử việc và thời hạn hệ thống cần theo dõi.",
      href: "#approval-table",
      priority: "high",
      title: "Vận hành & thời hạn"
    },
    {
      id: "workflow-alerts",
      category: "workflow",
      count: countByCategory("workflow"),
      description: "Dữ liệu công, cấu hình và các điểm nghẽn quy trình.",
      href: "#approval-table",
      priority: "normal",
      title: "Công việc & quy trình"
    },
    {
      id: "system-notifications",
      category: "system",
      count: notifications.length,
      description: "Cập nhật hệ thống, lỗi đồng bộ và thông báo vận hành.",
      href: "#system-notifications",
      priority: "normal",
      title: "Thông báo hệ thống"
    }
  ];
}

export async function getRequestApprovalAlerts() {
  const result = await readData<ApprovalAlertsRecord>("/approvals/alerts");
  return { items: buildApprovalRequests(result.value), ok: result.source === "api" };
}

export async function getAdminApprovalAlertsData(): Promise<AdminApprovalAlertsData> {
  const [alertsResult, deviceResult, employeeResult, attendanceResult, accountResult, settingsResult, contractResult] = await Promise.all([
    readData<ApprovalAlertsRecord>("/approvals/alerts"),
    readData<DeviceAuthRequestRecord[]>("/device-auth/requests"),
    readData<EmployeeRecord[]>("/employees?view=legacy"),
    readData<AttendanceSummary>("/attendance/summary"),
    readData<AccountSummary>("/account-access/summary"),
    readData<AdminSettingsPayload>("/admin-settings"),
    readData<ExpiringContract[]>("/contracts/expiring")
  ]);

  const deviceRequests = deviceResult.value ?? [];
  const employees = employeeResult.value ?? [];
  const attendance = attendanceResult.value;
  const settings = settingsResult.value;
  const accounts = accountResult.value;
  const items = [
    ...buildApprovalRequests(alertsResult.value),
    ...buildSecurityAlerts(deviceRequests, accounts),
    ...buildDeadlineAlerts(employees, contractResult.value ?? []),
    ...buildWorkflowAlerts(attendance, settings)
  ];
  const notifications = buildSystemNotifications(settings);
  const alerts = buildAlertGroups(items, notifications);
  const errors = [alertsResult, deviceResult, employeeResult, attendanceResult, accountResult, settingsResult, contractResult]
    .filter((result) => result.source === "unavailable" && result.error)
    .map((result) => result.error as string);

  return {
    alerts,
    errors,
    generatedAt: new Intl.DateTimeFormat("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    }).format(new Date()),
    items,
    notifications,
    source: errors.length === 0 ? "api" : errors.length >= 5 ? "unavailable" : "partial",
    summary: {
      pendingApprovals: alertsResult.value?.summary.pending ?? 0,
      securityAlerts: items.filter((item) => item.category === "security").length,
      deadlineAlerts: items.filter((item) => item.category === "deadline").length,
      workflowAlerts: items.filter((item) => item.category === "workflow").length,
      systemNotifications: notifications.length
    }
  };
}
