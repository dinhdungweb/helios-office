"use server";
import {getApiBaseUrl} from "@/lib/api-base";
import {getSessionAccessToken} from "@/lib/auth-session";
export type EmploymentReason={id:string;name:string;active:boolean;version:number;description:string;departmentIds:string[];positionIds:string[];accountIds:string[];createdAt:string;updatedAt:string;creatorName:string|null;updaterName:string|null};
export type EmploymentReasonCatalog={items:EmploymentReason[];canManage:boolean;catalogs:{departments:{id:string;name:string}[];positions:{id:string;name:string}[];accounts:{id:string;name:string}[]}};
export type EmploymentReasonInput=Pick<EmploymentReason,"name"|"active"|"description"|"departmentIds"|"positionIds"|"accountIds">;
async function request<T>(path:string,method="GET",body?:unknown):Promise<{ok:true;data:T}|{ok:false;error:string;status?:number}>{
 try{
  const token=await getSessionAccessToken();if(!token)return {ok:false,error:"Phiên đăng nhập đã hết hạn.",status:401};
  const response=await fetch(getApiBaseUrl()+path,{method,headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},cache:"no-store",...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await response.json().catch(()=>null);
  if(!response.ok)return {ok:false,error:response.status>=500?"Không tải hoặc lưu được lý do thôi việc. Vui lòng thử lại.":Array.isArray(data?.message)?data.message.join(". "):data?.message??"Không tải hoặc lưu được lý do thôi việc.",status:response.status};
  return {ok:true,data};
 }catch{return {ok:false,error:"Không kết nối được máy chủ. Vui lòng thử lại."};}
}
export async function getEmploymentReasonCatalogAction(){return request<EmploymentReasonCatalog>("/employee-employment-reasons/catalog");}
export async function saveEmploymentReasonAction(input:EmploymentReasonInput,id?:string,version?:number){return request<{id:string;version:number}>("/employee-employment-reasons"+(id?"/"+encodeURIComponent(id):""),id?"PATCH":"POST",{...input,...(id?{version}:{})});}

export type EmploymentReasonHistoryQuery={from?:string;to?:string;action?:"create"|"update"|"delete";page?:number};
export type EmploymentReasonHistory={entries:{id:string;action:string;createdAt:string;actor:string|null;subject?:string;changedFields:string[]}[];nextPage:number|null};
export async function deleteEmploymentReasonAction(id:string,version:number){return request<{id:string}>("/employee-employment-reasons/"+encodeURIComponent(id),"DELETE",{version});}
export async function getEmploymentReasonHistoryAction(id:string,query:EmploymentReasonHistoryQuery){
 const params=new URLSearchParams(Object.entries(query).filter(([,value])=>value!==undefined).map(([key,value])=>[key,String(value)]));
 return request<EmploymentReasonHistory>("/employee-employment-reasons/"+encodeURIComponent(id)+"/history?"+params);
}

export async function getEmploymentReasonsAction(){return request<{items:Pick<EmploymentReason,"id"|"name"|"active"|"version">[];canManage:boolean}>("/employee-employment-reasons");}
