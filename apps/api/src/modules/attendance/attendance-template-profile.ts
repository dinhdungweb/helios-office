import type {Prisma} from "@prisma/client";
import {monthReferences} from "./attendance-template-finance";
import type {compileTemplateFormulas, TemplateValues} from "./attendance-template-formulas";
import {templateHrFilterValues} from "./attendance-template-hr-filters";

export const profileLabels = {
  JOB_OUT_REASON:"Lý do nghỉ việc", GENDER:"Giới tính", EMAIL:"Email", BIRTHDAY:"Ngày sinh",
  MOBILE:"Số điện thoại", NATIONALITY:"Quốc tịch", COEFFICIENT:"Hệ số tay nghề", COST_CENTER:"Mã đồng bộ"
};

// A pre-existing local column takes precedence over a newly introduced keyword.
export function profileReferences(rows:ReturnType<typeof compileTemplateFormulas>) {
  const local = new Set(rows.filter(row=>row.scope==="MONTH").map(row=>row.key));
  return new Set([...monthReferences(rows)].filter(key=>Object.hasOwn(profileLabels,key)&&!local.has(key)));
}

export function profileValues(keys:ReadonlySet<string>, data:unknown, reason?:string):TemplateValues {
  const {values,labels}=templateHrFilterValues(data);
  const first=(value:string|string[]|null|undefined)=>Array.isArray(value)?value[0]??"":value??"";
  const coefficient=Number(values.hrSkillCoefficient);
  const fields:TemplateValues={
    GENDER:labels.hrGender?.[first(values.hrGender)]??"Khác",
    EMAIL:first(values.hrEmail), MOBILE:first(values.hrPhone), BIRTHDAY:first(values.hrBirthDate),
    NATIONALITY:first(values.hrNationality), COST_CENTER:first(values.hrSyncCode),
    JOB_OUT_REASON:reason&&!reason.startsWith("pii:")?reason:"",
    COEFFICIENT:Number.isFinite(coefficient)?coefficient:0
  };
  return Object.fromEntries(Object.entries(fields).filter(([key])=>keys.has(key)));
}

type Db=Pick<Prisma.TransactionClient,"employee"|"employeeTermination">;
export async function loadProfileInputs(db:Db,ids:string[],keys:ReadonlySet<string>,from:string,to:string) {
  const map=new Map<string,TemplateValues>();
  if(!ids.length||!keys.size)return map;
  const [employees,exits]=await Promise.all([
    [...keys].some(key=>key!=="JOB_OUT_REASON")?db.employee.findMany({
      where:{id:{in:ids}},select:{id:true,profileData:true}
    }):[],
    keys.has("JOB_OUT_REASON")?db.employeeTermination.findMany({
      where:{employeeId:{in:ids},cancelledAt:null,completedAt:{not:null},lastWorkingDate:{gte:new Date(from),lte:new Date(to)}},
      select:{employeeId:true,reason:true},orderBy:[{lastWorkingDate:"asc"},{id:"asc"}]
    }):[]
  ]);
  const byId=new Map(employees.map(row=>[row.id,row.profileData]));
  const reasons=new Map(exits.map(row=>[row.employeeId,row.reason]));
  for(const id of [...ids].sort())map.set(id,profileValues(keys,byId.get(id),reasons.get(id)));
  return map;
}
