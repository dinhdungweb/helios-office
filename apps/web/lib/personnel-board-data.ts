import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import { isContractActive, isContractExpiring } from "@/lib/dashboard-filters";
import { getEmployeeDirectoryData } from "@/lib/employee-directory-api";
import { getPersonnelContractDirectoryData, type PersonnelContractRecord } from "@/lib/personnel-contract-directory-api";
import { reportPreferenceScope, sanitizeReportWidgets, type ReportPeriod, type ReportTab } from "@/lib/personnel-board-config";

export type ChartGroup = { label: string; count: number };

const companyDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
const numbers = new Intl.Collator("vi");

function groupBy<T>(rows: T[], labelOf: (row: T) => string): ChartGroup[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const label = labelOf(row);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return Array.from(counts, ([label, count]) => ({ label, count }))
    .sort((left, right) => right.count - left.count || numbers.compare(left.label, right.label));
}

async function readPreferences(tab: ReportTab) {
  try {
    const token = await getSessionAccessToken();
    if (!token) return sanitizeReportWidgets(null, tab);
    const response = await fetch(`${getApiBaseUrl()}/user-preferences/${reportPreferenceScope(tab)}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store"
    });
    const preference = response.ok ? await response.json() as { value?: { widgets?: unknown } } : null;
    return sanitizeReportWidgets(preference?.value?.widgets, tab);
  } catch {
    return sanitizeReportWidgets(null, tab);
  }
}

export async function getPersonnelBoardData({ tab, period, selectedDepartments, canReadPeople, canReadContracts }: {
  tab: ReportTab;
  period: ReportPeriod;
  selectedDepartments: readonly string[];
  canReadPeople: boolean;
  canReadContracts: boolean;
}) {
  const [directory, contractDirectory, widgets] = await Promise.all([
    canReadPeople ? getEmployeeDirectoryData() : null,
    canReadContracts ? getPersonnelContractDirectoryData() : null,
    readPreferences(tab)
  ]);
  const today = companyDate.format();
  const thisMonth = today.slice(0, 7);
  const [year, month] = thisMonth.split("-").map(Number);
  const previousMonth = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7);
  const prefix = period === "previous" ? previousMonth : period === "year" ? String(year) : thisMonth;
  const withinPeriod = (value?: string | null) => {
    const date = Date.parse(value ?? "");
    return Number.isFinite(date) && (period === "all" || companyDate.format(date).startsWith(prefix));
  };
  const employees = directory?.employees ?? [];
  const departmentByEmployee = new Map(employees.map(({ id, departmentId }) => [id, departmentId]));
  const departments = (directory?.departments ?? []).map(({ id, name }) => ({ id, name }));
  const validDepartments = new Set(departments.map(({ id }) => id));
  const selected = new Set(selectedDepartments.filter((id) => validDepartments.has(id)));
  const filteredEmployees = employees.filter((employee) => !selected.size || selected.has(employee.departmentId));
  const belongsToDepartment = (contract: PersonnelContractRecord) => !selected.size ||
    Boolean(contract.employeeId && selected.has(departmentByEmployee.get(contract.employeeId) ?? ""));
  const contracts = (contractDirectory?.contracts ?? []).filter(belongsToDepartment);
  const active = filteredEmployees.filter(({ status }) => status !== "resigned");
  const periodEmployees = active.filter(({ createdAt }) => withinPeriod(createdAt));
  const peopleLoaded = directory?.source === "api";
  const contractsLoaded = contractDirectory?.source === "api";
  const genders: Record<string, string> = { male: "Nam", female: "Nữ", other: "Khác" };

  return {
    departments,
    selectedDepartments: [...selected],
    widgets,
    unavailable: directory?.source === "unavailable" || contractDirectory?.source === "unavailable",
    metrics: {
      active: peopleLoaded ? active.length : null,
      headcount: peopleLoaded ? filteredEmployees.length : null,
      newEmployees: peopleLoaded ? periodEmployees.length : null,
      resigned: peopleLoaded ? filteredEmployees.filter(({ status, endDate }) => status === "resigned" && withinPeriod(endDate)).length : null,
      expiring: contractsLoaded ? contracts.filter((contract) => isContractExpiring(contract, today)).length : null,
      newContracts: contractsLoaded ? contracts.filter(({ createdAt }) => withinPeriod(createdAt)).length : null
    },
    charts: {
      gender: peopleLoaded ? groupBy(periodEmployees, ({ profileData }) => genders[String(profileData?.gender)] ?? "Chưa cập nhật") : null,
      departments: peopleLoaded ? groupBy(periodEmployees, ({ department }) => department) : null,
      positions: peopleLoaded ? groupBy(periodEmployees, ({ positionName }) => positionName ?? "Chưa cập nhật") : null,
      contractTypes: contractsLoaded ? groupBy(contracts.filter((contract) => isContractActive(contract) && withinPeriod(contract.createdAt)), ({ contractName }) => contractName) : null
    }
  };
}

export type PersonnelBoardData = Awaited<ReturnType<typeof getPersonnelBoardData>>;
