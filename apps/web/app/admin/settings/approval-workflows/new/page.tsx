import { getContractPolicy } from "@/lib/contract-form-options";
import { ApprovalWorkflowCreateBoard } from "@/components/admin/approval-workflow-create-board";
import { PersonnelSettingsWorkspaceShell } from "@/components/admin/personnel-settings-workspace-shell";
import { UserFrame } from "@/components/user/user-frame";
import { REQUEST_WORKFLOW_OBJECT } from "@/lib/approval-workflow-scope";
import { getEmployeeDirectoryData } from "@/lib/employee-directory-api";
import { getOrgChartData } from "@/lib/org-chart-api";
import { getPositionTitleData } from "@/lib/position-title-api";

export default async function NewApprovalWorkflowSettingsPage({ searchParams }: { searchParams: Promise<{ object?: string }> }) {
  const [employeeData, orgChartData, positionTitleData, params, policy] = await Promise.all([
    getEmployeeDirectoryData(),
    getOrgChartData(),
    getPositionTitleData(), searchParams, getContractPolicy()
  ]);
  const requestScope = params.object === REQUEST_WORKFLOW_OBJECT;
  const board = (
    <ApprovalWorkflowCreateBoard
      allowContract={policy.requireApproval}
      newPayroll={params.object === "payroll_cycle"}
      requestScope={requestScope}
      departments={orgChartData.departments}
      employees={employeeData.employees}
      positions={positionTitleData.positions}
      titles={positionTitleData.titles}
    />
  );
  return requestScope
    ? <UserFrame activeModule="requests" title="Cài đặt đơn từ">{board}</UserFrame>
    : <PersonnelSettingsWorkspaceShell activeItem="approval" searchAction="/admin/settings/approval-workflows">{board}</PersonnelSettingsWorkspaceShell>;
}
