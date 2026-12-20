import { ContractCatalogIO } from "@/components/admin/contract-catalog-io";

export default async function AllowanceTypeImportDetailPage({ searchParams }: { searchParams: Promise<{ ID?: string }> }) {
  return <ContractCatalogIO kind="allowance" view="detail" id={(await searchParams).ID}/>;
}
