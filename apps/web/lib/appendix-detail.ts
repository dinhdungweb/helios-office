import { contractToday } from "./contract-page-rules";
import type { ContractAppendix, ContractDetail, ContractStatus } from "./contracts";

export function appendixHref(parent: string, id: string) {
  return (
    "/apps/personnel-contract-appendix/view?ID=" + encodeURIComponent(id) + "&parent=" + encodeURIComponent(parent)
  );
}
export function appendixStatus(parent: ContractDetail, item: ContractAppendix): ContractStatus {
  const today = contractToday();
  if (parent.status === "terminated" || parent.status === "superseded") return parent.status;
  if (item.effectiveFrom > today) return "not_started";
  if (item.termination && item.termination.date < today) return "terminated";
  const end = item.effectiveTo ?? parent.effectiveEnd;
  return parent.status === "expired" || (end && end < today) ? "expired" : "active";
}
export function appendixDetail(parent: ContractDetail, item: ContractAppendix): ContractDetail {
  return {
    ...parent,
    ...item.changes,
    code: item.code,
    id: item.id,
    createdAt: item.createdAt,
    signer: item.signer ?? null,
    jobLevel: item.jobLevel,
    creatorName: item.creatorName,
    signedDate: item.signedDate,
    note: item.note,
    terminatedAt: item.termination?.date ?? null,
    terminationReason: item.termination?.reason ?? null,
    terminationNote: null,
    startDate: item.effectiveFrom,
    endDate: item.effectiveTo,
    effectiveEnd: item.effectiveTo ?? parent.effectiveEnd,
    status: appendixStatus(parent, item),
    renewedBy: null,
    renewedFrom: null,
    authorizationNumber: null,
    currencyCode: null,
    exchangeRate: null,
    salary: parent.salary ? { basicSalary: null, insuranceSalary: null, allowances: [] } : null,
    salaryProfiles: parent.salaryProfiles.filter((p) => p.sourceType === "appendix" && p.sourceId === item.id),
    maskedSalaryPeriods: parent.maskedSalaryPeriods?.filter((p) => p.appendixId === item.id),
    appendices: [],
    appendixCount: 0
  };
}
