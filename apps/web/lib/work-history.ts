// HR-18 (Phase 4 task 7): work history entries as GET /employees/:id/work-history returns them.
export type Ref = { id: string; name: string } | null;

export type WorkHistoryEntry = {
  id: string;
  kind: "hire" | "transfer" | "promotion" | "title_change" | "manager_change" | "salary_change" | "contract" | "decision" | "termination" | "manual";
  effectiveDate: string;
  title: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  sourceType: "profile" | "contract" | "appendix" | "decision" | "salary_profile" | "manual";
  sourceId: string | null;
  note: string | null;
  createdAt: string;
};

export type WorkHistory = { permissions: { canAdd: boolean }; entries: WorkHistoryEntry[] };

// Badge shown next to an entry, like 1Office's "Đang làm việc / Nghỉ việc / Tiếp nhận".
export const WORK_HISTORY_KIND_LABEL: Record<WorkHistoryEntry["kind"], string> = {
  hire: "Tiếp nhận",
  transfer: "Điều chuyển",
  promotion: "Thăng chức",
  title_change: "Đổi chức danh",
  manager_change: "Đổi quản lý",
  salary_change: "Lương",
  contract: "Hợp đồng",
  decision: "Quyết định",
  termination: "Nghỉ việc",
  manual: "Cập nhật thủ công"
};

// Link to the record behind an entry (contract, decision), if there is a page for it.
export function workHistorySourceHref(entry: WorkHistoryEntry) {
  if (!entry.sourceId) return null;
  if (entry.sourceType === "contract") return `/apps/personnel-contract-contract/view?ID=${entry.sourceId}`;
  if (entry.sourceType === "decision") return `/apps/personnel-decision/view?ID=${entry.sourceId}`;
  return null;
}
