import { ContractImportPage } from "@/components/user/contract-import-page";

export default async function Page({ searchParams }: { searchParams: Promise<{ ID?: string }> }) {
  return <ContractImportPage screen="detail" id={(await searchParams).ID} />;
}
