import { ContractTemplateCatalog } from "@/components/user/contract-template-catalog";
import { UserFrame } from "@/components/user/user-frame";
import { getContractTemplates } from "@/lib/contract-templates-api";
import { getContractTypes } from "@/lib/personnel-contract-directory-api";

export default async function ContractTemplatesPage() {
  const [data, types] = await Promise.all([getContractTemplates(true), getContractTypes()]);
  return (
    <UserFrame activeModule="hcns-contracts" title="Mẫu hợp đồng">
      <ContractTemplateCatalog data={data} types={types} />
    </UserFrame>
  );
}
