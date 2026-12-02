import { PersonnelSettingsWorkspaceShell } from "@/components/admin/personnel-settings-workspace-shell";
import { SalaryComponentSettingsBoard } from "@/components/admin/salary-component-settings-board";
import { getSalaryComponents } from "@/lib/salary-profiles-api";

// PY-05 (minimal, Phase 4 task 4): the salary and allowance items chosen on salary profiles.
export default async function SalaryComponentsSettingsPage({ searchParams }: { searchParams?: Promise<{ q?: string }> }) {
  const params = searchParams ? await searchParams : undefined;
  const query = params?.q?.trim() ?? "";
  const result = await getSalaryComponents(true);

  return (
    <PersonnelSettingsWorkspaceShell activeItem="salary-components" searchAction="/admin/settings/salary-components" searchDefaultValue={query}>
      <SalaryComponentSettingsBoard components={result.ok ? result.data : []} error={result.ok ? undefined : result.error} query={query} />
    </PersonnelSettingsWorkspaceShell>
  );
}
