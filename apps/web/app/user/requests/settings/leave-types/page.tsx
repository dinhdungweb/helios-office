import {redirect} from "next/navigation";
import {LeaveReasonsBoard} from "@/components/user/leave-reasons-board";
import {RequestReasonSettingsShell} from "@/components/user/request-reason-settings-shell";
import {canManageAbsenceReasons} from "@/lib/absence-access";
import {getEmploymentReasonsAction} from "@/lib/employment-reason-actions";
import {getLeaveReasonCatalog,getRequestAccess} from "@/lib/request-api";

export default async function LeaveTypesSettingsPage({searchParams}:{searchParams:Promise<{q?:string}>}){
 if(!(await getRequestAccess()).canManageLeave)redirect("/user/requests");
 const [catalog,reasons,absence]=await Promise.all([getLeaveReasonCatalog(),getEmploymentReasonsAction(),canManageAbsenceReasons()]);
 const search=(await searchParams).q?.slice(0,200)??"";
 return <RequestReasonSettingsShell search={search} tab="leave"><LeaveReasonsBoard initial={catalog.ok?catalog.data:null} initialError={catalog.ok?"":catalog.error} search={search} canManageAbsence={absence} canManageEmployment={reasons.ok&&reasons.data.canManage}/></RequestReasonSettingsShell>;
}
