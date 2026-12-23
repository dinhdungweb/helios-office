import { contractPageAllowed } from "@/lib/contract-page-rules";
import { ContractDenied } from "@/components/user/contract-denied";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { PersonnelContractDetailBoard } from "@/components/user/personnel-contract-detail-board";
import { UserFrame } from "@/components/user/user-frame";
import { AppendixCopy } from "./appendix-editor";
import { getAppendixActivity, getPersonnelContractDetailData } from "@/lib/personnel-contract-directory-api";
import { getContractTemplates } from "@/lib/contract-templates-api";
import { contractLevels, getContractFormOptions, type ContractFormOptions } from "@/lib/contract-form-options";

const NO_OPTIONS: ContractFormOptions = {
  employees: [],
  departments: [],
  positions: [],
  jobTitles: [],
  workplaces: [],
  contractTypes: [],
  salaryComponents: []
};

// Use the same scoped API reads and template permissions in the list and the standalone page.
export async function ContractWorkspace({
  contractId,
  initialAction,
  appendixId,
  copyAppendix,
  embedded = false
}: {
  contractId?: string;
  initialAction?: string;
  appendixId?: string;
  copyAppendix?: boolean;
  embedded?: boolean;
}) {
  const session = await getCurrentSessionUserOrSignOut();
  if (!contractPageAllowed(session?.account)) return <ContractDenied />;
  const data = await getPersonnelContractDetailData(contractId);
  // The appendix dialog lists departments, titles… only for those who may add one.
  const [options, templates, levels] = data.contract?.permissions.canManage
    ? await Promise.all([getContractFormOptions(), getContractTemplates(), contractLevels()])
    : [NO_OPTIONS, await getContractTemplates(), []];
  const applicable = templates.items.filter(
    (template) =>
      (!template.contractType || template.contractType.id === data.contract?.contractType.id) &&
      (!template.requiresSalary || data.contract?.permissions.canViewSalary)
  );
  const appendix = data.contract?.appendices.find((a) => a.id === appendixId);
  if (appendixId && !appendix) return <ContractDenied />;
  const scopedOptions = {
    ...options,
    levels,
    salaryComponents: data.contract?.permissions.canManageSalary ? options.salaryComponents : []
  };
  if (copyAppendix) {
    if (!appendix || !data.contract?.permissions.canManage || data.contract.storedStatus !== "active")
      return <ContractDenied />;
    return (
      <UserFrame activeModule="hcns-contracts" title="Tạo mới phụ lục hợp đồng">
        <AppendixCopy contract={data.contract} options={scopedOptions} item={appendix} />
      </UserFrame>
    );
  }
  const activity = appendix ? await getAppendixActivity(appendix.id).catch(() => null) : null;
  if (appendix && !activity) return <ContractDenied />;
  const title = appendix?.code ?? data.contract?.employee.fullName ?? "Chi tiết hợp đồng";

  const content = (
    <PersonnelContractDetailBoard
      key={contractId}
      accountKey={session!.account!.id}
      embedded={embedded}
      initialAction={initialAction}
      data={activity && data.contract ? { ...data, contract: { ...data.contract, ...activity } } : data}
      appendixId={appendixId}
      options={scopedOptions}
      templates={data.contract?.permissions.canManage ? applicable : []}
      appendixTemplates={templates.items.filter(t=>!t.contractType || t.contractType.id===data.contract?.contractType.id).map(({id,name})=>({id,name}))}
      templateError={templates.error}
    />
  );
  return embedded ? (
    content
  ) : (
    <UserFrame activeModule="hcns-contracts" showSearch title={title}>
      {content}
    </UserFrame>
  );
}
