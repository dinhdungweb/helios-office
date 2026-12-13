"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {ModalDialog} from "@/components/ui/primitives";
import {FormSelect} from "@/components/ui/form-controls";
import {TemplateFilterDate} from "@/components/attendance/template-filter-date";
import {templateDateInputIso} from "@/lib/attendance-template-date-input";
import {Clock,FunnelSimple,PencilSimple,Plus,Trash} from "@/lib/icons";
import {getEmploymentReasonHistoryAction,type EmploymentReason,type EmploymentReasonHistory,type EmploymentReasonHistoryQuery} from "@/lib/employment-reason-actions";
import {getAbsenceHistoryAction} from "@/lib/request-actions";
import css from "./employment-reasons.module.css";

const actions=[{value:"create",label:"Tạo mới"},{value:"update",label:"Sửa"},{value:"delete",label:"Xóa"}];
const verbs:Record<string,string>={create:"đã tạo mới",update:"đã sửa",delete:"đã xóa"};
const timestamp=new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"});

export function EmploymentReasonHistoryDialog({item,onClose,absence=false}:{absence?:boolean;item:EmploymentReason;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),[filtersOpen,setFiltersOpen]=useState(false),[draft,setDraft]=useState({from:"",to:"",action:""}),[query,setQuery]=useState<EmploymentReasonHistoryQuery>({page:1}),[data,setData]=useState<EmploymentReasonHistory>({entries:[],nextPage:null}),[loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);
 useEffect(()=>{let active=true;void (absence?getAbsenceHistoryAction:getEmploymentReasonHistoryAction)(item.id,query).then(result=>{
  if(!active)return;setLoading(false);
  if(!result.ok){setError(result.error);return;}
  setError("");setData(previous=>query.page&&query.page>1?{entries:[...previous.entries,...result.data.entries],nextPage:result.data.nextPage}:result.data);
 });return()=>{active=false;};},[item.id,query,absence]);
 const close=()=>onClose();
 return createPortal(<ModalDialog ref={dialog} title={item.name} className={css.historyDialog} onCloseRequest={close} onCancel={event=>{event.preventDefault();if(filtersOpen)setFiltersOpen(false);else close();}}>
  <button type="button" className={`icon-button ${css.historyFilterTrigger}`} aria-label="Lọc lịch sử hoạt động" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(value=>!value)}><FunnelSimple size={18}/></button>
  {filtersOpen&&<form className={css.historyFilters} aria-label="Bộ lọc lịch sử hoạt động" onSubmit={event=>{
   event.preventDefault();const from=templateDateInputIso(draft.from),to=templateDateInputIso(draft.to);
   if(draft.from&&!from||draft.to&&!to||from&&to&&from>to){setError("Nhập khoảng ngày hợp lệ.");return;}
   setError("");setLoading(true);setQuery({...(from?{from}:{}),...(to?{to}:{}),...(draft.action?{action:draft.action as EmploymentReasonHistoryQuery["action"]}:{}),page:1});setFiltersOpen(false);
  }}><div><TemplateFilterDate ariaLabel="Từ ngày" placeholder="Từ ngày" value={draft.from} onValueChange={from=>setDraft(current=>({...current,from}))}/><TemplateFilterDate ariaLabel="Đến ngày" placeholder="Đến ngày" value={draft.to} min={draft.from} onValueChange={to=>setDraft(current=>({...current,to}))}/></div><FormSelect floating registeredOnly ariaLabel="Tác vụ" menuLabel="Tác vụ" placeholder="Tác vụ" value={draft.action} options={actions} onValueChange={action=>setDraft(current=>({...current,action}))}/><button className="primary-button">ÁP DỤNG</button></form>}
  <div className={css.historyBody} aria-busy={loading}>
   {data.entries.length>0&&<ol>{data.entries.map(entry=><li key={entry.id}><span className={entry.action==="create"?css.historyCreate:css.historyUpdate}>{entry.action==="create"?<Plus size={14}/>:entry.action==="delete"?<Trash size={14}/>:<PencilSimple size={14}/>}</span><div><p><strong>{entry.actor??"Hệ thống"}</strong> {verbs[entry.action]??"đã cập nhật"}</p><time dateTime={entry.createdAt}><Clock size={12}/>{timestamp.format(new Date(entry.createdAt))}</time>{entry.changedFields.length>0&&<p className={css.changedFields}>Đổi: {entry.changedFields.join(", ")}</p>}</div></li>)}</ol>}
   {loading&&<p role="status">Đang tải lịch sử…</p>}
   {!loading&&!error&&!data.entries.length&&<p role="status">Không có lịch sử hoạt động nào</p>}
   {error&&<p role="alert" className={css.error}>{error}<button type="button" className="text-button" onClick={()=>{setLoading(true);setQuery(current=>({...current}));}}>Thử lại</button></p>}
   {!loading&&!error&&data.nextPage&&<button type="button" className="text-button" onClick={()=>{setLoading(true);setQuery(current=>({...current,page:data.nextPage!}));}}>Xem thêm</button>}
  </div>
 </ModalDialog>,document.body);
}
