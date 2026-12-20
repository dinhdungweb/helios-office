import { ContractCatalogIO } from "@/components/admin/contract-catalog-io";

export default async function SalaryMethodImportDetailPage({ searchParams }: { searchParams: Promise<{ ID?: string }> }) {
  return <ContractCatalogIO kind="salary" view="detail" id={(await searchParams).ID}/>;
}
