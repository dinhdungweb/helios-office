import { WorkflowAdminShell } from "@/components/workflows/workflow-admin-shell";
import { WorkflowErrorPanel, requireWorkflowDesigner } from "@/components/workflows/workflow-pages";
import { WorkflowTemplateEditor } from "@/components/workflows/workflow-template-editor";
import { getWorkflowTemplate } from "@/lib/workflow-actions";

// WF-02 / WF-04: "Cài đặt" of a template.
export default async function WorkflowTemplateUpdatePage({ searchParams }: { searchParams?: Promise<{ ID?: string }> }) {
  const params = searchParams ? await searchParams : undefined;
  const access = await requireWorkflowDesigner(`/apps/workflow-workflow-workflow/update?ID=${params?.ID ?? ""}`);
  const result = params?.ID ? await getWorkflowTemplate(params.ID) : { ok: false as const, error: "Thiếu mã quy trình." };
  return <WorkflowAdminShell admin={access.admin} title={result.ok ? result.data.name : "Cài đặt quy trình"} quickCreateAction={false}>
    {result.ok ? <WorkflowTemplateEditor key={result.data.version} initial={result.data} /> : <WorkflowErrorPanel title="Không mở được quy trình" error={result.error} />}
  </WorkflowAdminShell>;
}
