"use server";
import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type {AttendanceTemplate,AttendanceTemplateInput,TemplateList,TemplateOptions,TemplateReport,TemplatePeriod} from "./attendance-template-types";
import type {TimesheetHistoryEntry} from "./attendance-actions";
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
export async function getTimesheetNavigation(month: string) {
  return request<{ templateId: string | null; items: { id: string; name: string }[] }>(
    "/navigation?" + new URLSearchParams({ month })
  );
}

export async function listAttendanceTemplates(status:string,q:string,page:number,filters?:{sort?:string;order?:"asc"|"desc";subjectMode?:string;filter?:string}){const params=new URLSearchParams({status,q,page:String(page),limit:"50"});if(filters?.filter)params.set("filter",filters.filter);if(filters?.sort)params.set("sort",filters.sort);if(filters?.order)params.set("order",filters.order);if(filters?.subjectMode)params.set("subjectMode",filters.subjectMode);return request<TemplateList>("?"+params);}
export async function attendanceTemplateOptions(){return request<TemplateOptions>("/options");}
export async function attendanceTemplateKeywords(){return request<Pick<TemplateOptions,"formulaKeywords">>("/keywords");}
export async function recalculateAttendanceTemplate(id:string,month:string,mode:"all"|"missing"){return request<{count:number;job:{id:string;status:string}|null}>("/"+encodeURIComponent(id)+"/recalculate","POST",{month,mode});}
export async function attendanceTemplateHistory(id:string,month:string){return request<{items:TimesheetHistoryEntry[]}>("/"+encodeURIComponent(id)+"/history?"+new URLSearchParams({month}));}
export async function saveAttendanceTemplate(input:AttendanceTemplateInput,id?:string){return request(id?"/"+encodeURIComponent(id):"",id?"PATCH":"POST",input);}
function reportQuery(month: string, page: number, q: string, filter = "", shared = false) {
  return new URLSearchParams({ month, page: String(page), limit: "50", q, ...(shared ? {shared:"1"} : {}), ...(filter ? {filter} : {}) });
}

export async function getAttendanceTemplateReport(id:string,month:string,page:number,q:string,filter="",shared=false){
  return request<TemplateReport>("/"+encodeURIComponent(id)+"/report?"+reportQuery(month,page,q,filter,shared));
}

export async function getAttendanceReportVersion(id: string, month: string, page: number, q: string) {
  return request<{ version: string | null }>("/"+encodeURIComponent(id)+"/report-version?"+reportQuery(month,page,q));
}

export async function getMealTemplateReport(id:string,month:string,page:number,q:string,filter:string,sorting?:{sort:string;order:"asc"|"desc"},organization?:{departmentId?:string;positionId?:string}) {
  const params = new URLSearchParams({month,page:String(page),limit:"100",q,...sorting,...organization,...(filter?{filter}:{})});
  return request<TemplateReport>("/"+encodeURIComponent(id)+"/report?"+params);
}

export async function getAttendanceTemplate(id:string){return request<AttendanceTemplate>("/"+encodeURIComponent(id));}
export async function setAttendanceTemplateStatus(ids:string[],active:boolean){return request("/status","POST",{ids,active});}

export async function changeAttendanceTemplatePeriod(id:string,month:string,action:"lock"|"unlock"|"requests_lock"|"requests_unlock",reason=""){return request<TemplatePeriod>("/"+encodeURIComponent(id)+"/period","POST",{month,action,reason});}

export async function getAttendanceTemplateExport(id:string,month:string,q:string,filter="",shared=false){
 const params=new URLSearchParams({month,q,filter,limit:"200",page:"1",...(shared?{shared:"1"}:{})});
 const path="/"+encodeURIComponent(id)+"/report?";
 const first=await request<TemplateReport>(path+params);
 if(!first.ok)return first;
 if(first.data.total>5000)return {ok:false as const,error:"Bảng có hơn 5.000 nhân sự. Thu hẹp bộ lọc trước khi xuất."};
 const items=[...first.data.items];
 for(let page=2;page<=first.data.pageCount;page++){
  params.set("page",String(page));const next=await request<TemplateReport>(path+params);
  if(!next.ok)return next;
  if(next.data.total!==first.data.total||next.data.template.updatedAt!==first.data.template.updatedAt||next.data.period?.lockedAt!==first.data.period?.lockedAt)return {ok:false as const,error:"Bảng công vừa thay đổi. Tải lại rồi xuất lại file."};
  items.push(...next.data.items);
 }
 if(new Set(items.map(row=>row.employee.id)).size!==first.data.total)return {ok:false as const,error:"Danh sách nhân sự vừa thay đổi. Tải lại rồi xuất lại file."};
 return {ok:true as const,data:{...first.data,items}};
}

export async function getAttendanceTemplatePeople(id:string,month:string,page=1,q="",sort="code",order="asc"){return request<import("./attendance-template-types").TemplatePeople>("/"+encodeURIComponent(id)+"/people?"+new URLSearchParams({month,page:String(page),limit:"50",q,sort,order}));}

export async function previewAttendanceTemplatePeople(criteriaGroups:import("./attendance-template-types").TemplateConditionGroup[]){
 const token=await getSessionAccessToken();if(!token)return {ok:false as const,error:"Phiên đăng nhập đã hết hạn."};
 try{
  const response=await fetch(getApiBaseUrl()+"/attendance-templates/people-preview",{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({criteriaGroups}),cache:"no-store"});
  const data=await response.json();
  if(!response.ok)return {ok:false as const,error:Array.isArray(data.message)?data.message.join(". "):data.message??"Không lấy được nhân sự theo bộ lọc."};
  return {ok:true as const,data:data as {ids:string[]}};
 }catch{return {ok:false as const,error:"Không kết nối được máy chủ."};}
}

export async function openingCount(month:string,year:string,templateId?:string){
  return request<{count:number}>("/overtime-opening?"+new URLSearchParams({month,year,...(templateId?{templateId}:{})}));
}
export async function downloadOpening(){
  return request<{base64:string}>("/overtime-opening/template");
}
export async function importOpening(body:FormData){
  const token=await getSessionAccessToken();
  if(!token)return {ok:false as const,error:"Phiên đăng nhập đã hết hạn."};
  try{
    const response=await fetch(getApiBaseUrl()+"/attendance-templates/overtime-opening",{
      method:"POST",headers:{Authorization:"Bearer "+token},body,cache:"no-store"
    });
    const data=await response.json();
    if(!response.ok)return {ok:false as const,error:response.status>=500?"Không ghi được số dư. Hãy tải lại và thử lại.":String(data?.message??"Không thể import số dư.")};
    revalidatePath("/user/attendance/timesheet");
    revalidatePath("/user/attendance/timesheet/boards");
    return {ok:true as const,data:data as {changed:number;count:number}};
  }catch{return {ok:false as const,error:"Không kết nối được máy chủ."};}
}
