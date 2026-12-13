import {getCurrentSessionUserOrSignOut} from "./auth-user";
export async function canManageAbsenceReasons(){
 const account=(await getCurrentSessionUserOrSignOut())?.account;
 return account?.adminRole==="system_admin"||!!account?.effectivePermissionKeys.includes("permission.attendance-timesheets.manage");
}
