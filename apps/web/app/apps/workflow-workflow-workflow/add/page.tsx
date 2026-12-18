import { WorkflowAdminShell } from "@/components/workflows/workflow-admin-shell";
import { requireWorkflowAdmin } from "@/components/workflows/workflow-pages";
import { WorkflowTemplateEditor } from "@/components/workflows/workflow-template-editor";

// WF-02: "Thêm mới quy trình".
export default async function WorkflowTemplateAddPage() {
  await requireWorkflowAdmin("/apps/workflow-workflow-workflow/add");
  return <WorkflowAdminShell title="Thêm mới quy trình tự động" quickCreateAction={false}><WorkflowTemplateEditor /></WorkflowAdminShell>;
}
