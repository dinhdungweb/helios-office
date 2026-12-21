import { contractPageAllowed } from "@/lib/contract-page-rules";
import { ContractDenied } from "@/components/user/contract-denied";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { PersonnelContractDetailBoard } from "@/components/user/personnel-contract-detail-board";
import { UserFrame } from "@/components/user/user-frame";
import { getPersonnelContractDetailData } from "@/lib/personnel-contract-directory-api";
import { getContractTemplates, type ContractTemplatesData } from "@/lib/contract-templates-api";
import { getContractFormOptions, type ContractFormOptions } from "@/lib/contract-form-options";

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
  embedded = false
}: {
  contractId?: string;
  initialAction?: string;
  embedded?: boolean;
}) {
  const session = await getCurrentSessionUserOrSignOut();
  if (!contractPageAllowed(session?.account)) return <ContractDenied />;
  const data = await getPersonnelContractDetailData(contractId);
  // The appendix dialog lists departments, titles… only for those who may add one.
  const [options, templates] = data.contract?.permissions.canManage
    ? await Promise.all([getContractFormOptions(), getContractTemplates()])
    : [NO_OPTIONS, { items: [], fields: {}, canManage: false } satisfies ContractTemplatesData];
  const applicable = templates.items.filter(
    (template) =>
      (!template.contractType || template.contractType.id === data.contract?.contractType.id) &&
      (!template.requiresSalary || data.contract?.permissions.canViewSalary)
  );
  const title = data.contract?.employee.fullName ?? "Chi tiết hợp đồng";

  const content = (
    <PersonnelContractDetailBoard
      key={contractId}
      accountKey={session!.account!.id}
      embedded={embedded}
      initialAction={initialAction}
      data={data}
      options={options}
      templates={applicable}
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
