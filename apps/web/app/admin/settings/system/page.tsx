import { SettingsWorkspaceShell } from "@/components/admin/settings-workspace-shell";
import { SystemSettingsBoard } from "@/components/admin/system-settings-board";
import { getCommentSettingsData } from "@/lib/admin-settings-api";

export default async function SystemSettingsPage() {
  const { value } = await getCommentSettingsData();
  return (
    <SettingsWorkspaceShell activeItem="system" mainLabel="Cài đặt hệ thống">
      <SystemSettingsBoard commentLimitHours={value?.commentEditLimitHours ?? null} />
    </SettingsWorkspaceShell>
  );
}
