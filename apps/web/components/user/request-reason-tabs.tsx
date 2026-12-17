import Link from "next/link";
import css from "./employment-reasons.module.css";

export const REQUEST_REASON_TABS={
 leave:{label:"Lý do xin nghỉ",search:"Tìm lý do xin nghỉ",href:"/user/requests/settings/leave-types"},
 absence:{label:"Lý do vắng mặt",search:"Tìm lý do vắng mặt",href:"/user/requests/settings/absence-reasons"},
 employment:{label:"Lý do đơn thôi việc",search:"Tìm lý do thôi việc",href:"/user/requests/settings/employment-reasons"},
 overtime:{label:"Lý do làm thêm",search:"Tìm lý do làm thêm",href:"/user/requests/settings/overtime-reasons"}
} as const;
export type RequestReasonTab=keyof typeof REQUEST_REASON_TABS;

// One catalogue, one tab, as in 1Office. A tab the viewer cannot manage is left out.
export function RequestReasonTabs({active,absence,employment=true}:{active:RequestReasonTab;absence:boolean;employment?:boolean}){
 const shown={leave:true,absence,overtime:absence,employment};
 return <nav aria-label="Danh mục đơn từ">{(Object.keys(REQUEST_REASON_TABS) as RequestReasonTab[]).filter(tab=>shown[tab]).map(tab=>
  <Link key={tab} href={REQUEST_REASON_TABS[tab].href} className={tab===active?css.current:undefined} aria-current={tab===active?"page":undefined}>{REQUEST_REASON_TABS[tab].label}</Link>)}</nav>;
}
