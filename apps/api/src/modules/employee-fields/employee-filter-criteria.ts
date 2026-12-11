import {BadRequestException} from "@nestjs/common";
import type {Prisma} from "@prisma/client";
import type {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {usesEmployeeFieldFilters} from "./employee-field-filters";

export const EMPLOYEE_FILTER_CRITERIA_KEY={table:"AttendanceTemplate",column:"criteriaGroups"};
export function readEmployeeFilterCriteria(raw:unknown,pii:PiiCipherService):unknown{
 if(raw==null||Array.isArray(raw))return raw;
 if(typeof raw!=="object"||Object.keys(raw).length!==1||!("sealed" in raw)||typeof raw.sealed!=="string")throw new BadRequestException("Cấu hình điều kiện bảng công không hợp lệ.");
 try{
  const groups:unknown=JSON.parse(pii.decrypt(raw.sealed,EMPLOYEE_FILTER_CRITERIA_KEY));
  if(!Array.isArray(groups)||!usesEmployeeFieldFilters(groups))throw new Error("invalid criteria");
  return groups;
 }catch{throw new BadRequestException("Không đọc được điều kiện bảng công được bảo vệ. Kiểm tra khóa mã hóa và cấu hình mẫu.");}
}
export function sealEmployeeFilterCriteria(raw:Prisma.InputJsonValue,pii:PiiCipherService):Prisma.InputJsonValue{
 return usesEmployeeFieldFilters(raw)?{sealed:pii.encrypt(JSON.stringify(readEmployeeFilterCriteria(raw,pii)),EMPLOYEE_FILTER_CRITERIA_KEY)}:raw;
}
// The audit trail needs the changed fields/operators, never the entered value.
export function redactEmployeeFilterCriteria(value:unknown):unknown{
 if(!value||typeof value!=="object"||Array.isArray(value))return value;
 const row=value as Record<string,unknown>;
 if(!usesEmployeeFieldFilters(row.criteriaGroups))return value;
 const groups=Array.isArray(row.criteriaGroups)?row.criteriaGroups.map(group=>({conditions:Array.isArray(group?.conditions)?group.conditions.map((condition:{field?:string;operator?:string;ids?:string[];ref?:string;valueCount?:number})=>({field:condition.field,operator:condition.operator,ref:Array.isArray(condition.ids)?condition.field==="customField"?condition.ids[0]:undefined:condition.ref,valueCount:Array.isArray(condition.ids)?condition.ids.length:condition.valueCount??0})):[]})):{protected:true};
 return {...row,criteriaGroups:groups};
}
