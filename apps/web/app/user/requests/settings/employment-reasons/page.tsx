import {canManageAbsenceReasons} from "@/lib/absence-access";
import {redirect} from "next/navigation";
import {RequestReasonSettingsShell} from "@/components/user/request-reason-settings-shell";
import {EmploymentReasonsBoard} from "@/components/user/employment-reasons-board";
import {getEmploymentReasonCatalogAction} from "@/lib/employment-reason-actions";
export default async function EmploymentReasonsPage({searchParams}:{searchParams:Promise<{q?:string}>}){
 const result=await getEmploymentReasonCatalogAction();
 if(!result.ok&&(result.status===401||result.status===403))redirect("/user/requests");
 const search=(await searchParams).q?.slice(0,200)??"";
 return <RequestReasonSettingsShell search={search} tab="employment"><EmploymentReasonsBoard canManageAbsence={await canManageAbsenceReasons()} initial={result.ok?result.data:null} initialError={result.ok?"":result.error} search={search}/></RequestReasonSettingsShell>;
}
