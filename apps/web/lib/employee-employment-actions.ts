"use server";
import {getEmployeeTermination} from "./employee-lifecycle-api";
import {getApiBaseUrl} from "@/lib/api-base";
import {getSessionAccessToken} from "@/lib/auth-session";
export type EmploymentStatusData={version:number;canManage:boolean;accountClosed:boolean;current:{status:string;label:string;startsOn:string|null;leaveFrom:string|null;leaveTo:string|null;returnedOn:string|null;reasonId:string|null};statuses:{value:string;label:string;temporary:boolean}[];reasons:{id:string;name:string;active:boolean;version:number}[];events:{id:string;status:string;startsOn:string;endsOn:string|null;reasonId:string|null;handoverStatus:string|null;blockAccount:boolean;cancelledAt:string|null}[]};
async function request<T>(path:string,body?:unknown):Promise<{ok:true;data:T}|{ok:false;error:string}>{
 try{const token=await getSessionAccessToken();if(!token)throw new Error("Phiên đăng nhập đã hết hạn.");const response=await fetch(getApiBaseUrl()+path,{method:body===undefined?"GET":"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},cache:"no-store",...(body===undefined?{}:{body:JSON.stringify(body)})});const data=await response.json().catch(()=>null);if(!response.ok)throw new Error(response.status>=500?"Không tải hoặc lưu được trạng thái. Vui lòng thử lại.":Array.isArray(data?.message)?data.message.join(". "):data?.message??"Không tải hoặc lưu được trạng thái.");return {ok:true,data};}catch(error){return {ok:false,error:error instanceof Error?error.message:"Không tải hoặc lưu được trạng thái."};}
}
export async function getEmploymentStatusAction(id:string){return request<EmploymentStatusData>(`/employees/${encodeURIComponent(id)}/employment-statuses`);}
export async function saveEmploymentStatusAction(id:string,body:{version:number;status:string;startsOn:string;endsOn:string|null;reasonId:string|null;handoverStatus:string|null;reasonText?:string;handoverNote?:string;blockAccount:boolean}){return request<{id:string;version:number}>(`/employees/${encodeURIComponent(id)}/employment-statuses`,body);}

export async function loadEmploymentDialog(id:string){
 const [status, schedule] = await Promise.all([getEmploymentStatusAction(id),getEmployeeTermination(id)]);
 if(!status.ok) return status;
 if(!schedule.ok) return schedule;
 if(!status.data.canManage) return {ok:false as const,error:"Cần quyền quản lý nhân sự trong phạm vi để cập nhật trạng thái."};
 return {ok:true as const,data:{...status.data,termination:schedule.termination}};
}
