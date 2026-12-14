import {attendanceBank,attendanceBankById} from "../employee-fields/attendance-banks";
import {advanceInputs,monthInputLabels,monthInputReader} from "./attendance-template-month-inputs";
import type {PiiCipherService} from "../../common/pii/pii-cipher.service";
import type {Prisma} from "@prisma/client";
import {monthReferences} from "./attendance-template-finance";
import type {compileTemplateFormulas, TemplateValues} from "./attendance-template-formulas";
import {templateHrFilterValues} from "./attendance-template-hr-filters";

export const profileLabels = {
  ...monthInputLabels,
  BANK_ACCOUNT_NAME:"Tên tài khoản ngân hàng", BANK_NAME:"Tên ngân hàng", BANK_BRANCH:"Chi nhánh ngân hàng",
  BANK_ACCOUNT:"Số tài khoản ngân hàng", JOB_TAX:"Mã số thuế cá nhân", PRIVATE_CODE:"CMT/Căn cước/Hộ chiếu", PREMIUM_NUMBER:"Số sổ BH",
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

type Db=Pick<Prisma.TransactionClient,"employeeField"|"employee"|"employeeTermination"|"employeeBankAccount"|"employeeIdentityDocument">;
const mask=(suffix?:string|null)=>suffix && !suffix.startsWith("pii:")?"•••• "+suffix.slice(-4):"";
const accountHolder=(name:string)=>name.trim().normalize("NFD").replace(/\p{M}/gu,"").replace(/[đĐ]/g,"D").replace(/\s+/g," ").toUpperCase();

export async function loadProfileInputs(db:Db,ids:string[],keys:ReadonlySet<string>,from:string,to:string, period?:{month:string;pii:PiiCipherService}) {
  const map=new Map<string,TemplateValues>();
  if(!ids.length||!keys.size)return map;
  const bank=[...keys].some(key=>key.startsWith("BANK_")&&key!=="BANK_CODE");
  // An HR-35 monthly bank ID takes precedence over today's profile, even
  // when the formula only asks for a name. Never return an unrequested ID.
  const monthKeys=keys.has("BANK_INTERNATIONAL_NAME")||keys.has("BANK_NAME")?new Set([...keys,"BANK_ID"]):keys;
  const linked=[...keys].some(key=>advanceInputs.has(key));
  const monthly=[...keys].some(key=>Object.hasOwn(monthInputLabels,key));
  if(monthly&&!period)throw new Error("Thiếu kỳ đọc dữ liệu bảng công.");
  const profile=["GENDER","EMAIL","BIRTHDAY","MOBILE","NATIONALITY","COEFFICIENT","COST_CENTER"].some(key=>keys.has(key));
  const where={employeeId:{in:ids}};
  const [employees,exits,banks,documents,readMonth]=await Promise.all([
    linked||profile||keys.has("BANK_ACCOUNT_NAME")||keys.has("JOB_TAX")||keys.has("PREMIUM_NUMBER")?db.employee.findMany({
      where:{id:{in:ids}},select:{id:true,...(linked?{userAccountId:true}:{}),profileData:profile,fullName:keys.has("BANK_ACCOUNT_NAME"),
        taxCodeLast4:keys.has("JOB_TAX"),socialInsuranceLast4:keys.has("PREMIUM_NUMBER")}
    }):[],
    keys.has("JOB_OUT_REASON")?db.employeeTermination.findMany({
      where:{...where,cancelledAt:null,completedAt:{not:null},lastWorkingDate:{gte:new Date(from),lte:new Date(to)}},
      select:{employeeId:true,reason:true},orderBy:[{lastWorkingDate:"asc"},{id:"asc"}]
    }):[],
    bank?db.employeeBankAccount.findMany({
      where,select:{employeeId:true,accountName:keys.has("BANK_ACCOUNT_NAME"),bankName:keys.has("BANK_NAME")||keys.has("BANK_ID")||keys.has("BANK_INTERNATIONAL_NAME"),
        bankBranch:keys.has("BANK_BRANCH"),accountNumberLast4:keys.has("BANK_ACCOUNT")},
      orderBy:[{isPrimary:"desc"},{createdAt:"asc"},{id:"asc"}]
    }):[],
    keys.has("PRIVATE_CODE")?db.employeeIdentityDocument.findMany({
      where:{...where,kind:{in:["national_id","passport"]}},select:{employeeId:true,numberLast4:true},
      orderBy:[{kind:"asc"},{issuedDate:{sort:"desc",nulls:"last"}},{createdAt:"desc"},{id:"asc"}]
    }):[],
    (monthly||keys.has("BANK_NAME"))&&period?monthInputReader(db,ids,monthKeys,period.month,period.pii):null
  ]);
  const byId=new Map(employees.map(row=>[row.id,row]));
  const reasons=new Map(exits.map(row=>[row.employeeId,row.reason]));
  // Prefer the primary account and the latest national ID over a passport.
  const accounts=new Map([...banks].reverse().map(row=>[row.employeeId,row]));
  const documentsById=new Map([...documents].reverse().map(row=>[row.employeeId,row.numberLast4]));
  for(const id of [...ids].sort()){
    const employee=byId.get(id),account=accounts.get(id);
    const values=profileValues(keys,employee?.profileData,reasons.get(id));
    if(keys.has("BANK_ACCOUNT_NAME"))values.BANK_ACCOUNT_NAME=account?.accountName?.trim()||accountHolder(employee?.fullName??"");
    if(readMonth) Object.assign(values,readMonth(id,Boolean(employee?.userAccountId)));
    const override=values.BANK_ID;
    const directory=override?attendanceBankById(String(override)):attendanceBank(account?.bankName);
    if(!keys.has("BANK_ID"))delete values.BANK_ID;
    if(keys.has("BANK_NAME"))values.BANK_NAME=directory?.formulaName??(override?"":account?.bankName??"");
    if(keys.has("BANK_BRANCH"))values.BANK_BRANCH=account?.bankBranch??"";
    if(keys.has("BANK_ACCOUNT"))values.BANK_ACCOUNT=mask(account?.accountNumberLast4);
    if(keys.has("JOB_TAX"))values.JOB_TAX=mask(employee?.taxCodeLast4);
    if(keys.has("PREMIUM_NUMBER"))values.PREMIUM_NUMBER=mask(employee?.socialInsuranceLast4);
    if(keys.has("PRIVATE_CODE"))values.PRIVATE_CODE=mask(documentsById.get(id));
    if(keys.has("BANK_ID")&&!values.BANK_ID)values.BANK_ID=directory?.id??"";
    if(keys.has("BANK_INTERNATIONAL_NAME")&&!values.BANK_INTERNATIONAL_NAME)values.BANK_INTERNATIONAL_NAME=directory?.international??"";
    map.set(id,values);
  }
  return map;
}
