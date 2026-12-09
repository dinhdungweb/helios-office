import Link from "next/link";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import styles from "@/components/attendance/attendance-subreport.module.css";
import { resolveAttendanceMonth } from "@/lib/attendance-api";
import { getScheduleData } from "@/lib/shift-api";
import { monthRange } from "@/lib/shift-format";
import { automaticScheduleRows } from "@/lib/attendance-subreports";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";

export default async function AutomaticAttendancePage({ searchParams }: { searchParams: Promise<{ month?: string; q?: string }> }) {
  const params = await searchParams;
  const month = resolveAttendanceMonth(params.month);
  const range = monthRange(`${month}-01`);
  const [data, user] = await Promise.all([getScheduleData(range.from, range.to), getCurrentSessionUserOrSignOut()]);
  const canManage = user?.account?.adminRole === "system_admin" || user?.account?.effectivePermissionKeys?.includes("permission.attendance-timesheets.manage");
  const query = params.q?.trim().toLocaleLowerCase("vi") ?? "";
  const rows = data.source === "api" ? automaticScheduleRows(data.grid).filter(({ employee, plan }) => !query || [employee.fullName, employee.code, plan.title].some(v => v.toLocaleLowerCase("vi").includes(query))) : [];
  return <UserFrame activeModule="attendance" sidebarItem="timesheet" title="Tự động chấm công">
    <main className={styles.page}>
      <form className={styles.toolbar}><label>Tháng<input name="month" type="month" defaultValue={month} required /></label><label>Tìm kiếm<input name="q" defaultValue={params.q ?? ""} placeholder="Nhân sự, mã, kế hoạch" /></label><button className="secondary-button">Tìm</button>
        {canManage && <Link className="primary-button" href="/user/attendance/shift-schedule/new">Tạo phân ca</Link>}
      </form>
      <p className={styles.notice}>Các ngày đã được phân ca với tùy chọn Tự động chấm công. Engine chỉ cấp công sau khi ca kết thúc; không tạo log máy chấm công giả. Để cấu hình, chọn phân ca lưu động và bật tự động chấm công.</p>
      {data.source !== "api" ? <StateBlock tone="error" title={data.error} /> : rows.length === 0 ? <StateBlock tone="empty" title="Chưa có lịch tự động chấm công trong tháng" /> :
        <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Ngày</th><th>Mã NV</th><th>Nhân sự</th><th>Phòng ban</th><th>Ca</th><th>Kế hoạch</th></tr></thead><tbody>{rows.map(({ employee, day, plan, shifts }) => <tr key={`${employee.id}:${day.date}`}><td>{day.date}</td><td>{employee.code}</td><td>{employee.fullName}</td><td>{plan.departmentName ?? employee.department.name}</td><td>{shifts.map(s => s.code).join(", ")}</td><td>{canManage && plan.canEdit ? <Link href={`/user/attendance/shift-schedule/new?id=${encodeURIComponent(plan.planId)}`}>{plan.title}</Link> : plan.title}</td></tr>)}</tbody></table></div>}
    </main>
  </UserFrame>;
}
