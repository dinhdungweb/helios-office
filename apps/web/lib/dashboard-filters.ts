const companyDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
const dayMs = 86_400_000;

export type PersonnelFilter = "all" | "active" | "new" | "resigned";

export function isContractActive(contract: { status: string }) {
  return contract.status === "active" || contract.status === "renewal_due";
}

export function matchesPersonnelFilter(
  employee: { status?: string | null; startDate?: string | null },
  filter: PersonnelFilter,
  today = companyDate.format()
) {
  if (filter === "active") return employee.status !== "resigned";
  if (filter === "resigned") return employee.status === "resigned";
  if (filter === "new") return employee.startDate?.slice(0, 7) === today.slice(0, 7);
  return true;
}

export function isContractExpiring(
  contract: { status: string; endDate?: string | null },
  today = companyDate.format()
) {
  if (!contract.endDate || !["active", "renewal_due"].includes(contract.status)) return false;
  const days = (Date.parse(contract.endDate.slice(0, 10)) - Date.parse(today)) / dayMs;
  return days >= 0 && days <= 45;
}
