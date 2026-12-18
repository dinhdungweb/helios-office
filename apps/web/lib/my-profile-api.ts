import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { ContractSummary } from "@/lib/contracts";
import type { EmployeeDirectoryRecord } from "@/lib/employee-directory-api";
import type { EmployeeRecords } from "@/lib/employee-records";
import type { SalaryHistory } from "@/lib/salary-profiles";

type Option = { id: string; name: string };
export type MyProfileData = {
  employee: EmployeeDirectoryRecord;
  records: EmployeeRecords;
  salary: SalaryHistory;
  options: { departments: Option[]; positions: Option[]; jobTitles: Option[]; jobLevels?: Option[] };
};

async function read<T>(path: string): Promise<{ data: T; error?: never } | { data?: never; error: string }> {
  try {
    const token = await getSessionAccessToken();
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: "no-store"
    });
    if (response.ok) return { data: await response.json() as T };
    if (response.status === 403) return { error: "Tài khoản chưa gắn hồ sơ nhân sự." };
    return { error: "Không tải được dữ liệu. Vui lòng thử lại." };
  } catch {
    return { error: "Không kết nối được máy chủ." };
  }
}

export function getMyProfile() {
  return read<MyProfileData>("/employees/me");
}

export function getMyContracts() {
  return read<ContractSummary[]>("/contracts/me");
}
