import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { ContractType } from "@/lib/contracts";
import type { SalaryComponent } from "@/lib/salary-profiles";

// Phase 4 task 5: the lists the contract form and the appendix dialog choose from. Each list loads
// on its own, so one the viewer may not read (403) only leaves that list empty.

export type Option = { id: string; name: string };
export type EmployeeOption = { id: string; code: string; fullName: string; departmentId: string | null; positionId: string | null; jobTitleId: string | null };

export type ContractFormOptions = {
  employees: EmployeeOption[];
  departments: Option[];
  positions: Option[];
  jobTitles: Option[];
  workplaces: Option[];
  contractTypes: ContractType[];
  salaryComponents: SalaryComponent[];
};

async function load<T>(path: string, fallback: T): Promise<T> {
  try {
    const accessToken = await getSessionAccessToken();
    const response = await fetch(`${getApiBaseUrl()}${path}`, { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, cache: "no-store" });
    return response.ok ? ((await response.json()) as T) : fallback;
  } catch {
    return fallback;
  }
}

const named = (items: { id: string; name: string; status?: string }[]) => items.filter((item) => item.status !== "archived").map((item) => ({ id: item.id, name: item.name }));

export function getContractPolicy() {
  return load("/contract-settings/options", { allowCodeEdit: true, requireApproval: false });
}

// AT-57: the lists a custom attendance tab filters by (Phòng ban, Vị trí, Chức vụ).
export async function getOrgFilterOptions(): Promise<Pick<ContractFormOptions, "departments" | "positions" | "jobTitles">> {
  const [departments, positions, jobTitles] = await Promise.all([
    load<{ id: string; name: string; status?: string }[]>("/departments", []),
    load<{ id: string; name: string; status?: string }[]>("/job-positions", []),
    load<{ id: string; name: string; status?: string }[]>("/job-titles", [])
  ]);
  return { departments: named(departments), positions: named(positions), jobTitles: named(jobTitles) };
}

export async function getContractFormOptions(): Promise<ContractFormOptions> {
  const [employees, departments, positions, jobTitles, workplaces, contractTypes, salaryComponents] = await Promise.all([
    load<{ id: string; code: string; fullName: string; departmentId: string | null; positionId: string | null; jobTitleId: string | null }[]>("/employees?view=legacy", []),
    load<{ id: string; name: string; status?: string }[]>("/departments", []),
    load<{ id: string; name: string; status?: string }[]>("/job-positions", []),
    load<{ id: string; name: string; status?: string }[]>("/job-titles", []),
    load<{ id: string; name: string; status?: string }[]>("/workplaces", []),
    load<ContractType[]>("/contract-types", []),
    load<SalaryComponent[]>("/salary-components", [])
  ]);
  return {
    employees: employees.map(({ id, code, fullName, departmentId, positionId, jobTitleId }) => ({ id, code, fullName, departmentId, positionId, jobTitleId })),
    departments: named(departments),
    positions: named(positions),
    jobTitles: named(jobTitles),
    workplaces: named(workplaces),
    contractTypes,
    salaryComponents
  };
}

export async function contractLevels() {
  return named(await load<{ id: string; name: string; status: string }[]>("/job-levels", []));
}
