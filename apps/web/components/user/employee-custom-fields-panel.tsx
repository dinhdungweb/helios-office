"use client";
import {useEffect,useRef,useState,useTransition} from "react";
import {ModalDialog} from "@/components/ui/primitives";
import {EmployeeCustomValueInput} from "./employee-custom-value-input";
import {EmployeeCustomValueDisplay} from "./employee-custom-value-display";
import {getEmployeeCustomValues,saveEmployeeCustomValues} from "@/lib/employee-field-actions";
import type {EmployeeCustomValues,EmployeeFieldValue} from "@/lib/employee-fields";
import {PencilSimple} from "@/lib/icons";
import css from "../admin/employee-fields.module.css";

function ValuesEditor({employeeId,data,onClose,onSaved}:{employeeId:string;data:EmployeeCustomValues;onClose:()=>void;onSaved:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),[values,setValues]=useState<EmployeeFieldValue[]>(data.values),[error,setError]=useState(""),[pending,start]=useTransition();
 useEffect(()=>{dialog.current?.showModal();},[]);
 return <ModalDialog ref={dialog} title="Trường tùy chỉnh" className={css.dialog} onCloseRequest={()=>{if(!pending)onClose();}} onCancel={event=>{event.preventDefault();if(!pending)onClose();}}><form className={css.form} onSubmit={event=>{event.preventDefault();setError("");start(async()=>{const result=await saveEmployeeCustomValues(employeeId,values);if(!result.ok){setError(result.error);return;}onSaved();onClose();});}}><fieldset disabled={pending} className={css.body}><div className={css.profileGrid}>{data.fields.map(field=><div key={field.id} className={field.type==="tableplus"||field.type==="editor"?css.wide:undefined}><label>{field.name}{field.required&&" *"}</label><EmployeeCustomValueInput field={field} value={values.find(row=>row.fieldId===field.id)?.value} onChange={value=>setValues(current=>current.map(row=>row.fieldId===field.id?{...row,value}:row))} disabled={pending}/>{field.hint&&<small>{field.hint}</small>}</div>)}</div>{error&&<p className="account-dialog-error" role="alert">{error}</p>}</fieldset><footer className={css.footer}><button type="button" className="secondary-button" onClick={onClose} disabled={pending}>HỦY BỎ</button><button type="submit" className="primary-button" disabled={pending}>{pending?"ĐANG CẬP NHẬT…":"CẬP NHẬT"}</button></footer></form></ModalDialog>;
}
export function EmployeeCustomFieldsPanel({employeeId}:{employeeId:string}){
 const [data,setData]=useState<EmployeeCustomValues|null>(null),[error,setError]=useState(""),[unavailable,setUnavailable]=useState(false),[editing,setEditing]=useState(false),[revision,setRevision]=useState(0);
 useEffect(()=>{let alive=true;getEmployeeCustomValues(employeeId).then(result=>{if(!alive)return;if(result.ok){setData(result.data);setError("");setUnavailable(false);}else if(result.status===404||result.status===403)setUnavailable(true);else setError(result.error);});return()=>{alive=false;};},[employeeId,revision]);
 if(unavailable)return null;
 if(data&&!data.fields.length)return null;
 return <section className={css.profileFields} aria-label="Trường tùy chỉnh"><header><h3>Trường tùy chỉnh</h3>{data?.canManage&&<button type="button" className="icon-button" aria-label="Sửa trường tùy chỉnh" onClick={()=>setEditing(true)}><PencilSimple size={17}/></button>}</header>{error?<p className="account-dialog-error" role="alert">{error}<button type="button" className="text-button" onClick={()=>setRevision(value=>value+1)}>Thử lại</button></p>:!data?<p role="status">Đang tải…</p>:<div className={css.profileGrid}>{data.fields.map(field=><div key={field.id} className={field.type==="tableplus"||field.type==="editor"?css.wide:undefined}><label>{field.name}</label><EmployeeCustomValueDisplay field={field} value={data.values.find(row=>row.fieldId===field.id)?.value} labels={data.referenceLabels??{}}/></div>)}</div>}{editing&&data&&<ValuesEditor employeeId={employeeId} data={data} onClose={()=>setEditing(false)} onSaved={()=>setRevision(value=>value+1)}/>}</section>;
}
