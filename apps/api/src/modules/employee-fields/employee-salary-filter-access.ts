import type {DataScopeService} from "../../common/data-scope/data-scope.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import {SALARY_VIEW_PERMISSIONS} from "../salary-profiles/salary-profiles.service";
import {customConditionRef} from "./employee-field-filters";

export const salaryBuiltinFilter=(ref:string)=>ref==="builtin:salaryEffectiveDate"||ref==="builtin:positionSalary";
export function usesSalaryFieldFilters(groups:unknown):boolean{
 return Array.isArray(groups)&&groups.some(group=>Array.isArray(group?.conditions)&&group.conditions.some((condition:{field:string;operator:string;ids:string[]})=>salaryBuiltinFilter(customConditionRef(condition)??"")));
}
export async function canReadSalaryFieldFilters(scopes:DataScopeService,user:AuthenticatedUser){
 if(user.account?.adminRole==="system_admin")return true;
 if(!user.account?.id)return false;
 return (await scopes.grantsFor(user.account.id,SALARY_VIEW_PERMISSIONS)).some(grant=>grant.scope==="company");
}
