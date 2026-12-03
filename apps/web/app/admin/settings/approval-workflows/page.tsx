import { ApprovalWorkflowSettingsBoard } from "@/components/admin/approval-workflow-settings-board";
import { PersonnelSettingsWorkspaceShell } from "@/components/admin/personnel-settings-workspace-shell";
import { UserFrame } from "@/components/user/user-frame";
import { getApprovalWorkflowData } from "@/lib/approval-workflow-api";
import { isRequestWorkflowObject } from "@/lib/approval-workflow-scope";

export default async function ApprovalWorkflowsSettingsPage({ searchParams }: { searchParams?: Promise<{ q?: string; scope?: string }> }) {
  const params = searchParams ? await searchParams : undefined;
  const query = params?.q?.trim() ?? "";
  const data = await getApprovalWorkflowData();
  if (params?.scope === "requests") {
    const scopedData = { ...data, workflows: data.workflows.filter((workflow) => isRequestWorkflowObject(workflow.objectType)) };
    return (
      <UserFrame activeModule="requests" title="Cài đặt đơn từ">
        <ApprovalWorkflowSettingsBoard data={scopedData} query={query} requestScope />
      </UserFrame>
    );
  }
  return (
    <PersonnelSettingsWorkspaceShell activeItem="approval" searchAction="/admin/settings/approval-workflows" searchDefaultValue={query}>
      <ApprovalWorkflowSettingsBoard data={data} query={query} />
    </PersonnelSettingsWorkspaceShell>
  );
}
