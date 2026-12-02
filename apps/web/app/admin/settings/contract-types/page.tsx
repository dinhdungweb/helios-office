import { ContractTypeSettingsBoard } from "@/components/admin/contract-type-settings-board";
import { PersonnelSettingsWorkspaceShell } from "@/components/admin/personnel-settings-workspace-shell";
import { getContractTypesResult } from "@/lib/personnel-contract-directory-api";

// CT-08 (Phase 4 task 5): contract types, next to the salary items.
export default async function ContractTypesSettingsPage({ searchParams }: { searchParams?: Promise<{ q?: string }> }) {
  const params = searchParams ? await searchParams : undefined;
  const query = params?.q?.trim() ?? "";
  const result = await getContractTypesResult();

  return (
    <PersonnelSettingsWorkspaceShell activeItem="contract-types" searchAction="/admin/settings/contract-types" searchDefaultValue={query}>
      <ContractTypeSettingsBoard types={result.ok ? result.data : []} error={result.ok ? undefined : result.error} query={query} />
    </PersonnelSettingsWorkspaceShell>
  );
}
