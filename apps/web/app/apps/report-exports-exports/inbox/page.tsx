import { MachineHistory } from "@/components/attendance/machine-tools";
import { ContractDenied } from "@/components/user/contract-denied";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { contractPageAllowed } from "@/lib/contract-page-rules";

export default async function ContractExportProgressPage({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const session = await getCurrentSessionUserOrSignOut();
  if (!contractPageAllowed(session?.account)) return <ContractDenied />;
  const { ids } = await searchParams;
  return (
    <UserFrame activeModule="hcns-contracts" title="Danh sách file export (Chỉ giữ lại 1 tuần gần nhất)">
      <MachineHistory key={ids} progress exportType="contracts" job={ids} />
    </UserFrame>
  );
}
