import {redirect} from "next/navigation";
import {OvertimeReasonsBoard} from "@/components/user/overtime-reasons-board";
import {RequestReasonSettingsShell} from "@/components/user/request-reason-settings-shell";
import {canManageAbsenceReasons} from "@/lib/absence-access";
import {getOvertimeReasonCatalogAction} from "@/lib/request-actions";

export default async function OvertimeReasonsPage({searchParams}:{searchParams:Promise<{q?:string}>}){
 if(!await canManageAbsenceReasons())redirect("/user/requests");
 const result=await getOvertimeReasonCatalogAction(),search=(await searchParams).q?.slice(0,200)??"";
 return <RequestReasonSettingsShell search={search} tab="overtime"><OvertimeReasonsBoard initial={result.ok?result.data:null} initialError={result.ok?"":result.error} search={search}/></RequestReasonSettingsShell>;
}
