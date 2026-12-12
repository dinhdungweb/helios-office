"use client";
import {forwardRef,useId,useState} from "react";
import {ModalDialog} from "@/components/ui/primitives";
import {attendanceTemplateKeywords} from "@/lib/attendance-template-actions";
import {keywordDocumentation,orderedTemplateKeywords} from "@/lib/attendance-template-keyword-docs";
import type {TemplateKeyword} from "@/lib/attendance-template-types";
import css from "./attendance-template-keywords.module.css";

export const TEMPLATE_TABLE_LABELS=[{value:"SHIFTS",label:"Ca (SHIFTS)"},{value:"DATES",label:"Ngày (DATES)"},{value:"OVERTIMES",label:"Đơn làm thêm (OVERTIMES)"},{value:"MISSIONS",label:"Đơn công tác (MISSIONS)"},{value:"MEETINGS",label:"Đơn vắng mặt (MEETINGS)"},{value:"MONTH",label:"Tháng (MONTH)"},{value:"CHECKINOUTS",label:"Chốt vân tay (CHECKINOUTS)"}];
const tabLabels=["TK(từ khóa) bảng ca","TK bảng ngày","TK bảng đơn làm thêm","TK bảng đơn công tác","TK bảng đơn vắng mặt","Từ khóa bảng đơn tháng","TK bảng chốt vân tay"];
export const AttendanceTemplateKeywords=forwardRef<HTMLDialogElement,{keywords?:TemplateKeyword[];onClose:()=>void}>(function AttendanceTemplateKeywords({keywords,onClose},ref){
  const [loaded,setLoaded]=useState<TemplateKeyword[]|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false),[scope,setScope]=useState("SHIFTS");
  const id=useId(),data=keywords??loaded;
  async function load(){if(keywords||loaded||loading)return;setLoading(true);setError("");const result=await attendanceTemplateKeywords();setLoading(false);if(result.ok)setLoaded(result.data.formulaKeywords??[]);else setError(result.error);}
  const items=orderedTemplateKeywords(data??[],scope);
  return <ModalDialog ref={ref} className={css.dialog} title="Từ khóa" onCloseRequest={onClose} onCancel={event=>{event.preventDefault();onClose();}} onFocus={()=>void load()}><div className={css.content}>
    <div role="tablist" aria-label="Bảng từ khóa" className={css.tabs}>{TEMPLATE_TABLE_LABELS.map((table,i)=><button type="button" key={table.value} id={`${id}-${table.value}`} role="tab" aria-selected={scope===table.value} aria-controls={`${id}-panel`} tabIndex={scope===table.value?0:-1} onClick={()=>setScope(table.value)} onKeyDown={event=>{const next=event.key==="ArrowRight"?(i+1)%TEMPLATE_TABLE_LABELS.length:event.key==="ArrowLeft"?(i+TEMPLATE_TABLE_LABELS.length-1)%TEMPLATE_TABLE_LABELS.length:event.key==="Home"?0:event.key==="End"?TEMPLATE_TABLE_LABELS.length-1:-1;if(next<0)return;event.preventDefault();setScope(TEMPLATE_TABLE_LABELS[next].value);const tabs=event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');tabs?.[next]?.focus();}}>{tabLabels[i]}</button>)}</div>

    <div key={scope} role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${scope}`} className={css.tableWrap} tabIndex={0}>{loading?<p role="status">Đang tải từ khóa…</p>:error?<div role="alert"><p>{error}</p><button type="button" onClick={()=>void load()}>Thử lại</button></div>:<table><thead><tr><th>Cột</th><th>Tên</th><th>Giá trị mặc định</th><th>Ví dụ</th><th>Mô tả</th></tr></thead><tbody>{items.map(item=>{const doc=keywordDocumentation(item,scope);return <tr key={item.key}><td><code>{item.key}</code></td><td>{doc.label??item.label}</td><td><code>{doc.defaultValue??""}</code></td><td>{doc.example??""}</td><td>{doc.description??""}</td></tr>;})}</tbody></table>}{!loading&&!error&&!items.length&&<p>Không có từ khóa phù hợp.</p>}</div>

  </div></ModalDialog>;
});
