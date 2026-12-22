import styles from "@/components/attendance/attendance-machines.module.css";
import { MachineHistory } from "@/components/attendance/machine-tools";
import { ContractDenied } from "@/components/user/contract-denied";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { contractProgressMode } from "@/lib/contract-page-rules";

export default async function ContractExportProgressPage({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const session = await getCurrentSessionUserOrSignOut();
  const mode = contractProgressMode(session?.account);
  if (mode === "denied") return <ContractDenied />;
  const { ids } = await searchParams;
  return (
    <UserFrame activeModule="hcns-contracts" title="Danh sách file export (Chỉ giữ lại 1 tuần gần nhất)">
      {mode === "history" ? (
        <MachineHistory key={ids} progress exportType="contracts" job={ids} />
      ) : (
        <section className={styles.board}>
          <p className={styles.empty} role="status">Không tìm thấy kết quả nào</p>
        </section>
      )}
    </UserFrame>
  );
}
