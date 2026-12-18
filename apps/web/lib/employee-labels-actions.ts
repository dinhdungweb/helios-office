"use server";
import {getApiBaseUrl} from "@/lib/api-base";
import {getSessionAccessToken} from "@/lib/auth-session";
export type EmployeeLabel={id:string;name:string;color:string;active:boolean;version:number;sortOrder:number};
export type LabelResult<T>={ok:true;data:T}|{ok:false;error:string};
async function request<T>(path:string,method="GET",body?:unknown):Promise<LabelResult<T>>{
 try{
  const token=await getSessionAccessToken();if(!token)throw new Error("Phiên đăng nhập đã hết hạn.");
  const response=await fetch(getApiBaseUrl()+path,{method,headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},cache:"no-store",...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await response.json().catch(()=>null);if(!response.ok){const message=Array.isArray(data?.message)?data.message.join(". "):data?.message;throw new Error(response.status>=500||!message?"Không tải hoặc lưu được nhãn. Vui lòng thử lại.":message);}return {ok:true,data};
 }catch(error){return {ok:false,error:error instanceof Error?error.message:"Không tải hoặc lưu được nhãn."};}
}
// HR-38: Cài đặt nhãn → Lịch sử hoạt động; the id argument fits the shared history dialog.
export async function getEmployeeLabelHistoryAction(_id:string,query:import("./employment-reason-actions").EmploymentReasonHistoryQuery){
 const params=new URLSearchParams(Object.entries(query).filter(([,value])=>value!==undefined).map(([key,value])=>[key,String(value)]));
 return request<import("./employment-reason-actions").EmploymentReasonHistory>("/employee-labels/history?"+params);
}
export async function getEmployeeLabelsAction(){return request<{items:EmployeeLabel[];canManage:boolean}>("/employee-labels");}
export async function saveEmployeeLabelAction(dto:{name:string;color:string;id?:string;version?:number;active?:boolean}){
 const {id,...body}=dto;return request<EmployeeLabel>(id?"/employee-labels/"+encodeURIComponent(id):"/employee-labels",id?"PATCH":"POST",body);
}
export async function orderEmployeeLabelsAction(items:{id:string;version:number}[]){return request<{updated:boolean}>("/employee-labels/order","POST",{items});}
export async function deleteEmployeeLabelAction(id:string,version:number){return request<{id:string;deleted:boolean;affectedEmployees:number}>("/employee-labels/"+encodeURIComponent(id),"DELETE",{version});}
export async function getEmployeeLabelSelectionAction(id:string){return request<{items:EmployeeLabel[];version:number}>(`/employees/${encodeURIComponent(id)}/labels`);}
export async function assignEmployeeLabelsAction(id:string,version:number,labelIds:string[]){return request<{version:number;labelIds:string[]}>(`/employees/${encodeURIComponent(id)}/labels`,"PUT",{version,labelIds});}
