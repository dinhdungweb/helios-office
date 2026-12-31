import {getApiBaseUrl} from "./api-base";
import {getSessionAccessToken} from "./auth-session";
import type {AttendanceDayResult} from "./attendance-api";
import type {DayPenalty} from "./attendance-template-types";
export type PersonalTemplateChoice={id:string;name:string;from:string;to:string};
export type PersonalStatistic={key:string;label:string;value:number|null;unit:"₫"|null};
type DayFigures={units:number|null;hours:number|null}|null;
export type PersonalTemplateReport=PersonalTemplateChoice&{display:string;dates:string[];lockedAt:string|null;statistics:PersonalStatistic[];columns:{scope:string;key:string;label:string;result:"number"|"text"}[];rows:{segment:{from:string;to:string}|null;totalUnits:number|null;aggregates:Record<string,number|null>;formulaValues:Record<string,number|string|null>;formulaTotals:Record<string,number|string|null>;formulaIssues:string[];cells:{date:string;penalties:DayPenalty[];shiftFigures:DayFigures;dayFigures:DayFigures;result:AttendanceDayResult|null;displayValue:number|null;formulaValues:Record<string,number|string|null>}[]}[]};
async function read<T>(path:string):Promise<{ok:true;data:T}|{ok:false;error:string}>{
 const token=await getSessionAccessToken();if(!token)return {ok:false,error:"Phiên đăng nhập đã hết hạn."};
 try{const response=await fetch(getApiBaseUrl()+"/attendance-template-personal"+path,{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});if(!response.ok){const body=await response.json().catch(()=>null);return {ok:false,error:body?.message??"Không tải được bảng công cá nhân."};}return {ok:true,data:await response.json() as T};}catch{return {ok:false,error:"Không kết nối được máy chủ."};}
}
export function getPersonalTemplateChoices(month:string){return read<{items:PersonalTemplateChoice[]}>("?"+new URLSearchParams({month}));}
export function getPersonalTemplateReport(id:string,month:string){return read<PersonalTemplateReport>("/"+encodeURIComponent(id)+"?"+new URLSearchParams({month}));}
