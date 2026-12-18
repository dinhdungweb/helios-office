import type {Prisma} from "@prisma/client";
import {catalogChangedFields,catalogHistoryWhere,CATALOG_HISTORY_ACTIONS,type CatalogHistoryQuery} from "./personnel-catalog";

export const REGION_HISTORY_ACTIONS=CATALOG_HISTORY_ACTIONS;
export type RegionHistoryQuery=CatalogHistoryQuery;
export const minimumWageRegionHistoryWhere=(id:string,query:RegionHistoryQuery)=>catalogHistoryWhere("EmployeeMinimumWageRegion","minimum_wage_region.",id,query);
// Return field labels only, never raw audit payloads or request/security metadata.
export const minimumWageRegionChangedFields=(before:Prisma.JsonValue|null,after:Prisma.JsonValue|null)=>catalogChangedFields(before,after,[["name","Tiêu đề"],["amount","Số tiền"],["active","Trạng thái"]]);
