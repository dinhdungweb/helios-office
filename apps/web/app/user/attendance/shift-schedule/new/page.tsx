import { assignmentOptionsAction, assignmentFindAction } from "@/lib/assignment-plan-actions";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { ShiftAssignmentForm } from "@/components/hcns/shift-assignment-form";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getScheduleData } from "@/lib/shift-api";
import { monthRange } from "@/lib/shift-format";

export default async function NewShiftAssignmentPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const range = monthRange(today);
  const [user, data] = await Promise.all([getCurrentSessionUserOrSignOut(), getScheduleData(range.from, range.to)]);
  const allowed = user?.account?.adminRole === "system_admin" || Boolean(user?.account?.effectivePermissionKeys?.includes("permission.attendance-timesheets.manage"));
  const { id } = await searchParams;
  const details = allowed ? await Promise.all([assignmentOptionsAction(), id ? assignmentFindAction(id) : Promise.resolve(undefined)]).then(([options, initial]) => ({ options, initial, error: "" })).catch((e: unknown) => ({ options: null, initial: undefined, error: e instanceof Error ? e.message : "Không tải được cấu hình phân ca." })) : null;
  return <UserFrame activeModule="attendance" sidebarItem="schedule" title={id ? "Cập nhật phân ca" : "Tạo mới phân ca"} moduleQuickCreateKeys={allowed ? ["attendance-shift-assignment"] : []}>
    {!allowed ? <StateBlock tone="error" title="Bạn không có quyền phân ca" /> : data.source !== "api" ? <StateBlock tone="error" title="Chưa tải được dữ liệu phân ca">{data.error}</StateBlock> : details?.options ? <ShiftAssignmentForm grid={data.grid} today={today} options={details.options} initial={details.initial} /> : <StateBlock tone="error" title="Chưa tải được cấu hình phân ca">{details?.error}</StateBlock>}
  </UserFrame>;
}
