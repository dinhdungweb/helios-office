"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { AttendanceLocationType, LocationHistoryRow, LocationImportSummary, LocationImportLog, LocationTargets } from "@/lib/attendance-location-api";

// DV-07: add, change and remove valid check-in places.

export type LocationActionResult = { ok: true } | { ok: false; error: string };

export type LocationPayload = {
  departmentIds:string[];
  employeeIds:string[];
  bssids:string[];
  code: string;
  name: string;
  type: AttendanceLocationType;
  workplaceId: string | null;
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
  ssid: string | null;
  bssid: string | null;
  ipRanges: string[];
  ddnsHost?: string | null;
  status: "active" | "inactive";
  note: string | null;
};

const PAGE = "/user/attendance/settings/locations";

async function send(method: "POST" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<LocationActionResult> {
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục." };
  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers: { Authorization: `Bearer ${accessToken}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store"
    });
    if (!response.ok) {
      if (response.status === 403) return { ok: false, error: "Tài khoản của bạn không có quyền thực hiện thao tác này." };
      const errorBody = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
      const message = Array.isArray(errorBody?.message) ? errorBody.message.join(". ") : errorBody?.message;
      return { ok: false, error: response.status >= 500 || !message ? "Không thực hiện được. Vui lòng thử lại sau." : message };
    }
    revalidatePath(PAGE);
    return { ok: true };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ. Vui lòng thử lại sau." };
  }
}

export async function saveLocationAction(id: string, payload: LocationPayload) {
  return id ? send("PATCH", `/attendance-locations/${encodeURIComponent(id)}`, payload) : send("POST", "/attendance-locations", payload);
}

export async function deleteLocationAction(id: string) {
  return send("DELETE", `/attendance-locations/${encodeURIComponent(id)}`);
}

async function locationRequest<T>(path:string,body?:unknown):Promise<T> {
  const token=await getSessionAccessToken();
  if(!token)throw new Error("Phiên đăng nhập đã hết hạn.");
  const res=await fetch(getApiBaseUrl()+"/attendance-locations/"+path,{method:body?"POST":"GET",
    headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
    body:body?JSON.stringify(body):undefined,cache:"no-store"});
  if(!res.ok)throw new Error(res.status===403?"Không có quyền thực hiện.":"Không thể tải dữ liệu.");
  return res.json();
}

export async function locationHistoryAction(id:string){
  return locationRequest<LocationHistoryRow[]>(encodeURIComponent(id)+"/history");
}
export async function locationImportHistoryAction(){return locationRequest<LocationImportLog[]>("imports")}
export async function locationTargetsAction(){return locationRequest<LocationTargets>("targets")}
export async function gpsOptionsAction(){return locationRequest<{id:string;name:string;code:string|null}[]>("gps-options")}
export async function importLocationsAction(kind:"gps"|"wifi",fileName:string,firstRow:number,rows:unknown[]) {
  const summary=await locationRequest<LocationImportSummary>("import",{kind,fileName,firstRow,rows});
  revalidatePath(PAGE);
  return summary;
}
