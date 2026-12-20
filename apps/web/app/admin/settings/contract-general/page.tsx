import { PersonnelSettingsWorkspaceShell } from "@/components/admin/personnel-settings-workspace-shell";
import { ContractGeneralBoard } from "@/components/admin/contract-general-board";
import { getContractGeneralSettings } from "@/lib/contract-general-actions";

export default async function ContractGeneralPage() {
  const settings = await getContractGeneralSettings();
  return <PersonnelSettingsWorkspaceShell activeItem="contract-general" searchAction="/admin/settings/contract-general">
    {settings.ok ? <ContractGeneralBoard initial={settings.data} /> : <p role="alert">{settings.error}</p>}
  </PersonnelSettingsWorkspaceShell>;
}
