import { MachineHistory } from "@/components/attendance/machine-tools";
import { ContractDenied } from "@/components/user/contract-denied";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { contractPageAllowed } from "@/lib/contract-page-rules";

export default async function ContractExportHistoryPage() {
  const session = await getCurrentSessionUserOrSignOut();
  if (!contractPageAllowed(session?.account)) return <ContractDenied />;
  return (
    <UserFrame activeModule="hcns-contracts" title="Lịch sử export Hợp đồng lao động">
      <MachineHistory exportType="contracts" />
    </UserFrame>
  );
}
