import { UserFrame } from "./user-frame";
import { ContractDenied } from "./contract-denied";
import { ContractImportScreen, type ImportScreen } from "./contract-import-screen";
import { contractPageAllowed } from "@/lib/contract-page-rules";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { contractImportFields } from "@/lib/import-export-actions";

export async function ContractImportPage({ screen, id }: { screen: ImportScreen; id?: string }) {
  const user = await getCurrentSessionUserOrSignOut();
  if (!contractPageAllowed(user?.account, true)) return <ContractDenied />;
  const result = await contractImportFields(screen === "salary");
  if (!result.ok) return <ContractDenied />;
  return (
    <UserFrame title={screen === "salary" ? "Import" : ""} showSearch={false} activeModule="hcns-contracts">
      <ContractImportScreen key={id ?? screen} screen={screen} id={id} config={result.data} />
    </UserFrame>
  );
}
