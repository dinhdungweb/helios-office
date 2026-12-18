import { WorkflowErrorPanel, WorkProcessFrame, requireWorkflowAdmin } from "@/components/workflows/workflow-pages";
import { WorkflowSettingsForm } from "@/components/workflows/workflow-settings-form";
import { getWorkflowSettings } from "@/lib/workflow-actions";

// WF-13: "Cài đặt quy trình" (Trial: Công việc › Cài đặt đối tượng › Quy trình).
export default async function WorkflowSettingsPage() {
  await requireWorkflowAdmin("/settings/work-task-settings-process_settings");
  const result = await getWorkflowSettings();
  return <WorkProcessFrame title="Công việc" create={false} designer>
    {result.ok ? <WorkflowSettingsForm settings={result.data} /> : <WorkflowErrorPanel title="Không mở được cài đặt quy trình" error={result.error} />}
  </WorkProcessFrame>;
}
