import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import { getEmployeeManagerOptions, type EmployeeDirectoryRecord } from "@/lib/employee-directory-api";

export type DepartmentOption = {
  id: string;
  name: string;
  headcount?: number;
};

export type EmployeeOption = {
  id: string;
  code: string;
  name: string;
  title: string;
  department: string;
};

export type JobPositionOption = {
  id: string;
  code: string;
  name: string;
  family: string | null;
};

export type JobTitleOption = {
  id: string;
  code: string;
  name: string;
  rank: number;
};

export type EmployeeCreateData = {
  departments: DepartmentOption[];
  positions: JobPositionOption[];
  jobTitles: JobTitleOption[];
  jobLevels: { id: string; name: string }[];
  managers: EmployeeOption[];
  source: "api" | "unavailable";
  error?: string;
};

type ApiDepartment = {
  id: string;
  name: string;
  headcount?: number;
};

type ApiEmployee = {
  id: string;
  code: string;
  name?: string;
  fullName?: string;
  title: string;
  department: string;
};

type ApiJobPosition = {
  id: string;
  code: string;
  name: string;
  family?: string | null;
};

type ApiJobTitle = {
  id: string;
  code: string;
  name: string;
  rank?: number;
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

function normalizeEmployee(employee: ApiEmployee): EmployeeOption {
  return {
    id: employee.id,
    code: employee.code,
    name: employee.name ?? employee.fullName ?? employee.code,
    title: employee.title,
    department: employee.department
  };
}

function normalizePosition(position: ApiJobPosition): JobPositionOption {
  return {
    id: position.id,
    code: position.code,
    name: position.name,
    family: position.family ?? null
  };
}

function normalizeJobTitle(title: ApiJobTitle): JobTitleOption {
  return {
    id: title.id,
    code: title.code,
    name: title.name,
    rank: title.rank ?? 0
  };
}

export async function getEmployeeCreateData(): Promise<EmployeeCreateData> {
  try {
    const [departments, positions, jobTitles, jobLevels, employees] = await Promise.all([
      requestJson<ApiDepartment[]>("/departments"),
      requestJson<ApiJobPosition[]>("/job-positions"),
      requestJson<ApiJobTitle[]>("/job-titles"),
      requestJson<{ id: string; name: string }[]>("/job-levels").catch(() => []),
      requestJson<ApiEmployee[]>("/employees?view=legacy")
    ]);

    return {
      departments,
      positions: positions.map(normalizePosition),
      jobTitles: jobTitles.map(normalizeJobTitle),
      jobLevels: jobLevels.map(({ id, name }) => ({ id, name })),
      managers: employees.map(normalizeEmployee),
      source: "api"
    };
  } catch (error) {
    return {
      departments: [],
      positions: [],
      jobTitles: [],
      jobLevels: [],
      managers: [],
      source: "unavailable",
      error: error instanceof Error ? error.message : "Cannot reach employee create API"
    };
  }
}

export async function getEmployeeEditOptions(employee: EmployeeDirectoryRecord): Promise<EmployeeCreateData> {
  const [departmentRows, positionRows, titleRows, levels, managerRows] = await Promise.all([
    requestJson<ApiDepartment[]>("/departments"),
    requestJson<ApiJobPosition[]>("/job-positions"),
    requestJson<ApiJobTitle[]>("/job-titles"),
    requestJson<{ id: string; name: string }[]>("/job-levels").catch(() => []),
    getEmployeeManagerOptions()
  ]);
  const departments = departmentRows.map(({ id, name }) => ({ id, name }));
  const positions = positionRows.map(normalizePosition);
  const jobTitles = titleRows.map(normalizeJobTitle);
  const managers = managerRows.filter(row => row.id !== employee.id)
    .map(({ id, code, fullName, title }) => ({ id, code, name: fullName, title, department: "" }));
  // An archived selection still belongs to this employee until explicitly changed.
  if (!departments.some(row => row.id === employee.departmentId)) {
    departments.push({ id: employee.departmentId, name: employee.department });
  }
  if (employee.positionId && !positions.some(row => row.id === employee.positionId)) {
    positions.push({ id: employee.positionId, code: "", name: employee.positionName ?? "Vị trí hiện tại", family: null });
  }
  if (employee.jobTitleId && !jobTitles.some(row => row.id === employee.jobTitleId)) {
    jobTitles.push({ id: employee.jobTitleId, code: "", name: employee.jobTitleName ?? "Chức vụ hiện tại", rank: 0 });
  }
  if (employee.managerId && !managers.some(row => row.id === employee.managerId)) {
    managers.push({ id: employee.managerId, code: employee.managerCode ?? "", name: employee.managerName ?? "Quản lý hiện tại", title: "", department: "" });
  }
  return {
    departments, positions, jobTitles, jobLevels: levels.map(({ id, name }) => ({ id, name })),
    managers, source: "api"
  };
}
