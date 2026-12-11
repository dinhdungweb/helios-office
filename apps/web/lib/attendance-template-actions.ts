"use server";
import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type {AttendanceTemplate,AttendanceTemplateInput,TemplateList,TemplateOptions,TemplateReport} from "./attendance-template-types";
async function request<T>(path:string,method="GET",body?:unknown):Promise<{ok:true;data:T}|{ok:false;error:string}> {
  const token=await getSessionAccessToken();
  if(!token)return {ok:false,error:"Phiên đăng nhập đã hết hạn."};
  try{
    const response=await fetch(getApiBaseUrl()+"/attendance-templates"+path,{method,headers:{Authorization:`Bearer ${token}`,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store"});
    if(!response.ok){const x=await response.json().catch(()=>null);return {ok:false,error:response.status===403?"Không có quyền thực hiện thao tác này.":response.status>=500?"Máy chủ không xử lý được yêu cầu.":Array.isArray(x?.message)?x.message.join(". "):x?.message??"Yêu cầu không hợp lệ."};}
    if(method!=="GET")revalidatePath("/user/attendance/timesheet/boards");
    return {ok:true,data:await response.json() as T};
  }catch{return {ok:false,error:"Không kết nối được máy chủ."};}
}
export async function listAttendanceTemplates(status:string,q:string,page:number,filters?:{sort?:string;order?:"asc"|"desc";subjectMode?:string}){const params=new URLSearchParams({status,q,page:String(page),limit:"50"});if(filters?.sort)params.set("sort",filters.sort);if(filters?.order)params.set("order",filters.order);if(filters?.subjectMode)params.set("subjectMode",filters.subjectMode);return request<TemplateList>("?"+params);}
export async function attendanceTemplateOptions(){return request<TemplateOptions>("/options");}
export async function saveAttendanceTemplate(input:AttendanceTemplateInput,id?:string){return request(id?"/"+encodeURIComponent(id):"",id?"PATCH":"POST",input);}
export async function getAttendanceTemplateReport(id:string,month:string,page:number,q:string,filter=""){return request<TemplateReport>("/"+encodeURIComponent(id)+"/report?"+new URLSearchParams({month,page:String(page),limit:"50",q,...(filter?{filter}:{})}));}

export async function getAttendanceTemplate(id:string){return request<AttendanceTemplate>("/"+encodeURIComponent(id));}
export async function setAttendanceTemplateStatus(ids:string[],active:boolean){return request("/status","POST",{ids,active});}
