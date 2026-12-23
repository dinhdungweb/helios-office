import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { ContractDetail, ContractStatus, ContractSummary, ContractType } from "@/lib/contracts";

// Phase 4 task 5: contracts from GET /contracts (data scope applied by the API).

export type PersonnelContractStatus = ContractStatus;

export type PersonnelContractRecord = {
  money?: (number|undefined)[];
  request?: ContractOptions["pending"][number];
  id: string;
  code: string;
  updatedAt?: string;
  extra: Pick<ContractSummary,"contractType"|"department"|"workingHours"|"signer"|"terminatedAt"|"terminationReason"|"note"|"appendixCount"|"authorizationNumber"|"exchangeRate"|"currencyCode">;
  creatorName: string;
  canManage: boolean;
  approved: boolean;
  savedDirectly?: boolean;
  workMode: string;
  level: string;
  workplace: string;
  createdAt?: string | null;
  employeeCode?: string | null;
  employeeId?: string | null;
  employeeName: string;
  departmentName: string;
  positionName?: string | null;
  jobTitleName?: string | null;
  contractName: string;
  digitalStatus: string;
  signingProfileStatus: string;
  signedCompletedAt?: string | null;
  signedDate?: string | null;
  startDate: string;
  endDate?: string | null;
  status: PersonnelContractStatus;
};

export type PersonnelContractDirectoryData = {
  contracts: PersonnelContractRecord[];
  error?: string;
  source: "api" | "unavailable";
};

export type PersonnelContractDetailData = {
  contract: ContractDetail | null;
  error?: string;
  source: "api" | "unavailable";
};

async function requestJson<T>(path: string) {
  const accessToken = await getSessionAccessToken();
  const response = await fetch(`${getApiBaseUrl()}${path}`, { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, cache: "no-store" });
  if (!response.ok) throw Object.assign(new Error(`${path} returned ${response.status}`), { status: response.status });
  return response.json() as Promise<T>;
}

function toRecord(contract: ContractSummary): PersonnelContractRecord {
  return {
    id: contract.id,
    updatedAt: contract.updatedAt,
    extra: {contractType: contract.contractType, department: contract.department, workingHours: contract.workingHours,
      signer: contract.signer, terminatedAt: contract.terminatedAt, terminationReason: contract.terminationReason,
      note: contract.note, appendixCount: contract.appendixCount, authorizationNumber: contract.authorizationNumber,
      currencyCode: contract.currencyCode, exchangeRate: contract.exchangeRate},
    code: contract.code ?? "--",
    // Digital signing (CT, Phase 4 later) is not built yet: shown as not created, like 1Office.
    creatorName: contract.creatorName ?? "--",
    canManage: !!contract.canManage && contract.storedStatus === "active",
    approved: !!contract.approved,
    savedDirectly: contract.savedDirectly,
    workMode: contract.workMode ?? "",
    level: contract.jobLevel?.name ?? "--",
    workplace: contract.workplace?.name ?? "--",
    createdAt: contract.createdAt,
    employeeCode: contract.employee.code,
    employeeId: contract.employee.id,
    employeeName: contract.employee.fullName,
    departmentName: contract.department?.name ?? contract.employee.departmentName ?? "--",
    positionName: contract.position?.name ?? null,
    jobTitleName: contract.jobTitle?.name ?? null,
    contractName: contract.contractType.name,
    digitalStatus: "Chưa tạo",
    signingProfileStatus: "--",
    signedCompletedAt: null,
    signedDate: contract.signedDate,
    startDate: contract.startDate,
    endDate: contract.effectiveEnd,
    status: contract.status
  };
}

export async function getPersonnelContractDirectoryData(): Promise<PersonnelContractDirectoryData> {
  try {
    const contracts = await requestJson<ContractSummary[]>("/contracts");
    return { contracts: contracts.map(toRecord), source: "api" };
  } catch (error) {
    return { contracts: [], error: error instanceof Error ? error.message : "Cannot reach contract API", source: "unavailable" };
  }
}

export async function getContractTransferTypes() {
  type TransferType = { type: string; columns: Array<{ key: string; header: string }> };
  const [imports, exports] = await Promise.all([
    requestJson<TransferType[]>("/imports/types").catch(() => []),
    requestJson<TransferType[]>("/exports/types").catch(() => [])
  ]);
  const records = imports.find(({ type }) => type === "contract-records");
  const canPay = records && await requestJson<{canPay:boolean}>("/contracts/import/fields").then(r=>r.canPay).catch(()=>false);
  return { importType: records ? { ...records, canPay } : null, canExport: exports.some(({ type }) => type === "contracts") };
}

export async function getEmployeeContracts(employeeId: string) {
  try {
    const contracts = await requestJson<ContractSummary[]>(`/contracts?employeeId=${encodeURIComponent(employeeId)}`);
    return { contracts };
  } catch {
    return { error: "Không tải được danh sách hợp đồng của nhân sự này." };
  }
}

export async function getPersonnelContractDetailData(contractId?: string | null): Promise<PersonnelContractDetailData> {
  const id = contractId?.trim();
  if (!id || !/^[\w-]+$/.test(id)) return { contract: null, source: "api" };
  try {
    return { contract: await requestJson<ContractDetail>(`/contracts/${id}`), source: "api" };
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status === 404) return { contract: null, source: "api" };
    return { contract: null, error: error instanceof Error ? error.message : "Cannot reach contract API", source: "unavailable" };
  }
}

export async function getContractTypes(includeArchived = false): Promise<ContractType[]> {
  try {
    return await requestJson<ContractType[]>(`/contract-types${includeArchived ? "?includeArchived=true" : ""}`);
  } catch {
    return [];
  }
}

export async function getContractTypesResult(): Promise<{ ok: true; data: ContractType[] } | { ok: false; error: string }> {
  try {
    return { ok: true, data: await requestJson<ContractType[]>("/contract-types?includeArchived=true") };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Cannot reach contract type API" };
  }
}

export type ContractOptions = {
  salary: boolean;
  components: { id: string; name: string }[];
  pending: { id: string; number: string; code: string; employee: string; step: string; approvalStatus?: string; approvers?: string[]; sourceId: string|null }[];
};
export async function getContractDirectoryOptions():Promise<ContractOptions> {
  return requestJson<ContractOptions>("/contracts/directory/options").catch(()=>({salary:false,components:[],pending:[]}));
}

export async function getAppendixActivity(id: string) {
  return requestJson<Pick<ContractDetail, "comments" | "history" | "files">>(
    `/contract-appendices/${encodeURIComponent(id)}/activity`
  );
}
