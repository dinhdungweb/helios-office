import Link from "next/link";
import { ScrollToCurrent } from "@/components/ui/scroll-to-current";
import css from "./employment-reasons.module.css";

// The order of 1Office.
export const REQUEST_REASON_TABS={
 leave:{label:"Lý do xin nghỉ",search:"Tìm lý do xin nghỉ",href:"/user/requests/settings/leave-types"},
 absence:{label:"Lý do vắng mặt",search:"Tìm lý do vắng mặt",href:"/user/requests/settings/absence-reasons"},
 checkin:{label:"Lý do checkin/out",search:"Tìm lý do checkin/out",href:"/user/requests/settings/catalogs/checkin"},
 trip:{label:"Lý do công tác",search:"Tìm lý do công tác",href:"/user/requests/settings/catalogs/trip"},
 overtime:{label:"Lý do tăng ca",search:"Tìm lý do tăng ca",href:"/user/requests/settings/overtime-reasons"},
 transport:{label:"Phương tiện công tác",search:"Tìm phương tiện công tác",href:"/user/requests/settings/catalogs/transport"},
 fee:{label:"Công tác phí",search:"Tìm công tác phí",href:"/user/requests/settings/catalogs/fee"},
 employment:{label:"Lý do đơn thôi việc",search:"Tìm lý do thôi việc",href:"/user/requests/settings/employment-reasons"}
} as const;
export type RequestReasonTab=keyof typeof REQUEST_REASON_TABS;

// One catalogue, one tab, as in 1Office. A tab the viewer cannot manage is left out.
export function RequestReasonTabs({active,absence,employment=true}:{active:RequestReasonTab;absence:boolean;employment?:boolean}){
 const shown=(tab:RequestReasonTab)=>tab==="leave"||(tab==="employment"?employment:absence);
 return <nav aria-label="Danh mục đơn từ">{(Object.keys(REQUEST_REASON_TABS) as RequestReasonTab[]).filter(shown).map(tab=>
  <Link key={tab} href={REQUEST_REASON_TABS[tab].href} className={tab===active?css.current:undefined} aria-current={tab===active?"page":undefined}>{REQUEST_REASON_TABS[tab].label}</Link>)}<ScrollToCurrent /></nav>;
}
