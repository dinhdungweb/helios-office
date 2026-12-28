import { PersonnelSettingsWorkspaceShell } from "@/components/admin/personnel-settings-workspace-shell";
import { PersonnelCategoryBoard } from "@/components/admin/personnel-category-board";
export default function ReceiptTypesPage() {
  return (
    <PersonnelSettingsWorkspaceShell
      activeItem="employee-receipts"
      searchAction="/admin/settings/employee-receipts"
    >
      <PersonnelCategoryBoard kind="receives" />
    </PersonnelSettingsWorkspaceShell>
  );
}
