import { ContractWorkspace } from "@/components/user/contract-workspace";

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
  return <ContractWorkspace contractId={contractId} initialAction={firstParam(params?.action)} />;
}
