import { PersonnelSettingsWorkspaceShell } from "@/components/admin/personnel-settings-workspace-shell";
import { SalaryGradeSettingsBoard } from "@/components/admin/salary-grade-settings-board";
import { getSalaryGradeCatalog } from "@/lib/personnel-grade-actions";

export default async function SalaryGradesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const query = (await searchParams).q?.trim() ?? "";
  const catalog = await getSalaryGradeCatalog();
  return <PersonnelSettingsWorkspaceShell activeItem="salary-grades" searchAction="/admin/settings/salary-grades" searchDefaultValue={query}>
    <SalaryGradeSettingsBoard items={catalog.ok ? catalog.data.items : []} positions={catalog.ok ? catalog.data.positions : []}
      error={catalog.ok ? undefined : catalog.error} query={query}/>
  </PersonnelSettingsWorkspaceShell>;
}
