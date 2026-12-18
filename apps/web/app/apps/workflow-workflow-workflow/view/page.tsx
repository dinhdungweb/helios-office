import { WorkflowAdminShell } from "@/components/workflows/workflow-admin-shell";
import { WorkflowErrorPanel, requireWorkflowDesigner } from "@/components/workflows/workflow-pages";
import { WorkflowTemplateDetailBoard } from "@/components/workflows/workflow-template-detail";
import { getWorkflowTemplate } from "@/lib/workflow-actions";

// WF-02: template page (Tổng quan / Quy trình / Form tùy chỉnh).
export default async function WorkflowTemplateViewPage({ searchParams }: { searchParams?: Promise<{ ID?: string }> }) {
  const params = searchParams ? await searchParams : undefined;
  const access = await requireWorkflowDesigner(`/apps/workflow-workflow-workflow/view?ID=${params?.ID ?? ""}`);
  const result = params?.ID ? await getWorkflowTemplate(params.ID) : { ok: false as const, error: "Thiếu mã quy trình." };
  return <WorkflowAdminShell admin={access.admin} title={result.ok ? result.data.name : "Quy trình"} quickCreateAction={false}>
    {result.ok ? <WorkflowTemplateDetailBoard template={result.data} /> : <WorkflowErrorPanel title="Không mở được quy trình" error={result.error} />}
  </WorkflowAdminShell>;
}
