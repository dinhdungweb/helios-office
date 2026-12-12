import {BadRequestException} from "@nestjs/common";
import type {Prisma} from "@prisma/client";
import {COMPANY_TIME_ZONE} from "../approvals/engine/company-day";
import {zonedInstant} from "../attendance/engine/zoned-time";
export const REASON_HISTORY_ACTIONS=["create","update","delete"] as const;
export type ReasonHistoryQuery={from?:string;to?:string;action?:typeof REASON_HISTORY_ACTIONS[number];page?:number};
export function employmentReasonHistoryWhere(id:string,query:ReasonHistoryQuery):Prisma.AuditLogWhereInput{
 for(const day of [query.from,query.to])if(day!==undefined&&(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<"1900-01-01"||day>"2199-12-31"||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day))throw new BadRequestException("Ngày lọc lịch sử không hợp lệ.");
 if(query.from&&query.to&&query.from>query.to)throw new BadRequestException("Từ ngày phải trước hoặc bằng Đến ngày.");
 if(query.action&&!REASON_HISTORY_ACTIONS.includes(query.action))throw new BadRequestException("Tác vụ không hợp lệ.");
 if(query.page!==undefined&&(!Number.isInteger(query.page)||query.page<1||query.page>10000))throw new BadRequestException("Trang lịch sử không hợp lệ.");
 return {entityType:"EmployeeEmploymentReason",entityId:id,action:{in:(query.action?[query.action]:REASON_HISTORY_ACTIONS).map(action=>"employee_employment.reason_"+action)},...(query.from||query.to?{createdAt:{...(query.from?{gte:new Date(zonedInstant(query.from,0,COMPANY_TIME_ZONE))}:{}),...(query.to?{lt:new Date(zonedInstant(query.to,1440,COMPANY_TIME_ZONE))}:{})}}:{})};
}
export const REASON_CHANGED_LABELS=["Lý do thôi việc","Trạng thái","Mô tả","Phòng ban áp dụng","Vị trí áp dụng","Người áp dụng"] as const;
export function employmentReasonChangedFields(after:Prisma.JsonValue|null){
 if(!after||typeof after!=="object"||Array.isArray(after)||!Array.isArray(after.changedFields))return [];
 return REASON_CHANGED_LABELS.filter(label=>(after.changedFields as Prisma.JsonArray).includes(label));
}
