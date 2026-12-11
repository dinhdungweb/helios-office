"use server";
import {getApiBaseUrl} from "@/lib/api-base";
import {getSessionAccessToken} from "@/lib/auth-session";
export type CertificateTypeOption={id:string;name:string;active:boolean;version:number};
async function request(path:string,body?:unknown){
 const token=await getSessionAccessToken();if(!token)throw new Error("Phiên đăng nhập đã hết hạn.");
 const response=await fetch(getApiBaseUrl()+path,{method:body===undefined?"GET":"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},cache:"no-store",...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await response.json().catch(()=>null);if(!response.ok){const message=Array.isArray(data?.message)?data.message.join(". "):data?.message;throw new Error(response.status>=500||!message?"Không tải hoặc lưu được loại chứng chỉ. Vui lòng thử lại.":message);}return data;
}
export async function getCertificateTypesAction():Promise<{ok:true;items:CertificateTypeOption[];canManage:boolean}|{ok:false;error:string}>{
 try{return {ok:true,...await request("/employee-certificate-types")};}catch(error){return {ok:false,error:error instanceof Error?error.message:"Không tải được loại chứng chỉ."};}
}
export async function createCertificateTypeAction(name:string):Promise<{ok:true;item:CertificateTypeOption}|{ok:false;error:string}>{
 try{return {ok:true,item:await request("/employee-certificate-types",{name})};}catch(error){return {ok:false,error:error instanceof Error?error.message:"Không lưu được loại chứng chỉ."};}
}
