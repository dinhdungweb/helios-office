import Link from "next/link";
import { ShiftPlanDetail, loadShiftPlan } from "@/components/hcns/shift-plan-detail";
import styles from "@/components/hcns/shift-planning.module.css";
import { StateBlock } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { SHIFT_PLANS_PATH, SHIFT_SETUP_PERMISSION } from "@/lib/shift-planning";

export default async function ShiftPlanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, getCurrentSessionUserOrSignOut()]);
  const allowed = user?.account?.adminRole === "system_admin" || user?.account?.effectivePermissionKeys?.includes(SHIFT_SETUP_PERMISSION);
  const result = allowed ? await loadShiftPlan(id) : { ok: false as const, error: "Bạn không có quyền quản lý phân ca." };

  if (!result.ok) return <UserFrame activeModule="attendance" sidebarItem="schedule" title="Chi tiết phiếu phân ca">
    <main className={styles.page}><StateBlock tone="error" title="Chưa mở được phiếu phân ca">{result.error}</StateBlock><Link href={SHIFT_PLANS_PATH}>Về danh sách phiếu phân ca</Link></main>
  </UserFrame>;

  return <UserFrame activeModule="attendance" sidebarItem="schedule" title={result.plan.title} moduleQuickCreateKeys={["attendance-shift-assignment"]}>
    <main aria-label="Chi tiết phiếu phân ca"><ShiftPlanDetail result={result} user={user} /></main>
  </UserFrame>;
}
