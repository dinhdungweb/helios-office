"use client";
import {useEffect,useRef,useState,useTransition,type CSSProperties} from "react";
import {createPortal} from "react-dom";
import {FormInput,ModalDialog} from "@/components/ui/primitives";
import {TemplatePicker} from "@/components/attendance/template-picker";
import {assignEmployeeLabelsAction,getEmployeeLabelsAction,getEmployeeLabelSelectionAction,saveEmployeeLabelAction,type EmployeeLabel,type LabelResult} from "@/lib/employee-labels-actions";
import css from "./employee-labels.module.css";
export function EmployeeLabelChip({label}:{label:Pick<EmployeeLabel,"name"|"color">}){
 const color=/^#[\da-f]{6}$/i.test(label.color)?label.color:"#304ffe";
 return <span className={css.chip} style={{"--label-color":color,"--label-background":color+"1f"} as CSSProperties}>{label.name}</span>;
}
type LabelDraft={name:string;color:string};
const palette=["#3e2723","#d50000","#ff6d00","#c51162","#aa00ff","#6200ea","#304ffe","#00bfa5","#00c853","#ffd600","#ffffff"];
// `save` keeps the label elsewhere: requests have their own list (LV-40).
export function EmployeeLabelEditor<Label extends LabelDraft&{id:string;version:number}=EmployeeLabel>({item,onClose,onSaved,save}:{save?:(dto:LabelDraft,item?:Label)=>Promise<LabelResult<Label>>;item?:Label;onClose:()=>void;onSaved:(label:Label)=>void}){
 const ref=useRef<HTMLDialogElement>(null),[name,setName]=useState(item?.name??""),[color,setColor]=useState(item?.color??palette[1]),[error,setError]=useState(""),[saving,startSaving]=useTransition();
 useEffect(()=>{const el=ref.current;el?.showModal();return()=>el?.close();},[]);
 const close=()=>{if(!saving)onClose();};
 return createPortal(<ModalDialog ref={ref} className={css.dialog} title={item?"Sửa nhãn":"Tạo mới nhãn"} onCloseRequest={close} onCancel={event=>{event.preventDefault();close();}}><form onSubmit={event=>{event.preventDefault();event.stopPropagation();setError("");startSaving(async()=>{const result=save?await save({name,color},item):await saveEmployeeLabelAction({name,color,...(item?{id:item.id,version:item.version}:{})}) as LabelResult<unknown> as LabelResult<Label>;if(!result.ok){setError(result.error);return;}onSaved(result.data);});}}><FormInput aria-label="Tên nhãn" placeholder="Tên nhãn" value={name} maxLength={200} required autoFocus onChange={event=>setName(event.target.value)}/><div className={css.palette} aria-label="Màu nhãn">{palette.map(hex=><button key={hex} type="button" aria-label={`Màu ${hex}`} aria-pressed={color===hex} style={{"--label-color":hex} as CSSProperties} onClick={()=>setColor(hex)}/>)}<label className={css.customColor}><span aria-hidden="true">+</span><input aria-label="Màu tùy chỉnh" type="color" value={color} onChange={event=>setColor(event.target.value)}/></label></div>{error&&<p role="alert" className={css.error}>{error}</p>}<div className="account-dialog-actions"><button className="secondary-button" type="button" disabled={saving} onClick={close}>HỦY BỎ</button><button className="primary-button" disabled={saving}>{saving?"ĐANG LƯU…":"CẬP NHẬT"}</button></div></form></ModalDialog>,document.body);
}
export function EmployeeLabelAssignment({employee,onClose,onSaved}:{employee:{id:string;fullName:string};onClose:()=>void;onSaved:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),[state,setState]=useState<{items:EmployeeLabel[];ids:string[];version:number}|null>(null),[error,setError]=useState(""),[saving,startSaving]=useTransition();
 useEffect(()=>{const el=ref.current;el?.showModal();let active=true;void Promise.all([getEmployeeLabelsAction(),getEmployeeLabelSelectionAction(employee.id)]).then(([catalog,selection])=>{if(!active)return;if(!catalog.ok||!selection.ok){setError(!catalog.ok?catalog.error:!selection.ok?selection.error:"");return;}const selected=new Set(selection.data.items.map(item=>item.id));setState({items:catalog.data.items.filter(item=>item.active||selected.has(item.id)),ids:[...selected],version:selection.data.version});});return()=>{active=false;el?.close();};},[employee.id]);
 const close=()=>{if(!saving)onClose();};
 return createPortal(<ModalDialog ref={ref} className={css.dialog} title="Nhãn" onCloseRequest={close} onCancel={event=>{event.preventDefault();close();}}><form aria-label={`Nhãn của ${employee.fullName}`} onSubmit={event=>{event.preventDefault();if(!state)return;startSaving(async()=>{const result=await assignEmployeeLabelsAction(employee.id,state.version,state.ids);if(!result.ok){setError(result.error);return;}onSaved();});}}><TemplatePicker multiple label="Chọn nhãn" placeholder={state?"Chọn nhãn":"Đang tải…"} disabled={!state||saving} value={state?.ids??[]} options={state?.items.map(item=>({value:item.id,label:item.name}))??[]} onChange={ids=>setState(current=>current?{...current,ids}:current)}/>{error&&<p role="alert" className={css.error}>{error}</p>}<div className="account-dialog-actions"><button className="secondary-button" type="button" disabled={saving} onClick={close}>HỦY BỎ</button><button className="primary-button" disabled={!state||saving}>{saving?"ĐANG LƯU…":"CẬP NHẬT"}</button></div></form></ModalDialog>,document.body);
}
