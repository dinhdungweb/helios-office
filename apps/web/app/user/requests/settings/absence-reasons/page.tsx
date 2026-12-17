import {redirect} from "next/navigation";
import {RequestReasonSettingsShell} from "@/components/user/request-reason-settings-shell";
import {EmploymentReasonsBoard} from "@/components/user/employment-reasons-board";
import {getAbsenceCatalogAction} from "@/lib/request-actions";
import {canManageAbsenceReasons} from "@/lib/absence-access";

export default async function AbsenceReasonsPage({searchParams}:{searchParams:Promise<{q?:string}>}){
 if(!await canManageAbsenceReasons())redirect("/user/requests");
 const result=await getAbsenceCatalogAction(),search=(await searchParams).q?.slice(0,200)??"";
 return <RequestReasonSettingsShell search={search} tab="absence"><EmploymentReasonsBoard absence initial={result.ok?result.data:null} initialError={result.ok?"":result.error} search={search}/></RequestReasonSettingsShell>;
}
