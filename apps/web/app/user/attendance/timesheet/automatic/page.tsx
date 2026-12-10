import {AutomaticAttendanceSearch} from "@/components/attendance/automatic-attendance-search";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { AutomaticAttendanceBoard } from "@/components/attendance/automatic-attendance-board";
import styles from "@/components/attendance/attendance-subreport.module.css";
import { listAutomaticAttendance, automaticAttendanceOptions } from "@/lib/automatic-attendance-actions";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";

export default async function AutomaticAttendancePage({ searchParams }: { searchParams: Promise<{ q?: string; from?: string; to?: string; page?: string; new?:string; departmentId?:string; jobTitleId?:string; match?:string;sort?:string;order?:string;hide?:string }> }) {
  const params = await searchParams;
  const sort=["code","fullName","startDate","endDate","department","position","jobTitle"].includes(params.sort??"")?params.sort:undefined;
  const query = {sort,order:params.order==="desc"?"desc" as const:"asc" as const, initialCreate:params.new==="1", departmentId:params.departmentId, jobTitleId:params.jobTitleId, match:params.match==="or"?"or" as const:"and" as const, q: params.q, from: params.from, to: params.to, page: Math.max(1, Math.floor(Number(params.page) || 1)) };
  const user = await getCurrentSessionUserOrSignOut();
  const canManage = user?.account?.adminRole === "system_admin" || Boolean(user?.account?.effectivePermissionKeys?.includes("permission.attendance-timesheets.manage"));
  const [data, options] = await Promise.all([listAutomaticAttendance(query), canManage ? automaticAttendanceOptions() : Promise.resolve(null)]);
  return <UserFrame activeModule="attendance" sidebarItem="timesheet" title="Danh sách nhân sự được tự động chấm công" search={<AutomaticAttendanceSearch key={JSON.stringify({query,hide:params.hide})} query={query} people={options?.ok?options.data:[]} canManage={canManage} hide={params.hide}/> }>
    {data.ok && (!options || options.ok) ? <AutomaticAttendanceBoard key={JSON.stringify(query)} data={data.data} people={options?.ok ? options.data : []} canManage={canManage} query={query} /> :
      <main className={styles.page}><StateBlock tone="error" title={!data.ok ? data.error : options && !options.ok ? options.error : "Không tải được dữ liệu"} /></main>}
  </UserFrame>;
}
