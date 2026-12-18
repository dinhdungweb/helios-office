import { WorkProcessFrame } from "@/components/workflows/workflow-pages";
import { WorkflowRunListBoard } from "@/components/workflows/workflow-run-list";
import { getWorkflowAccess, getWorkflowRuns } from "@/lib/workflow-actions";

// WF-05: "Danh sách quy trình".
export default async function WorkProcessListPage({ searchParams }: { searchParams?: Promise<{ view?: string; q?: string; page?: string }> }) {
  const params = searchParams ? await searchParams : undefined;
  const view = params?.view === "all" ? "all" : "group";
  const query = params?.q?.trim().slice(0, 100) ?? "";
  const page = Math.min(100000, Math.max(1, Number.parseInt(params?.page ?? "1", 10) || 1));
  const [result, access] = await Promise.all([getWorkflowRuns({ q: query, page }), getWorkflowAccess()]);
  const designer = access.ok && (access.data.admin || access.data.creator);
  return <WorkProcessFrame title="Danh sách quy trình" designer={designer}>
    <WorkflowRunListBoard data={result.ok ? result.data : undefined} error={result.ok ? undefined : result.error} view={view} query={query} admin={access.ok && access.data.admin} />
  </WorkProcessFrame>;
}
