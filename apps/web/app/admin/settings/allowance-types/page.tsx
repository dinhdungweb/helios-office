import { PersonnelSettingsWorkspaceShell } from "@/components/admin/personnel-settings-workspace-shell";
import { ContractCatalogBoard } from "@/components/admin/contract-catalog-board";
import { getContractCatalog } from "@/lib/contract-catalog-actions";

export default async function ContractCatalogPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const query = (await searchParams).q?.trim() ?? "";
  const catalog = await getContractCatalog("allowance");
  return <PersonnelSettingsWorkspaceShell activeItem="allowance-types" searchAction="/admin/settings/allowance-types" searchDefaultValue={query}>
    <ContractCatalogBoard items={catalog.ok ? catalog.data.items : []} kind="allowance"
      error={catalog.ok ? undefined : catalog.error} query={query}/>
  </PersonnelSettingsWorkspaceShell>;
}
