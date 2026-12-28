import { ContractHistorySearch } from "@/components/user/contract-history-search";
import { MachineHistory } from "@/components/attendance/machine-tools";
import { ContractDenied } from "@/components/user/contract-denied";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { contractPageAllowed } from "@/lib/contract-page-rules";

export default async function ContractExportHistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getCurrentSessionUserOrSignOut();
  if (!contractPageAllowed(session?.account)) return <ContractDenied />;
  const params = await searchParams;
  const filters = new URLSearchParams();
  for (const key of ["s", "author", "date_from", "date_to"]) {
    const val = params[key];
    if (typeof val === "string" && val) filters.set(key, val);
  }
  const status = params["status[]"];
  if (status) filters.set("status", Array.isArray(status) ? status.join(",") : status);
  const query = filters.toString();
  return (
    <UserFrame activeModule="hcns-contracts" title="Lịch sử export Hợp đồng lao động"
      search={<ContractHistorySearch key={query} query={query} authors={[{ value: session!.account!.id, label: session!.account!.displayName }]} />}>
      <MachineHistory key={query} exportType="contracts" historyQuery={query} />
    </UserFrame>
  );
}
