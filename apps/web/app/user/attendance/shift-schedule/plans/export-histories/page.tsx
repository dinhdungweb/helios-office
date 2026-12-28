import { MachineHistory } from "@/components/attendance/machine-tools";
import { StateBlock } from "@/components/ui/primitives";
import { ContractHistorySearch } from "@/components/user/contract-history-search";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getShiftPlanExportHistory } from "@/lib/import-export-actions";
import { SHIFT_PLAN_EXPORTS_PATH, SHIFT_SETUP_PERMISSION } from "@/lib/shift-planning";

// AT-58: Export → "Lịch sử export Phân ca làm việc".
export default async function ShiftPlanExportHistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, user] = await Promise.all([searchParams, getCurrentSessionUserOrSignOut()]);
  const allowed = user?.account?.adminRole === "system_admin" || user?.account?.effectivePermissionKeys?.includes(SHIFT_SETUP_PERMISSION);
  const filters = new URLSearchParams();
  for (const key of ["s", "author", "date_from", "date_to"]) {
    const value = params[key];
    if (typeof value === "string" && value) filters.set(key, value);
  }
  const status = params["status[]"];
  if (status) filters.set("status", [status].flat().join(","));
  const query = filters.toString();
  const history = allowed ? await getShiftPlanExportHistory(1) : null;
  // People limited to part of the company only see their own exports.
  const authors = history?.ok && history.data.authors.length
    ? history.data.authors.map(({ id, name }) => ({ value: id, label: name }))
    : [{ value: user?.account?.id ?? "", label: user?.account?.displayName ?? "" }];
  return <UserFrame activeModule="attendance" sidebarItem="schedule" title="Lịch sử export Phân ca làm việc" moduleQuickCreateKeys={allowed ? ["attendance-shift-assignment"] : []}
    search={allowed ? <ContractHistorySearch key={query} query={query} authors={authors} path={SHIFT_PLAN_EXPORTS_PATH} /> : undefined}>
    {allowed ? <MachineHistory key={query} exportType="shift-plans" historyQuery={query} />
      : <StateBlock tone="error" title="Chưa mở được Lịch sử export">Bạn không có quyền quản lý phân ca.</StateBlock>}
  </UserFrame>;
}
