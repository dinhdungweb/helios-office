import { ContractDirectory } from "@/app-views/contract-directory";
export default async function PersonnelContractDirectoryPage({
  searchParams
}: {
  searchParams?: Promise<{ filter?: string; q?: string; view?: string; preview?: string; tab?: string }>;
}) {
  return <ContractDirectory params={await searchParams} />;
}
