import { MachineHistory } from "@/components/attendance/machine-tools";
import {AutomaticAttendanceSearch} from "@/components/attendance/automatic-attendance-search";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { AutomaticAttendanceBoard } from "@/components/attendance/automatic-attendance-board";
import styles from "@/components/attendance/attendance-subreport.module.css";
import { listAutomaticAttendance, automaticAttendanceOptions } from "@/lib/automatic-attendance-actions";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getOrgFilterOptions } from "@/lib/contract-form-options";
import type { TabFilterConfig } from "@/components/attendance/attendance-tab-form";

export default async function AutomaticAttendancePage({ searchParams }: { searchParams: Promise<{ history?: string; job?: string; ruleId?:string; q?: string; criteria?:string; from?: string; to?: string; page?: string; new?:string; departmentId?:string; jobTitleId?:string; match?:string;sort?:string;order?:string;hide?:string;ctab?:string;filter?:string }> }) {
  const params = await searchParams;
  const sort=["code","fullName","startDate","endDate","department","position","jobTitle"].includes(params.sort??"")?params.sort:undefined;
  const query = {ruleId:params.ruleId,criteria:params.criteria,sort,order:params.order==="desc"?"desc" as const:"asc" as const, initialCreate:params.new==="1", departmentId:params.departmentId, jobTitleId:params.jobTitleId, match:params.match==="or"?"or" as const:"and" as const, q: params.q, ctab: params.ctab||undefined, filter: params.ctab ? params.filter||undefined : undefined, from: params.from, to: params.to, page: Math.max(1, Math.floor(Number(params.page) || 1)) };
  const user = await getCurrentSessionUserOrSignOut();
  if (params.history === "1") {
    return <UserFrame activeModule="attendance" sidebarItem="timesheet" title={params.job ? "Danh sách file export (Chỉ giữ lại 1 tuần gần nhất)" : "Lịch sử export Tự động chấm công"}>
      <main className={styles.page}><MachineHistory key={params.job} progress exportType="automatic-attendance" job={params.job} /></main>
    </UserFrame>;
  }
  const canManage = user?.account?.adminRole === "system_admin" || Boolean(user?.account?.effectivePermissionKeys?.includes("permission.attendance-timesheets.manage"));
  const [data, options, org] = await Promise.all([listAutomaticAttendance(query), canManage ? automaticAttendanceOptions() : Promise.resolve(null), getOrgFilterOptions()]);
  // AT-57: Trial "Thêm mới tab Tự động chấm công" — default rows Bắt đầu (bằng) and Chức danh (chứa cụm từ).
  const filterConfig: TabFilterConfig = { defaults: ["startDate", "jobTitleName"], fields: [
    { field: "employeeIds", label: "Nhân sự", kind: "set", options: options?.ok ? options.data.map((p) => ({ id: p.id, name: `${p.code} · ${p.fullName}` })) : [] },
    { field: "startDate", label: "Bắt đầu", kind: "date" }, { field: "endDate", label: "Kết thúc", kind: "date" },
    { field: "code", label: "Mã NV", kind: "text" }, { field: "fullName", label: "Họ và tên", kind: "text" },
    { field: "departmentIds", label: "Phòng ban", kind: "set", options: org.departments, placeholder: "Chọn phòng ban" },
    { field: "positionIds", label: "Vị trí", kind: "set", options: org.positions },
    { field: "jobTitleName", label: "Chức danh", kind: "text" }
  ] };
  return <UserFrame activeModule="attendance" sidebarItem="timesheet" title="Danh sách nhân sự được tự động chấm công" search={<AutomaticAttendanceSearch key={JSON.stringify({query,hide:params.hide})} query={query} config={filterConfig} hide={params.hide}/> }>
    {data.ok && (!options || options.ok) ? <AutomaticAttendanceBoard key={JSON.stringify(query)} data={data.data} people={options?.ok ? options.data : []} canManage={canManage} query={query} filterConfig={filterConfig} /> :
      <main className={styles.page}><StateBlock tone="error" title={!data.ok ? data.error : options && !options.ok ? options.error : "Không tải được dữ liệu"} /></main>}
  </UserFrame>;
}
