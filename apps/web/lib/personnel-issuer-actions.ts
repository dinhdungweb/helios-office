"use server";

import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

type Issuer = { id: string; name: string };
async function request<T>(name?: string) {
  const token = await getSessionAccessToken();
  if (!token) return { ok:false, error:"Phiên đăng nhập đã hết hạn." } as const;
  try {
    const res = await fetch(getApiBaseUrl()+"/employee-certificate-issuers", {
      headers: { Authorization: "Bearer "+token, "Content-Type":"application/json" },
      cache:"no-store", method:name === undefined ? "GET" : "POST",
      body:name === undefined ? undefined : JSON.stringify({name})
    });
    const body = await res.json().catch(()=>null);
    if (res.ok && body) return { ok:true, data:body as T } as const;
    return { ok:false, error:res.status<500 && typeof body?.message === "string" ? body.message as string :
      "Không thể xử lý đơn vị ban hành." } as const;
  } catch {
    return {ok:false,error:"Không kết nối được máy chủ."} as const;
  }
}
export async function getIssuerOptions() {
  return request<{items:Issuer[];canManage:boolean}>();
}
export async function createIssuer(name: string) {
  if (typeof name !== "string" || !name.trim() || name.trim().length > 200) {
    return {ok:false,error:"Nhập đơn vị ban hành, tối đa 200 ký tự."} as const;
  }
  return request<Issuer>(name.trim());
}
