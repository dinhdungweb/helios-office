"use server";
import {getApiBaseUrl} from "@/lib/api-base";
import {getSessionAccessToken} from "@/lib/auth-session";
import type {CategoryKind,CategoryItem,CategoryImportBatch,CategoryHistory,CategoryHistoryQuery} from "@/lib/personnel-category-types";

// HR-24/HR-40: Trial Cài đặt hồ sơ catalogs (Trình độ học vấn, Loại chứng chỉ, Lương tối thiểu vùng).
const paths:Record<CategoryKind,string>={receives:"/employee-receipts",degree:"/employee-education-levels",certificate:"/employee-certificate-types",salary_areas:"/employee-minimum-wage-regions"};
type Result<T>={ok:true;data:T}|{ok:false;error:string};
async function request<T>(path:string,method="GET",body?:unknown):Promise<Result<T>>{
 try{
  const token=await getSessionAccessToken();if(!token)throw new Error("Phiên đăng nhập đã hết hạn.");
  const response=await fetch(getApiBaseUrl()+path,{method,headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},cache:"no-store",...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await response.json().catch(()=>null);
  if(!response.ok){const message=Array.isArray(data?.message)?data.message.join(". "):data?.message;throw new Error(response.status>=500||!message?"Không tải hoặc lưu được danh mục. Vui lòng thử lại.":message);}
  return {ok:true,data};
 }catch(error){return {ok:false,error:error instanceof Error?error.message:"Không tải hoặc lưu được danh mục."};}
}
const one=(kind:CategoryKind,id:string)=>paths[kind]+"/"+encodeURIComponent(id);
export async function listCategoryAction(kind:CategoryKind){return request<{items:CategoryItem[];canManage:boolean}>(paths[kind]+(kind==="salary_areas"?"":"?includeInactive=true"));}
export async function createCategoryAction(kind:CategoryKind,items:unknown[]){return request<{items:CategoryItem[]}>(paths[kind],"POST",{items});}
export async function updateCategoryAction(kind:CategoryKind,id:string,dto:Record<string,unknown>&{version:number}){return request<CategoryItem>(one(kind,id),"PATCH",dto);}
export async function deleteCategoryAction(kind:CategoryKind,id:string,version:number){return request<{id:string}>(one(kind,id),"DELETE",{version});}
export async function getCategoryHistoryAction(kind:CategoryKind,id:string,query:CategoryHistoryQuery){
 const params=new URLSearchParams(Object.entries(query).filter(([,value])=>value!==undefined).map(([key,value])=>[key,String(value)]));
 return request<CategoryHistory>(one(kind,id)+"/history?"+params);
}
export async function importCategoryAction(kind:CategoryKind,fields:number[],rows:{cells:string[]}[],columns:string[]){return request<{job:string;total:number;success:number}>(paths[kind]+"/import","POST",{fields,rows,columns});}
export async function getCategoryImportHistoryAction(kind:CategoryKind,job?:string){return request<{labels:string[];batches:CategoryImportBatch[]}>(paths[kind]+"/import-history"+(job?"?job="+encodeURIComponent(job):""));}

type ReceiptPolicy = {autoComplete:boolean;version:number};
export async function getReceiptsAction(){
 return request<{items:{code:number;name:string;attachment:boolean;createdAt:string}[];policy:ReceiptPolicy;canManage:boolean}>(paths.receives);
}
export async function setReceiptPolicyAction(version:number,autoComplete:boolean){
 return request<ReceiptPolicy>(paths.receives+"/policy","PATCH",{version,autoComplete});
}
export async function deleteReceiptsAction(items:{id:string;version:number}[]){
 return request<{count:number}>(paths.receives+"/delete-selected","POST",{items});
}
