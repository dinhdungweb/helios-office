import { contractPageAllowed } from "@/lib/contract-page-rules";
import { ContractDenied } from "@/components/user/contract-denied";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { PersonnelContractCreateBoard, type ContractFormMode } from "@/components/user/personnel-contract-create-board";
import { UserFrame } from "@/components/user/user-frame";
import { contractLevels, getContractFormOptions, getContractPolicy } from "@/lib/contract-form-options";
import { getPersonnelContractDetailData } from "@/lib/personnel-contract-directory-api";
import { canManageSalary } from "@/lib/salary-permission";

// CT-03 / CT-04 / CT-05: ?employeeId= preselects the employee, ?renewFrom= renews a contract
// ("Tạo mới" on a contract, like 1Office), ?edit= edits one.
type Params = { employeeId?: string; renewFrom?: string; edit?: string; copy?: string; from?: string };

export default async function PersonnelContractCreatePage({ searchParams }: { searchParams?: Promise<Params> }) {
  const session = await getCurrentSessionUserOrSignOut();
  if (!contractPageAllowed(session?.account, true)) return <ContractDenied />;
  const params = (searchParams ? await searchParams : undefined) ?? {};
  const sourceId = params.edit ?? params.renewFrom ?? params.copy;
  const mode: ContractFormMode = params.edit ? "edit" : params.renewFrom ? "renew" : "create";
  const [options, source, canSetSalary, policy, levels] = await Promise.all([
    getContractFormOptions(),
    sourceId ? getPersonnelContractDetailData(sourceId) : Promise.resolve(null),
    canManageSalary(),
    getContractPolicy(),
    contractLevels()
  ]);
  const contract = source?.contract ?? null;
  const title = mode === "edit" ? "Sửa hợp đồng" : "Tạo mới hợp đồng";

  return (
    <UserFrame activeModule="hcns-contracts" showSearch title={title}>
      {sourceId && (!contract || !contract.permissions.canManage || (mode !== "create" && contract.storedStatus !== "active")) ? (
        <main className="personnel-profile-create-page">
          <section className="account-api-banner" role="alert">
            <strong>Không tìm thấy hợp đồng</strong>
            <span>{source?.error ?? "Hợp đồng không tồn tại hoặc tài khoản hiện tại không có quyền xem."}</span>
          </section>
        </main>
      ) : (
        <PersonnelContractCreateBoard
          key={mode + (sourceId ?? params.employeeId ?? "")}
          levels={levels}
          currencies={Intl.supportedValuesOf("currency")}
          fromList={params.from === "list"}
          contract={contract}
          mode={mode}
          options={options}
          presetEmployeeId={params.employeeId}
          canSetSalary={canSetSalary}
          {...policy}
        />
      )}
    </UserFrame>
  );
}
