import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export type DepartmentStatus = "active" | "archived";

export type DepartmentHead = {
  id: string;
  code: string;
  name: string;
  title: string;
};

export type DepartmentRecord = {
  id: string;
  code: string;
  name: string;
  parentId: string | null;
  parentName: string | null;
  headId: string | null;
  supervisorIds?: string[];
  supervisorsConfigured?: boolean;
  head: DepartmentHead | null;
  permissionStructure: "company" | "branch" | "department";
  departmentType: string | null;
  businessUnit: string | null;
  departmentTypeName: string | null;
  businessUnitName: string | null;
  description: string | null;
  isManagementUnit: boolean;
  status: DepartmentStatus;
  archivedAt?: string | null;
  archivedById?: string | null;
  archivedByName?: string | null;
  archivedByAvatarUrl?: string | null;
  createdAt?: string | null;
  headcount: number;
  childCount: number;
};

export type CatalogKind = "businessUnit" | "departmentType";
export type DepartmentCatalogItem = {
  id: string; kind: CatalogKind; name: string; active: boolean; createdAt: string; updatedAt: string | null;
  createdById: string | null; updatedById: string | null;
  createdByName: string | null; createdByAvatarUrl: string | null; updatedByName: string | null; updatedByAvatarUrl: string | null; departments: string[];
};

export type OrgEmployeeOption = {
  id: string;
  code: string;
  name: string;
  title: string;
  department: string;
};

export type OrgChartData = {
  departments: DepartmentRecord[];
  // Newest first.
  catalogs: DepartmentCatalogItem[];
  employees: OrgEmployeeOption[];
  source: "api" | "unavailable";
  error?: string;
};

type ApiDepartment = {
  id: string;
  code?: string;
  name: string;
  parentId?: string | null;
  parentName?: string | null;
  headId?: string | null;
  supervisorIds?: string[];
  supervisorsConfigured?: boolean;
  head?: DepartmentHead | null;
  permissionStructure?: "company" | "branch" | "department";
  departmentType?: string | null;
  businessUnit?: string | null;
  departmentTypeItem?: { name: string } | null;
  businessUnitItem?: { name: string } | null;
  description?: string | null;
  isManagementUnit?: boolean;
  status?: DepartmentStatus;
  archivedAt?: string | null;
  archivedById?: string | null;
  archivedByName?: string | null;
  archivedByAvatarUrl?: string | null;
  createdAt?: string | null;
  headcount?: number;
  childCount?: number;
};

type ApiEmployee = {
  id: string;
  code: string;
  name?: string;
  fullName?: string;
  title: string;
  department: string;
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

function normalizeDepartment(department: ApiDepartment): DepartmentRecord {
  return {
    id: department.id,
    code: department.code ?? department.id,
    name: department.name,
    parentId: department.parentId ?? null,
    parentName: department.parentName ?? null,
    headId: department.headId ?? null,
    supervisorIds: department.supervisorIds ?? [],
    supervisorsConfigured: department.supervisorsConfigured ?? false,
    head: department.head ?? null,
    permissionStructure: department.permissionStructure ?? "department",
    departmentType: department.departmentType ?? null,
    businessUnit: department.businessUnit ?? null,
    departmentTypeName: department.departmentTypeItem?.name ?? null,
    businessUnitName: department.businessUnitItem?.name ?? null,
    description: department.description ?? null,
    isManagementUnit: department.isManagementUnit ?? false,
    status: department.status ?? "active",
    archivedAt: department.archivedAt ?? null,
    archivedById: department.archivedById ?? null,
    archivedByName: department.archivedByName ?? null,
    archivedByAvatarUrl: department.archivedByAvatarUrl ?? null,
    createdAt: department.createdAt ?? null,
    headcount: department.headcount ?? 0,
    childCount: department.childCount ?? 0
  };
}

function normalizeEmployee(employee: ApiEmployee): OrgEmployeeOption {
  return {
    id: employee.id,
    code: employee.code,
    name: employee.name ?? employee.fullName ?? employee.code,
    title: employee.title,
    department: employee.department
  };
}

export async function getOrgChartData(): Promise<OrgChartData> {
  try {
    const [departments, employees, catalogs] = await Promise.all([
      requestJson<ApiDepartment[]>("/departments?includeArchived=true"),
      requestJson<ApiEmployee[]>("/employees?view=legacy"),
      requestJson<DepartmentCatalogItem[]>("/departments/catalogs")
    ]);

    return {
      departments: departments.map(normalizeDepartment),
      catalogs,
      employees: employees.map(normalizeEmployee),
      source: "api"
    };
  } catch (error) {
    return {
      departments: [],
      catalogs: [],
      employees: [],
      source: "unavailable",
      error: error instanceof Error ? error.message : "Cannot reach org chart API"
    };
  }
}

// One "Khối nghiệp vụ" or "Loại phòng ban"; null when it was deleted.
export async function getDepartmentCatalog(id: string): Promise<{ item: DepartmentCatalogItem | null } | { error: true }> {
  try {
    return { item: (await requestJson<DepartmentCatalogItem[]>("/departments/catalogs")).find((row) => row.id === id) ?? null };
  } catch {
    return { error: true };
  }
}

// Read the two authorized catalogs only when a department dialog opens.
// Do not send the permission keys or account details to the client.
export async function getDepartmentSupervisorGroups() {
  type Item = {id:string; name:string; code?:string; status:string; archivedAt?:string|null};
  const catalog = async (path:string, prefix:string, description:string) => {
    const rows = await requestJson<Item[]>(path).catch(() => []);
    return rows.filter(row => row.status === "active" && !row.archivedAt)
      .map(row => ({value: prefix + row.id, label: row.name, description: [description,row.code].filter(Boolean).join(" · ")}));
  };
  return (await Promise.all([
    catalog("/job-positions", "@position:", "Vị trí"),
    catalog("/account-access/groups", "@permission:", "Nhóm người dùng")
  ])).flat();
}
