import { WorkProcessFrame } from "@/components/workflows/workflow-pages";
import { WorkflowRunCreateBoard } from "@/components/workflows/workflow-run-create";
import { getCurrentSessionUser } from "@/lib/auth-user";
import { searchWorkflowOptions } from "@/lib/workflow-actions";

// WF-05: "Tạo mới quy trình".
export default async function WorkProcessAddPage({ searchParams }: { searchParams?: Promise<{ templateId?: string }> }) {
  const params = searchParams ? await searchParams : undefined;
  const [user, templates] = await Promise.all([getCurrentSessionUser(), searchWorkflowOptions("template", "")]);
  const account = user?.account;
  const me = account?.employeeId ? { id: account.employeeId, name: account.displayName } : null;
  const options = templates.ok ? templates.data.map((item) => ({ id: item.id, name: item.name, code: item.code ?? null, groupName: (item as { groupName?: string }).groupName ?? "" })) : [];
  return <WorkProcessFrame title="Tạo mới quy trình" create={false}>
    {!templates.ok && <p className="account-dialog-error" role="alert" style={{ margin: 16 }}>{templates.error}</p>}
    <WorkflowRunCreateBoard templates={options} initialTemplateId={params?.templateId} me={me} />
  </WorkProcessFrame>;
}
