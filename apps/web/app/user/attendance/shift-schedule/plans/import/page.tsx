import { ShiftPlanImportForm } from "@/components/hcns/shift-plan-import-form";
import styles from "@/components/hcns/shift-planning.module.css";
import { StateBlock } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { assignmentOptionsAction } from "@/lib/assignment-plan-actions";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getShiftSettingsData } from "@/lib/shift-api";
import { planningMonth, SHIFT_SETUP_PERMISSION } from "@/lib/shift-planning";

export default async function ShiftPlanImportPage({ searchParams }: { searchParams: Promise<{ kind?: string; month?: string }> }) {
  const [params, user] = await Promise.all([searchParams, getCurrentSessionUserOrSignOut()]);
  const kind = params.kind === "mobile" ? "mobile" : "individual";
  const allowed = user?.account?.adminRole === "system_admin" || user?.account?.effectivePermissionKeys?.includes(SHIFT_SETUP_PERMISSION);
  const [options, catalogue] = allowed
    ? await Promise.all([assignmentOptionsAction().catch(() => null), getShiftSettingsData()]) : [null, null];
  return <UserFrame activeModule="attendance" sidebarItem="schedule" title="Nhập phân ca">
    <main className={styles.workspace}>
      {options && catalogue?.source === "api"
        ? <ShiftPlanImportForm key={kind} kind={kind} month={planningMonth(params.month)} options={options} shifts={catalogue.shifts.filter((shift) => shift.status === "active").map(({ id, code, name, startMinute, endMinute }) => ({ id, code, name, startMinute, endMinute }))} />
        : <div className={styles.page}><StateBlock tone="error" title="Chưa mở được chức năng nhập phiếu">{allowed ? "Chưa tải được các ca hoặc danh sách nhân sự." : "Bạn không có quyền phân ca."}</StateBlock></div>}
    </main>
  </UserFrame>;
}
