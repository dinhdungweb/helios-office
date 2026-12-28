import { PersonnelSettingsWorkspaceShell } from "@/components/admin/personnel-settings-workspace-shell";
import { ReceiptSettings } from "@/components/admin/receipt-settings";
import { getReceiptsAction } from "@/lib/personnel-category-actions";

export default async function ReceiptSettingsPage() {
  const result = await getReceiptsAction();
  return (
    <PersonnelSettingsWorkspaceShell
      activeItem="employee-profile-general"
      searchAction="/admin/settings/employee-profile-general"
    >
      {result.ok ? (
        <ReceiptSettings policy={result.data.policy} canManage={result.data.canManage} />
      ) : (
        <p role="alert">{result.error}</p>
      )}
    </PersonnelSettingsWorkspaceShell>
  );
}
