import type { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { templateDepartmentPath, templateViewerDepartmentIds, type TemplateDepartment, type TemplateViewerRule } from "./attendance-template-columns";
import { membershipKeys, viewerMembershipSelect } from "./attendance-template-viewer-groups";

type Reader = Pick<PrismaService,"employee"|"department">;
import {suffixes} from "./attendance-template-viewer-labels";

// Additional principals are read-only on Công → Danh sách. Never include these
// in the management, import, shift assignment or payroll visibility predicate.
export async function sharedMembership(prisma:Reader,user:AuthenticatedUser) {
  const account=user.account;
  if(!account?.employeeId||account.accountStatus!=="active")return null;
  const person=await prisma.employee.findUnique({where:{id:account.employeeId},select:{
    ...viewerMembershipSelect,id:true,department:{select:{status:true,archivedAt:true,isManagementUnit:true}},
    position:{select:{status:true}},jobTitle:{select:{status:true}}
  }});
  const keys=membershipKeys(person,account.id);
  if(!person||!keys.length)return null;
  if(person.department?.status==="active"&&!person.department.archivedAt){
    for(const [kind,id,status] of [["position",person.positionId,person.position?.status],["jobTitle",person.jobTitleId,person.jobTitle?.status]] as const){
      if(!id||status!=="active")continue;
      if(kind==="position")keys.push("@departmentPosition:"+person.departmentId+":"+id);
      for(const scope of Object.keys(suffixes)){
        if(scope!=="management"||person.department.isManagementUnit)keys.push("@"+kind+"Relative:"+id+":"+scope);
      }
    }
  }
  if(person.id){
    const principals = [person.id, ...keys.filter(key => key.startsWith("@permission:"))];
    if (person.positionId && person.position?.status === "active") principals.push("@position:" + person.positionId);
    // A relative position authorizes supervision of matching units only.
    // Its boundary is independent of the board's later "Xem theo" restriction.
    const relative=keys.filter(key=>key.startsWith("@positionRelative:"));
    const supervised=await prisma.department.findMany({where:{
      status:"active",archivedAt:null,
      OR:[
        {supervisorsConfigured:false,headId:person.id},
        {supervisorsConfigured:true,supervisorIds:{hasSome:[...principals,...relative]}}
      ]
    },select:{id:true,supervisorsConfigured:true,supervisorIds:true}});
    const candidates=supervised.filter(row=>row.supervisorsConfigured);
    const needsTree=relative.some(key=>candidates.some(row=>row.supervisorIds.includes(key)));
    const matched=new Set<string>();
    if(needsTree){
      const active=await prisma.department.findMany({where:{status:"active",archivedAt:null},
        select:{id:true,parentId:true,permissionStructure:true,isManagementUnit:true}});
      const units=new Map(active.map(unit=>[unit.id,unit]));
      for(const row of candidates){
        for(const key of relative){
          if(!row.supervisorIds.includes(key))continue;
          const scope=key.split(":")[2];
          if(matchesSupervisorUnit(person.departmentId,row.id,scope,units)){
            matched.add(row.id);
            break;
          }
        }
      }
    }
    for(const row of supervised){
      if(!row.supervisorsConfigured || matched.has(row.id) || row.supervisorIds.some(id=>principals.includes(id)))
        keys.push("@supervisor:"+row.id);
    }
  }
  return {keys,departmentId:person.departmentId};
}

// Each relative selector limits its own grant, before the union of matching
// grants. A missing boundary must not fall back to the whole company.
export function sharedRuleUnits(own:string,rule:TemplateViewerRule,units:TemplateDepartment[]){
  const explicit=templateViewerDepartmentIds(own,rule.mode,units);
  if(!/^@(position|jobTitle)Relative:/.test(rule.employeeId))return explicit;
  const relative=rule.employeeId.split(":")[2];
  const allowed=explicit && new Set(explicit);
  const path=templateDepartmentPath(own,units);
  if(!path.length)return [];
  if(relative==="department")return !allowed||allowed.has(own)?[own]:[];
  if(relative==="management"){
    return units.filter(unit=>(!allowed||allowed.has(unit.id))&&
      templateDepartmentPath(unit.id,units).reverse().find(d=>d.isManagementUnit)?.id===own).map(unit=>unit.id);
  }
  if(relative!=="branch"&&relative!=="company")return [];
  const root=path.reverse().find(d=>d.permissionStructure===relative);
  if(!root)return [];
  return units.filter(unit=>(!allowed||allowed.has(unit.id))&&
    templateDepartmentPath(unit.id,units).reverse().find(d=>d.permissionStructure===relative)?.id===root.id).map(unit=>unit.id);
}

type SupervisorUnit = Pick<TemplateDepartment,"id"|"parentId"|"permissionStructure"|"isManagementUnit">;

function matchesSupervisorUnit(own:string,target:string,scope:string,units:ReadonlyMap<string,SupervisorUnit>){
  if(!units.has(own)||!units.has(target))return false;
  if(scope==="department")return own===target;
  if(!["management","branch","company"].includes(scope))return false;
  const boundary=(id:string)=>{
    const seen=new Set<string>();
    let unit=units.get(id);
    while(unit&&!seen.has(unit.id)){
      seen.add(unit.id);
      if(scope==="management"?unit.isManagementUnit:unit.permissionStructure===scope)return unit.id;
      // A branch or management boundary cannot be inherited across companies.
      if(unit.permissionStructure==="company"||!unit.parentId)break;
      unit=units.get(unit.parentId);
    }
    return null;
  };
  const root=scope==="management"?own:boundary(own);
  return Boolean(root&&root===boundary(target));
}
