import {BadRequestException} from "@nestjs/common";
import type {Prisma} from "@prisma/client";
import {COMPANY_TIME_ZONE} from "../approvals/engine/company-day";
import {zonedInstant} from "../attendance/engine/zoned-time";

export const REGION_HISTORY_ACTIONS=["create","update","delete","status"] as const;
export type RegionHistoryQuery={from?:string;to?:string;action?:typeof REGION_HISTORY_ACTIONS[number];page?:number};

export function minimumWageRegionHistoryWhere(id:string,query:RegionHistoryQuery):Prisma.AuditLogWhereInput{
 for(const day of [query.from,query.to])if(day!==undefined&&(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<"1900-01-01"||day>"2199-12-31"||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day))throw new BadRequestException("Ngày lọc lịch sử không hợp lệ.");
 if(query.from&&query.to&&query.from>query.to)throw new BadRequestException("Từ ngày phải trước hoặc bằng Đến ngày.");
 if(query.action&&!REGION_HISTORY_ACTIONS.includes(query.action))throw new BadRequestException("Tác vụ không hợp lệ.");
 return {entityType:"EmployeeMinimumWageRegion",entityId:id,action:{in:(query.action?[query.action]:REGION_HISTORY_ACTIONS).map(action=>"minimum_wage_region."+action)},...(query.from||query.to?{createdAt:{...(query.from?{gte:new Date(zonedInstant(query.from,0,COMPANY_TIME_ZONE))}:{}),...(query.to?{lt:new Date(zonedInstant(query.to,1440,COMPANY_TIME_ZONE))}:{})}}:{})};
}

// Return field labels only, never raw audit payloads or request/security metadata.
export function minimumWageRegionChangedFields(before:Prisma.JsonValue|null,after:Prisma.JsonValue|null){
 if(!before||typeof before!=="object"||Array.isArray(before)||!after||typeof after!=="object"||Array.isArray(after))return [];
 return ([['name','Tiêu đề'],['amount','Số tiền'],['active','Trạng thái']] as const).filter(([key])=>before[key]!==after[key]).map(([,label])=>label);
}
