import type { Prisma } from "@prisma/client";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { isGrossSalary } from "../employee-fields/position-salary";
import type { TemplateSalaryPeriod } from "./attendance-template-segments";
import type { compileTemplateFormulas } from "./attendance-template-formulas";

import {decisionKeys} from "./attendance-template-decisions";
export const salaryKeys = [...decisionKeys,"SALARY_REAL","SALARY_PREMIUM","SALARY_ALLOW","SALARY_ALLOW_TAX","SALARY_ALLOW_NO_TAX","DATE_CHANGE_SALARY","SALARY_TYPE_CB","SALARY_TYPE_P1","SALARY_TYPE_NET"];

type ComponentCode = {kind:string;code:string};
export function salaryComponentKey(component:ComponentCode){
  if(isGrossSalary(component))return "SALARY_TYPE_CB";
  const code=component.code.toUpperCase().replace(/^SALARY_TYPE_/,"").replace(/[^A-Z0-9_]/g,"_");
  if(component.kind!=="allowance")return "SALARY_TYPE_"+code;
  const suffix=code.replace(/^SALARY_ALLOW_(?=.)/,"");
  // The two bucket totals are reserved, even if a tenant names a component TAX.
  if(suffix==="TAX"||suffix==="NO_TAX")return "SALARY_ALLOW_CODE_"+code;
  return "SALARY_ALLOW_"+suffix;
}

// Before normalisation imported allowances had a doubled prefix. Old formulas
// can still address that amount without adding a second row to the dictionary.
export function previousAllowanceKey(component:ComponentCode){
  const code=component.code.toUpperCase().replace(/^SALARY_TYPE_/,"").replace(/[^A-Z0-9_]/g,"_");
  return component.kind==="allowance"&&code.startsWith("SALARY_ALLOW_")?"SALARY_ALLOW_"+code:null;
}

export function allowanceDateKey(amountKey:string){
  return "ALLOW_CHANGE_"+amountKey.slice("SALARY_ALLOW_".length);
}

export function isSalaryKey(key:string){
  return salaryKeys.includes(key)||/^(?:SALARY_(?:TYPE|ALLOW)|ALLOW_CHANGE)_[A-Z0-9_]+$/.test(key);
}

export function monthReferences(rows:ReturnType<typeof compileTemplateFormulas>){
  return new Set(rows.flatMap(row=>[
    ...(row.scope==="MONTH"?Array.from(row.compiled.references):[]),
    // A formula that replaces a salary figure shows pay, even when it reads none.
    ...(row.scope==="MONTH"&&isSalaryKey(row.key)?[row.key]:[]),
    ...row.ranges.filter(ref=>ref.scope==="MONTH").map(ref=>ref.key)
  ]));
}
export const compensationKeys = ["COMPENSATORY_BEGIN","COMPENSATORY_USE","COMPENSATORY_ADD","COMPENSATORY_REST"];

export function readsMonthKeys(rows: ReturnType<typeof compileTemplateFormulas>, keys: string[]) {
  return Array.from(monthReferences(rows)).some(key=>keys===salaryKeys?isSalaryKey(key):keys.includes(key));
}

export function salaryMonth(rows: TemplateSalaryPeriod[],day:string,pii:PiiCipherService,requested=new Set(["SALARY_REAL","SALARY_TYPE_CB","SALARY_TYPE_NET","SALARY_TYPE_P1"]),periodStart=day) {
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
  // Trial 558: SALARY_TYPE_* uses the first effective snapshot in this
  // segment. Gross and the change date still follow the closing snapshot.
  // Never merge missing components from another revision of a salary.
  const start = new Date(periodStart);
  const opening = rows.find(row=>row.effectiveFrom<=start && (!row.effectiveTo || row.effectiveTo>=start))
    ?? rows.reduce((first,row)=>row.effectiveFrom>start && row.effectiveFrom<first.effectiveFrom &&
      (!row.effectiveTo || row.effectiveTo>=row.effectiveFrom) ? row : first,profile);
  const sources=opening===profile?[profile]:[opening,profile];
  for(const source of sources)for(const {component,amount} of source.lines){
    if(!component.code||!["salary","allowance"].includes(component.kind))continue;
    const keys=new Set<string>();
    if(component.kind==="salary"){
      if(source===opening)keys.add(salaryComponentKey({...component,code:component.code}));
      if(source===profile && isGrossSalary(component))keys.add("SALARY_REAL");
    }else if(source===profile){
      const amountKey=salaryComponentKey({...component,code:component.code});
      keys.add(amountKey);
      const dateKey=allowanceDateKey(amountKey);
      if(requested.has(dateKey))values[dateKey]=source.effectiveFrom.toISOString().slice(0,10);
      const previous=previousAllowanceKey({...component,code:component.code});
      if(previous)keys.add(previous);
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
