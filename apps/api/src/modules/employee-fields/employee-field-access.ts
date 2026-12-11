import type {DataScopeService} from "../../common/data-scope/data-scope.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import {SENSITIVE_VIEW_PERMISSIONS} from "../employee-records/employee-records.service";
import {EMPLOYEE_DIRECTORY_KEYS} from "../employees/employee-permissions";

// Definitions can contain defaults and arbitrary HR data. Dynamic company-wide
// membership must have BOTH actual company-wide grants, including after revocation.
export async function canReadEmployeeCustomFields(scopes:DataScopeService,user:AuthenticatedUser){
 if(user.account?.adminRole==="system_admin")return true;
 if(!user.account?.id)return false;
 const [directory,sensitive]=await Promise.all([scopes.grantsFor(user.account.id,EMPLOYEE_DIRECTORY_KEYS),scopes.grantsFor(user.account.id,SENSITIVE_VIEW_PERMISSIONS)]);
 return directory.some(grant=>grant.scope==="company")&&sensitive.some(grant=>grant.scope==="company");
}
