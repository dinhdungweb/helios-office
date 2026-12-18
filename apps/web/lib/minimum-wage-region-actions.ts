"use server";
import {getApiBaseUrl} from "@/lib/api-base";
import {getSessionAccessToken} from "@/lib/auth-session";
export type MinimumWageRegion={id:string;name:string;amount:string;active:boolean;version:number;creatorName?:string|null};
export type MinimumWageRegionHistoryQuery={from?:string;to?:string;action?:"create"|"update"|"delete"|"status";page?:number};
export type MinimumWageRegionHistory={entries:{id:string;action:string;createdAt:string;actor:string|null;changedFields:string[]}[];nextPage:number|null};
type Result<T>={ok:true;data:T}|{ok:false;error:string};
async function request<T>(path:string,method="GET",body?:unknown):Promise<Result<T>>{
 try{
  const token=await getSessionAccessToken();if(!token)throw new Error("Phiên đăng nhập đã hết hạn.");
  const response=await fetch(getApiBaseUrl()+path,{method,headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},cache:"no-store",...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await response.json().catch(()=>null);
  if(!response.ok){const message=Array.isArray(data?.message)?data.message.join(". "):data?.message;throw new Error(response.status>=500||!message?"Không tải hoặc lưu được vùng lương. Vui lòng thử lại.":message);}return {ok:true,data};
 }catch(error){return {ok:false,error:error instanceof Error?error.message:"Không tải hoặc lưu được vùng lương."};}
}
export async function getMinimumWageRegionsAction(){return request<{items:MinimumWageRegion[];canManage:boolean}>("/employee-minimum-wage-regions");}
export async function createMinimumWageRegionsAction(items:{name:string;amount:string}[]){return request<{items:MinimumWageRegion[]}>("/employee-minimum-wage-regions","POST",{items});}
export async function updateMinimumWageRegionAction(id:string,dto:{version:number;name?:string;amount?:string;active?:boolean}){return request<MinimumWageRegion>("/employee-minimum-wage-regions/"+encodeURIComponent(id),"PATCH",dto);}
export async function deleteMinimumWageRegionAction(id:string,version:number){return request<{id:string}>("/employee-minimum-wage-regions/"+encodeURIComponent(id),"DELETE",{version});}
export async function getMinimumWageRegionHistoryAction(id:string,query:MinimumWageRegionHistoryQuery){
 const params=new URLSearchParams(Object.entries(query).filter(([,value])=>value!==undefined).map(([key,value])=>[key,String(value)]));
 return request<MinimumWageRegionHistory>("/employee-minimum-wage-regions/"+encodeURIComponent(id)+"/history?"+params);
}
// HR-40: Trial Lương tối thiểu vùng → Import / Xem lịch sử import.
export type MinimumWageRegionImportBatch={job:string;actor:string|null;started:string;finished:string;total:number;success:number;fields?:number[];columns?:string[];rows?:{cells:string[];error?:string}[]};
export async function importMinimumWageRegionsAction(fields:number[],rows:{cells:string[]}[],columns:string[]){return request<{job:string;total:number;success:number}>("/employee-minimum-wage-regions/import","POST",{fields,rows,columns});}
export async function getMinimumWageRegionImportHistoryAction(job?:string){return request<{labels:string[];batches:MinimumWageRegionImportBatch[]}>("/employee-minimum-wage-regions/import-history"+(job?"?job="+encodeURIComponent(job):""));}
