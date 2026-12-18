import { WorkProcessFrame, WorkflowErrorPanel } from "@/components/workflows/workflow-pages";
import { WorkflowRunDetailBoard } from "@/components/workflows/workflow-run-detail";
import { getWorkflowRun } from "@/lib/workflow-actions";

// WF-06: a running process.
export default async function WorkProcessViewPage({ searchParams }: { searchParams?: Promise<{ ID?: string }> }) {
  const params = searchParams ? await searchParams : undefined;
  const result = params?.ID ? await getWorkflowRun(params.ID) : { ok: false as const, error: "Thiếu mã quy trình." };
  return <WorkProcessFrame title={result.ok ? result.data.title : "Quy trình"}>
    {result.ok ? <WorkflowRunDetailBoard key={result.data.id} run={result.data} /> : <WorkflowErrorPanel title="Không mở được quy trình" error={result.error} />}
  </WorkProcessFrame>;
}
