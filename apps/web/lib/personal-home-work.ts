import type { RequestListItem } from "./request-format";
import type { WorkflowRunSummary } from "./workflows";

export type HomeWorkItem = {
  id: string;
  /** Value of the panel filter: a request type, or "workflow". */
  type: string;
  typeLabel: string;
  title: string;
  /** The other person involved, when it is not the viewer. */
  person?: string;
  date: string;
  status: string;
  href: string;
};

export const WORKFLOW_TYPE = "workflow";

export function requestWork(rows: RequestListItem[], viewerId: string | null | undefined, statusLabel: (row: RequestListItem) => string, href: (id: string) => string): HomeWorkItem[] {
  return rows.map((row) => ({
    id: row.id, type: row.type, typeLabel: row.typeLabel, title: row.title,
    person: row.requester.id === viewerId ? undefined : row.requester.fullName,
    date: row.submittedAt ?? row.createdAt, status: statusLabel(row), href: href(row.id)
  }));
}

/** Running processes: the ones waiting for the viewer, and the others the viewer started, manages or follows. */
export function splitWorkflowWork(runs: WorkflowRunSummary[], viewerId: string | null | undefined, statusLabel: string) {
  const assigned: HomeWorkItem[] = [];
  const followed: HomeWorkItem[] = [];
  for (const run of runs) {
    if (run.status !== "running") continue;
    (viewerId && run.assigneeIds.includes(viewerId) ? assigned : followed).push({
      id: run.id, type: WORKFLOW_TYPE, typeLabel: run.template.name, title: run.title, date: run.createdAt,
      status: statusLabel, href: `/apps/work-process-process/view?ID=${encodeURIComponent(run.id)}`
    });
  }
  return { assigned, followed };
}

export function newestFirst(items: HomeWorkItem[]) {
  return [...items].sort((left, right) => right.date.localeCompare(left.date));
}

export function workFilters(items: HomeWorkItem[]) {
  const types = new Map(items.map((item) => [item.type, item.type === WORKFLOW_TYPE ? "Quy trình" : item.typeLabel]));
  return [{ label: "Tất cả", value: "" }, ...[...types].map(([value, label]) => ({ label, value }))];
}
