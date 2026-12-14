export const ATTENDANCE_TEMPLATE_COLUMNS = [
  {key:"department",label:"Phòng ban"},{key:"departmentDetail",label:"Phòng ban chi tiết"},{key:"departmentParent",label:"Phòng ban cha"},{key:"departmentFull",label:"Phòng ban đầy đủ"},
  {key:"company",label:"Công ty"},{key:"branch",label:"Chi nhánh"},{key:"jobTitle",label:"Chức vụ"},{key:"position",label:"Vị trí"},{key:"workplace",label:"Nơi làm việc"},{key:"dates",label:"Ngày chấm công"},
  {key:"lateDays",label:"Đi muộn"},{key:"earlyDays",label:"Về sớm"},{key:"missingDays",label:"Quên chốt"},
  {key:"absentDays",label:"Nghỉ không lý do"},{key:"daysOff",label:"Nghỉ"},{key:"compensatoryUnits",label:"Nghỉ bù"},{key:"workUnits",label:"Công ca"},{key:"annualLeaveUnits",label:"Nghỉ phép"},
  {key:"overtimeHours",label:"Làm thêm (giờ)"},{key:"overtimeUnits",label:"Tăng ca (công)"},{key:"mealUnits",label:"Công ăn"},{key:"totalUnits",label:"Công tổng"},
  {key:"standardUnits",label:"Công chuẩn"},{key:"actualUnits",label:"Công thực tế"},{key:"workedHours",label:"Giờ thực tế"},{key:"scheduledShiftCount",label:"Phân ca (số ca)"}
] as const;
export const DEFAULT_ATTENDANCE_TEMPLATE_COLUMNS = ["department","position","dates","totalUnits"];
export type TemplateViewerRule={employeeId:string;mode:"all"|"company"|"branch"|"department"|""};
export function parseTemplateViewerRules(value:unknown):TemplateViewerRule[]{
  return Array.isArray(value)?value.filter((x):x is TemplateViewerRule=>Boolean(x&&typeof x==="object"&&typeof x.employeeId==="string"&&(["all","company","branch","department"].includes(x.mode)||(x.mode===""&&/^@supervisor:[^:]+$/.test(x.employeeId))))):[];
}
export type TemplateDepartment={id:string;name:string;parentId:string|null;permissionStructure:string;isManagementUnit?:boolean};
export function templateDepartmentPath(id:string,departments:TemplateDepartment[]){
  const map=new Map(departments.map(d=>[d.id,d])),path:TemplateDepartment[]=[],seen=new Set<string>();
  let current=map.get(id);
  while(current&&!seen.has(current.id)){seen.add(current.id);path.unshift(current);current=current.parentId?map.get(current.parentId):undefined;}
  return path;
}
export function templateViewerDepartmentIds(own:string,mode:TemplateViewerRule["mode"],departments:TemplateDepartment[]){
  // Trial 562 lists a scope-less supervisor share but exposes no rows.
  if(mode==="")return [];
  if(mode==="all")return null;
  if(mode==="department")return [own];
  // A subsidiary can sit below a branch. Never cross its company boundary,
  // even if the ancestor also matches the viewer’s scope.
  const path=templateDepartmentPath(own,departments);
  const boundary=[...path].reverse().find(d=>mode==="company"?d.permissionStructure==="company":["company","branch"].includes(d.permissionStructure));
  const root=boundary?.id??path[0]?.id??own;
  const byId=new Map(departments.map(unit=>[unit.id,unit]));
  return departments.filter(unit=>{
    const seen=new Set<string>();
    let current:TemplateDepartment|undefined=unit;
    while(current&&!seen.has(current.id)){
      if(current.id===root)return true;
      if(current.permissionStructure==="company"||!current.parentId)return false;
      seen.add(current.id);
      current=byId.get(current.parentId);
    }
    return false;
  }).map(d=>d.id);
}
