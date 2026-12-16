import { redirect } from "next/navigation";
import { AttendanceSettingsShell } from "@/components/attendance/attendance-settings-shell";
import { ShiftImport } from "@/components/admin/shift-import";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getShiftBatches } from "@/lib/shift-api";

export default async function ShiftImportPage({searchParams}:{searchParams:Promise<{history?:string;job?:string}>}) {
  const user=await getCurrentSessionUserOrSignOut();
  if(user?.account?.adminRole!=="system_admin" && !user?.account?.effectivePermissionKeys?.includes("permission.attendance-timesheets.manage")) redirect("/user/attendance");
  const {history,job}=await searchParams;
  const data=await getShiftBatches(job).catch(()=>null);
  return <AttendanceSettingsShell activeItem="shifts">
    {data?<ShiftImport {...data} history={history==="1"} job={job}/>:<p role="alert">Không tải được thông tin import ca làm việc.</p>}
  </AttendanceSettingsShell>;
}
