import { WorkflowAdminShell } from "@/components/workflows/workflow-admin-shell";
import { requireWorkflowDesigner } from "@/components/workflows/workflow-pages";
import { WorkflowTemplateEditor } from "@/components/workflows/workflow-template-editor";

// WF-02: "Thêm mới quy trình".
export default async function WorkflowTemplateAddPage() {
  const access = await requireWorkflowDesigner("/apps/workflow-workflow-workflow/add");
  return <WorkflowAdminShell admin={access.admin} title="Thêm mới quy trình tự động" quickCreateAction={false}><WorkflowTemplateEditor /></WorkflowAdminShell>;
}
