"use server";
import {getApiBaseUrl} from "./api-base";
import {getSessionAccessToken} from "./auth-session";
import type {EmployeeCustomValues,EmployeeField,EmployeeFieldCatalog,EmployeeFieldDefinition,EmployeeFieldValue} from "./employee-fields";

type Result<T>={ok:true;data:T}|{ok:false;error:string;status?:number};
async function request<T>(path:string,method="GET",body?:unknown):Promise<Result<T>>{
 try{
  const token=await getSessionAccessToken();
  const response=await fetch(getApiBaseUrl()+path,{method,headers:{...(token?{Authorization:`Bearer ${token}`}:{ }),"Content-Type":"application/json"},cache:"no-store",...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await response.json();
  if(!response.ok)return {ok:false,status:response.status,error:Array.isArray(data.message)?data.message.join(" "):data.message??`Không thực hiện được thao tác (${response.status}).`};
  return {ok:true,data:data as T};
 }catch{return {ok:false,error:"Không kết nối được máy chủ. Thử lại sau."};}
}
export async function getEmployeeFields(){return request<EmployeeFieldCatalog>("/employee-fields");}
export async function saveEmployeeField(definition:EmployeeFieldDefinition,active:boolean,id?:string,version?:number){return request<EmployeeField>("/employee-fields"+(id?"/"+encodeURIComponent(id):""),id?"PATCH":"POST",{definition,active,version});}
export async function archiveEmployeeField(id:string,version:number){return request<{id:string;active:false;version:number}>(`/employee-fields/${encodeURIComponent(id)}?version=${version}`,"DELETE");}
export async function getEmployeeCustomValues(employeeId:string){return request<EmployeeCustomValues>(`/employees/${encodeURIComponent(employeeId)}/custom-fields`);}
export async function saveEmployeeCustomValues(employeeId:string,values:EmployeeFieldValue[]){return request<{updated:number}>(`/employees/${encodeURIComponent(employeeId)}/custom-fields`,"PUT",{values});}
export async function searchEmployeeFieldReferences(type:NonNullable<EmployeeFieldDefinition["objectType"]>,q:string,ids:string[]=[]){return request<{id:string;name:string}[]>(`/employee-fields/references?type=${type}&q=${encodeURIComponent(q)}${ids.length?"&ids="+encodeURIComponent(ids.join(",")):""}`);}
