import {redirect} from "next/navigation";
import {LeaveReasonsBoard} from "@/components/user/leave-reasons-board";
import {RequestReasonSettingsShell} from "@/components/user/request-reason-settings-shell";
import {canManageAbsenceReasons} from "@/lib/absence-access";
import {getEmploymentReasonsAction} from "@/lib/employment-reason-actions";
import {getLeaveTypes,getRequestAccess} from "@/lib/request-api";

export default async function LeaveTypesSettingsPage({searchParams}:{searchParams:Promise<{q?:string}>}){
 if(!(await getRequestAccess()).canManageLeave)redirect("/user/requests");
 const [types,reasons,absence]=await Promise.all([getLeaveTypes(true),getEmploymentReasonsAction(),canManageAbsenceReasons()]);
 const search=(await searchParams).q?.slice(0,200)??"";
 return <RequestReasonSettingsShell search={search} tab="leave"><LeaveReasonsBoard initial={types.ok?types.data:[]} initialError={types.ok?"":types.error} search={search} canManageAbsence={absence} canManageEmployment={reasons.ok&&reasons.data.canManage}/></RequestReasonSettingsShell>;
}
