import type { Prisma } from "@prisma/client";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { isGrossSalary } from "../employee-fields/position-salary";
import type { TemplateSalaryPeriod } from "./attendance-template-segments";
import type { compileTemplateFormulas } from "./attendance-template-formulas";

export const salaryKeys = ["SALARY_REAL","SALARY_PREMIUM","SALARY_ALLOW","SALARY_ALLOW_TAX","SALARY_ALLOW_NO_TAX","DATE_CHANGE_SALARY","SALARY_TYPE_CB","SALARY_TYPE_P1","SALARY_TYPE_NET"];

export function salaryComponentKey(component:{kind:string;code:string}){
  if(isGrossSalary(component))return "SALARY_TYPE_CB";
  const code=component.code.toUpperCase().replace(/^SALARY_TYPE_/,"").replace(/[^A-Z0-9_]/g,"_");
  return (component.kind==="allowance"?"SALARY_ALLOW_":"SALARY_TYPE_")+code;
}

export function isSalaryKey(key:string){
  return salaryKeys.includes(key)||/^SALARY_(TYPE|ALLOW)_[A-Z0-9_]+$/.test(key);
}

export function monthReferences(rows:ReturnType<typeof compileTemplateFormulas>){
  return new Set(rows.flatMap(row=>[
    ...(row.scope==="MONTH"?Array.from(row.compiled.references):[]),
    ...row.ranges.filter(ref=>ref.scope==="MONTH").map(ref=>ref.key)
  ]));
}
export const compensationKeys = ["COMPENSATORY_BEGIN","COMPENSATORY_USE","COMPENSATORY_ADD","COMPENSATORY_REST"];

export function readsMonthKeys(rows: ReturnType<typeof compileTemplateFormulas>, keys: string[]) {
  return Array.from(monthReferences(rows)).some(key=>keys===salaryKeys?isSalaryKey(key):keys.includes(key));
}

export function salaryMonth(rows: TemplateSalaryPeriod[],day:string,pii:PiiCipherService,requested=new Set(["SALARY_REAL","SALARY_TYPE_CB","SALARY_TYPE_NET","SALARY_TYPE_P1"])) {
  const profile = rows.find(row => row.effectiveFrom.toISOString().slice(0,10) <= day &&
    (!row.effectiveTo || row.effectiveTo.toISOString().slice(0,10) >= day));
  const values:Record<string,number|string|null>={};
  // Trial 555: named amounts and the total default to zero. A tax split is
  // unknown until there is an allowance, then the unused bucket is zero.
  const hasAllowance=profile?.lines.some(({component})=>component.kind==="allowance"&&component.code);
  for(const key of requested){
    if(!isSalaryKey(key))continue;
    const taxBucket=key==="SALARY_ALLOW_TAX"||key==="SALARY_ALLOW_NO_TAX";
    const zero=taxBucket?hasAllowance:key==="SALARY_ALLOW"||key.startsWith("SALARY_ALLOW_")||key.startsWith("SALARY_TYPE_");
    values[key]=zero?0:null;
  }
  if(!profile)return values;
  if(requested.has("DATE_CHANGE_SALARY"))values.DATE_CHANGE_SALARY=profile.effectiveFrom.toISOString().slice(0,10);
  if(requested.has("SALARY_PREMIUM")&&profile.insuranceSalary)
    values.SALARY_PREMIUM=pii.decryptAmount(profile.insuranceSalary,{table:"SalaryProfile",column:"insuranceSalary"});
  for(const {component,amount} of profile.lines){
    if(!component.code||!["salary","allowance"].includes(component.kind))continue;
    const keys=new Set([salaryComponentKey({...component,code:component.code})]);
    if(isGrossSalary(component))keys.add("SALARY_REAL");
    if(component.kind==="allowance"){
      keys.add("SALARY_ALLOW");
      keys.add(component.taxable?"SALARY_ALLOW_TAX":"SALARY_ALLOW_NO_TAX");
    }
    const matches=[...keys].filter(key=>requested.has(key));
    if(!matches.length)continue;
    const value=pii.decryptAmount(amount,{table:"SalaryProfileLine",column:"amount"});
    for(const key of matches)values[key]=Number(values[key]??0)+value;
  }
  return values;
}

// A custom result can depend indirectly on salary. Encrypt the complete closed
// report, including day values, bound to its template and month. Read old JSON too.
function snapshotField(id:string, month:string) {
  return { table:"AttendanceTemplatePeriod", column:"snapshot:"+id+":"+month };
}
export function sealSalaryReport(pii:PiiCipherService,id:string,month:string,value:Prisma.InputJsonValue) {
  return { encryptedReport: pii.encrypt(JSON.stringify(value),snapshotField(id,month)) };
}
export function openAttendanceReport<T>(value:Prisma.JsonValue, pii:PiiCipherService|undefined,id:string,month:string):T {
  if (value && typeof value==="object" && !Array.isArray(value) && typeof value.encryptedReport==="string") {
    if (!pii) throw new Error("Thiếu dịch vụ đọc dữ liệu bảng công đã mã hóa.");
    return JSON.parse(pii.decrypt(value.encryptedReport,snapshotField(id,month))) as T;
  }
  return value as T;
}
