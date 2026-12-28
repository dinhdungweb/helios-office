import { assignmentOptionsAction, assignmentFindAction } from "@/lib/assignment-plan-actions";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { ShiftAssignmentForm } from "@/components/hcns/shift-assignment-form";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getScheduleData } from "@/lib/shift-api";
import { monthRange } from "@/lib/shift-format";
import { SHIFT_PLANS_PATH, isRejectedShiftPlan, type PlanApproval } from "@/lib/shift-planning";
import Link from "next/link";

export default async function NewShiftAssignmentPage({ searchParams }: { searchParams: Promise<{ id?: string; copy?: string }> }) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const range = monthRange(today);
  const [user, data] = await Promise.all([getCurrentSessionUserOrSignOut(), getScheduleData(range.from, range.to)]);
  const allowed = user?.account?.adminRole === "system_admin" || Boolean(user?.account?.effectivePermissionKeys?.includes("permission.attendance-timesheets.manage"));
  const { id, copy } = await searchParams;
  const source = id || copy;
  const details = allowed ? await Promise.all([assignmentOptionsAction(), source ? assignmentFindAction(source) : Promise.resolve(undefined)]).then(([options, initial]) => ({ options, initial, error: "" })).catch((e: unknown) => ({ options: null, initial: undefined, error: e instanceof Error ? e.message : "Không tải được cấu hình phân ca." })) : null;
  const initial = details?.initial && copy && !id ? { ...details.initial, id: "", title: `Bản sao ${details.initial.title}`.slice(0, 180), files: [] } : details?.initial;
  const saved = id ? details?.initial as (NonNullable<typeof initial> & { approvalRequest: PlanApproval | null }) | undefined : undefined;
  const locked = saved?.active ? "Phiếu đã duyệt không sửa được" : saved && isRejectedShiftPlan(saved) ? "Phiếu không duyệt không sửa được" : null;
  return <UserFrame activeModule="attendance" sidebarItem="schedule" title={id ? "Cập nhật phân ca" : "Tạo mới phân ca"} moduleQuickCreateKeys={allowed ? ["attendance-shift-assignment"] : []}>
    {!allowed ? <StateBlock tone="error" title="Bạn không có quyền phân ca" /> : data.source !== "api" ? <StateBlock tone="error" title="Chưa tải được dữ liệu phân ca">{data.error}</StateBlock> : locked ? <StateBlock title={locked}>Hoàn duyệt phiếu trước khi sửa. <Link href={`${SHIFT_PLANS_PATH}/${id}`}>Mở phiếu</Link></StateBlock>
      : details?.options ? <ShiftAssignmentForm grid={data.grid} today={today} options={details.options} initial={initial} /> : <StateBlock tone="error" title="Chưa tải được cấu hình phân ca">{details?.error}</StateBlock>}
  </UserFrame>;
}
