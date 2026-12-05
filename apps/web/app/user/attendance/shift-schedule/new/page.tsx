import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { ShiftAssignmentForm } from "@/components/hcns/shift-assignment-form";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getScheduleData } from "@/lib/shift-api";
import { monthRange } from "@/lib/shift-format";

export default async function NewShiftAssignmentPage() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const range = monthRange(today);
  const [user, data] = await Promise.all([getCurrentSessionUserOrSignOut(), getScheduleData(range.from, range.to)]);
  const allowed = user?.account?.adminRole === "system_admin" || Boolean(user?.account?.effectivePermissionKeys?.includes("permission.attendance-timesheets.manage"));
  return <UserFrame activeModule="attendance" sidebarItem="schedule" title="Tạo mới phân ca" moduleQuickCreateKeys={allowed ? ["attendance-shift-assignment"] : []}>
    {!allowed ? <StateBlock tone="error" title="Bạn không có quyền phân ca" /> : data.source !== "api" ? <StateBlock tone="error" title="Chưa tải được dữ liệu phân ca">{data.error}</StateBlock> : <ShiftAssignmentForm grid={data.grid} today={today} />}
  </UserFrame>;
}
