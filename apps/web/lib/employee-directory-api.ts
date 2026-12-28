import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { PersonnelFilter } from "@/lib/dashboard-filters";
import { personnelListParams, type PersonnelListQuery } from "@/lib/personnel-list-query";

export type EmployeeDirectoryStatus = "active" | "onboarding" | "offboarding" | "resigned";

export type EmployeeDirectoryRecord = {
  employmentStatus?: {status:string;label:string;startsOn:string|null;leaveFrom:string|null;leaveTo:string|null;returnedOn:string|null;reasonId:string|null;plannedDepartureOn:string|null};
  labels?: Array<{id:string;name:string;color:string;active:boolean}>;
  id: string;
  code: string;
  name: string;
  fullName: string;
  title: string;
  status: EmployeeDirectoryStatus;
  startDate: string;
  officialStartDate?: string | null;
  endDate?: string | null;
  employeeType?: string | null;
  isDigitalContract?: boolean;
  legalEntity?: string | null;
  signatureState?: string | null;
  signatureIssuedOn?: string | null;
  avatarUrl?: string | null;
  workEmail?: string | null;
  workPhone?: string | null;
  attendanceCode?: string | null;
  attendanceMode?: string | null;
  payrollTemplate?: string | null;
  standardWorkdays?: number | null;
  minimumWageRegionId?:string|null;
  minimumWageRegion?:{id:string;name:string;amount:string;active:boolean}|null;
  departmentId: string;
  department: string;
  departmentCode?: string | null;
  positionId?: string | null;
  positionName?: string | null;
  jobTitleId?: string | null;
  jobTitleName?: string | null;
  managerId?: string | null;
  managerName?: string | null;
  managerCode?: string | null;
  accountId?: string | null;
  accountEmail?: string | null;
  accountStatus?: "pending_activation" | "active" | "closed" | null;
  accountUsername?: string | null;
  accountDisplayName?: string | null;
  accountRole?: "system_admin" | "user" | null;
  accountCreatedAt?: string | null;
  permissionGroupId?: string | null;
  profileData?: Record<string, unknown> | null;
  documents?: Array<{
    receiptFields?:string[];
    id: string;
    fieldName: string;
    fileName: string;
    mimeType: string;
    size: number;
    createdAt: string;
  }>;
  contracts?: Array<{
    displayName?: string | null;
    id: string;
    code?: string | null;
    type: string;
    contractType?: { name: string } | null;
    startDate: string;
    endDate?: string | null;
    status: string;
    createdAt: string;
  }>;
  createdAt?: string;
  updatedAt?: string;
};

export type EmployeeDirectoryOption = {
  id: string;
  code?: string;
  name: string;
  description?: string;
  employeeId?: string | null;
  status?: string | null;
};

export type EmployeeDirectoryData = {
  employees: EmployeeDirectoryRecord[];
  departments: EmployeeDirectoryOption[];
  positions: EmployeeDirectoryOption[];
  jobTitles: EmployeeDirectoryOption[];
  accounts: EmployeeDirectoryOption[];
  source: "api" | "unavailable";
  error?: string;
};

export type DirectoryEntry = {
  id: string;
  code: string;
  fullName: string;
  title: string;
  department: { name: string };
  workEmail: string | null;
  workPhone: string | null;
  avatarUrl: string | null;
};

export type DirectoryPage = {
  items: DirectoryEntry[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
};

type PersonnelPage = Omit<DirectoryPage, "items"> & { counts: Record<PersonnelFilter, number> };
export type PersonnelListData = EmployeeDirectoryData & {
  pagination: PersonnelPage;
  jobLevels: { id: string; name: string }[];
};
export type EmployeeManagerOption = Pick<EmployeeDirectoryRecord, "id" | "code" | "fullName" | "title">;

type ApiEmployee = Omit<EmployeeDirectoryRecord, "name" | "fullName" | "status"> & {
  fullName?: string;
  name?: string;
  status?: EmployeeDirectoryStatus;
};

type ApiDepartment = {
  id: string;
  code?: string;
  name: string;
  headcount?: number;
};

type ApiCatalogItem = {
  id: string;
  code: string;
  name: string;
  family?: string | null;
  rank?: number;
};

type ApiAccount = {
  id: string;
  displayName: string;
  email: string;
  employeeId?: string | null;
  status?: string;
  accountStatus?: string;
};

async function requestJson<T>(path: string) {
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

export function getWorkDirectory(q: string, page: number) {
  const params = new URLSearchParams({ q, page: String(page) });
  return requestJson<DirectoryPage>(`/directory?${params}`).catch(() => null);
}

function normalizeEmployee(employee: ApiEmployee): EmployeeDirectoryRecord {
  const fullName = employee.fullName ?? employee.name ?? employee.code;

  return {
    ...employee,
    fullName,
    name: fullName,
    status: employee.status ?? "active",
    title: employee.title || employee.positionName || employee.jobTitleName || "Chưa cập nhật",
    department: employee.department || "Chưa gán phòng ban"
  };
}

function normalizeDepartment(department: ApiDepartment): EmployeeDirectoryOption {
  return {
    id: department.id,
    code: department.code,
    name: department.name,
    description: department.headcount ? `${department.headcount} nhân sự` : department.code
  };
}

function normalizePosition(position: ApiCatalogItem): EmployeeDirectoryOption {
  return {
    id: position.id,
    code: position.code,
    name: position.name,
    description: position.family ? `${position.code} · ${position.family}` : position.code
  };
}

function normalizeJobTitle(title: ApiCatalogItem): EmployeeDirectoryOption {
  return {
    id: title.id,
    code: title.code,
    name: title.name,
    description: `${title.code} · cấp ${title.rank ?? 0}`
  };
}

function normalizeAccount(account: ApiAccount): EmployeeDirectoryOption {
  return {
    id: account.id,
    name: account.displayName,
    description: account.email,
    employeeId: account.employeeId ?? null,
    status: account.status ?? account.accountStatus ?? null
  };
}

async function getEmployeeDirectoryOptions() {
  const [departments, positions, jobTitles, accounts] = await Promise.all([
    requestJson<ApiDepartment[]>("/departments"),
    requestJson<ApiCatalogItem[]>("/job-positions"),
    requestJson<ApiCatalogItem[]>("/job-titles"),
    requestJson<ApiAccount[]>("/account-access/accounts").catch(() => [])
  ]);
  return {
    departments: departments.map(normalizeDepartment),
    positions: positions.map(normalizePosition),
    jobTitles: jobTitles.map(normalizeJobTitle),
    accounts: accounts.map(normalizeAccount)
  };
}

export async function getEmployeeDirectoryData(): Promise<EmployeeDirectoryData> {
  try {
    const [employees, options] = await Promise.all([
      requestJson<ApiEmployee[]>("/employees?view=legacy"),
      getEmployeeDirectoryOptions()
    ]);
    return {
      employees: employees.map(normalizeEmployee),
      ...options,
      source: "api"
    };
  } catch (error) {
    return {
      employees: [],
      departments: [],
      positions: [],
      jobTitles: [],
      accounts: [],
      source: "unavailable",
      error: error instanceof Error ? error.message : "Cannot reach employee directory API"
    };
  }
}

export async function getEmployeeJobLevels() {
  const levels = await requestJson<{ id: string; name: string }[]>("/job-levels?includeArchived=true").catch(() => []);
  return levels.map(({ id, name }) => ({ id, name }));
}

export async function getPersonnelListData(query: PersonnelListQuery): Promise<PersonnelListData> {
  try {
    const params = personnelListParams(query);
    const [{ items, ...pagination }, options, jobLevels] = await Promise.all([
      requestJson<PersonnelPage & { items: ApiEmployee[] }>(`/employees?${params}`),
      getEmployeeDirectoryOptions(),
      getEmployeeJobLevels()
    ]);
    return { employees: items.map(normalizeEmployee), ...options, jobLevels, pagination, source: "api" };
  } catch (error) {
    return {
      employees: [], departments: [], positions: [], jobTitles: [], jobLevels: [], accounts: [],
      pagination: { page: query.page, limit: 50, pageCount: 1, total: 0, counts: { all: 0, active: 0, new: 0, resigned: 0 } },
      source: "unavailable",
      error: error instanceof Error ? error.message : "Không tải được danh sách nhân sự."
    };
  }
}

export function getEmployeeManagerOptions() {
  return requestJson<EmployeeManagerOption[]>("/employees?view=managers");
}

export async function getEmployeeProfileById(id: string) {
  return requestJson<ApiEmployee>(`/employees/${encodeURIComponent(id)}`).then(normalizeEmployee).catch(() => undefined);
}

export async function getEmployeeForEdit(id: string) {
  const employee = await requestJson<ApiEmployee>(`/employees/${encodeURIComponent(id)}/edit`);
  return normalizeEmployee(employee);
}

export async function getLinkableEmployeeAccounts(employeeId: string) {
  const accounts = await requestJson<(ApiAccount & { role?: string })[]>("/account-access/accounts");
  return accounts
    .filter(account => account.role !== "system_admin" && (!account.employeeId || account.employeeId === employeeId))
    .map(normalizeAccount);
}

export type EmployeeImportType = { type: string; columns: Array<{ key: string; header: string }> };

export async function getEmployeeImportType(): Promise<EmployeeImportType | null> {
  const types = await requestJson<EmployeeImportType[]>("/imports/types").catch(() => []);
  if (types.some(({ type }) => type === "employee_mapped")) {
    const options = await requestJson<{ type: string }>("/employees/import/options").catch(() => null);
    if (options) return { type: options.type, columns: [] };
  }
  return types.find(({ type }) => type === "employees") ?? null;
}
