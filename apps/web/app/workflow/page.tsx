import { WorkflowAdminShell } from "@/components/workflows/workflow-admin-shell";
import { requireWorkflowDesigner } from "@/components/workflows/workflow-pages";
import { WorkflowCreateMenu, WorkflowTemplateListBoard } from "@/components/workflows/workflow-template-list";
import { getWorkflowTemplates } from "@/lib/workflow-actions";

// WF-01: "Danh sách quy trình công việc" (Trial: Cài đặt hệ thống › Tự động).
export default async function WorkflowTemplatesPage({ searchParams }: { searchParams?: Promise<{ status?: string; q?: string }> }) {
  const access = await requireWorkflowDesigner("/workflow");
  const params = searchParams ? await searchParams : undefined;
  const status = params?.status === "paused" || params?.status === "all" ? params.status : "active";
  const query = params?.q?.trim().slice(0, 100) ?? "";
  const result = await getWorkflowTemplates(status, query);
  return <WorkflowAdminShell admin={access.admin} title="Danh sách quy trình công việc" quickCreateAction={<WorkflowCreateMenu admin={access.admin} />}>
    <WorkflowTemplateListBoard data={result.ok ? result.data : undefined} error={result.ok ? undefined : result.error} status={status} query={query} />
  </WorkflowAdminShell>;
}
