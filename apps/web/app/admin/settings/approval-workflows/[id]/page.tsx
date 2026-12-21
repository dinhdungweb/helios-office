import { getContractPolicy } from "@/lib/contract-form-options";
import { ApprovalWorkflowCreateBoard } from "@/components/admin/approval-workflow-create-board";
import { PersonnelSettingsWorkspaceShell } from "@/components/admin/personnel-settings-workspace-shell";
import { StateBlock } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getApprovalWorkflow } from "@/lib/approval-workflow-api";
import { isRequestWorkflowObject } from "@/lib/approval-workflow-scope";
import { getEmployeeDirectoryData } from "@/lib/employee-directory-api";
import { getOrgChartData } from "@/lib/org-chart-api";
import { getPositionTitleData } from "@/lib/position-title-api";

// AP-04 → AP-06: edit a workflow in the same designer; saving a changed diagram makes a new version
// while requests already running keep theirs.
export default async function EditApprovalWorkflowPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ scope?: string }>;
}) {
  const { id } = await params;
  const [loaded, employeeData, orgChartData, positionTitleData, query, policy] = await Promise.all([
    getApprovalWorkflow(id),
    getEmployeeDirectoryData(),
    getOrgChartData(),
    getPositionTitleData(),
    searchParams, getContractPolicy()
  ]);

  const requestScope = query.scope === "requests" && ("error" in loaded || isRequestWorkflowObject(loaded.workflow.objectType));
  const board = "error" in loaded ? (
    <StateBlock tone="error" title="Không mở được quy trình">{loaded.error}</StateBlock>
  ) : (
    <>
      <section className="approval-workflow-version-bar" aria-label="Phiên bản quy trình">
        <strong>Phiên bản hiện tại: {loaded.workflow.currentVersion}</strong>
        <span>
          {loaded.versions.map((version) => `v${version.version}: ${version.requestCount} đơn`).join(" · ")}
        </span>
        {loaded.workflow.validationErrors.length > 0 ? (
          <span className="approval-workflow-version-warning">Sơ đồ chưa hợp lệ nên chưa kích hoạt được: {loaded.workflow.validationErrors.join(" ")}</span>
        ) : null}
      </section>
      <ApprovalWorkflowCreateBoard allowContract={policy.requireApproval}
        departments={orgChartData.departments}
        employees={employeeData.employees}
        initial={loaded.workflow}
        requestScope={requestScope}
        key={`${loaded.workflow.id}-${loaded.workflow.currentVersion}`}
        positions={positionTitleData.positions}
        titles={positionTitleData.titles}
      />
    </>
  );
  return requestScope
    ? <UserFrame activeModule="requests" title="Cài đặt đơn từ">{board}</UserFrame>
    : <PersonnelSettingsWorkspaceShell activeItem="approval" searchAction="/admin/settings/approval-workflows">{board}</PersonnelSettingsWorkspaceShell>;
}
