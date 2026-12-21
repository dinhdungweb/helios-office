import { PersonnelContractDetailBoard } from "@/components/user/personnel-contract-detail-board";
import { UserFrame } from "@/components/user/user-frame";
import { getPersonnelContractDetailData } from "@/lib/personnel-contract-directory-api";
import { getContractTemplates, type ContractTemplatesData } from "@/lib/contract-templates-api";
import { getContractFormOptions, type ContractFormOptions } from "@/lib/contract-form-options";

const NO_OPTIONS: ContractFormOptions = { employees: [], departments: [], positions: [], jobTitles: [], workplaces: [], contractTypes: [], salaryComponents: [] };

type PersonnelContractDetailPageProps = {
  searchParams?: Promise<{
    action?: string | string[];
    ID?: string | string[];
    id?: string | string[];
  }>;
};

function firstParam(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function PersonnelContractDetailPage({ searchParams }: PersonnelContractDetailPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const contractId = firstParam(params?.ID) ?? firstParam(params?.id);
  const data = await getPersonnelContractDetailData(contractId);
  // The appendix dialog lists departments, titles… only for those who may add one.
  const [options, templates] = data.contract?.permissions.canManage
    ? await Promise.all([getContractFormOptions(), getContractTemplates()])
    : [NO_OPTIONS, { items: [], fields: {}, canManage: false } satisfies ContractTemplatesData];
  const applicable = templates.items.filter((template) =>
    (!template.contractType || template.contractType.id === data.contract?.contractType.id) &&
    (!template.requiresSalary || data.contract?.permissions.canViewSalary)
  );
  const title = data.contract?.employee.fullName ?? "Chi tiết hợp đồng";

  return (
    <UserFrame activeModule="hcns-contracts" showSearch title={title}>
      <PersonnelContractDetailBoard initialAction={firstParam(params?.action)} data={data} options={options} templates={applicable} templateError={templates.error} />
    </UserFrame>
  );
}
