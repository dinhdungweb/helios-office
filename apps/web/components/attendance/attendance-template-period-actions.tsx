"use client";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {Check,Lock} from "@/lib/icons";
import type {TemplatePeriod} from "@/lib/attendance-template-types";
import {changeAttendanceTemplatePeriod} from "@/lib/attendance-template-actions";
import {ModalDialog} from "@/components/ui/primitives";
import {ConfirmTaskDialog} from "./timesheet-toolbar-actions";
import css from "./attendance-subreport.module.css";

type Action="lock"|"unlock"|"requests_lock"|"requests_unlock";
export function AttendanceTemplatePeriodActions({id,month,period,canLock}:{id:string;month:string;period?:TemplatePeriod;canLock:boolean}){
 const router=useRouter(),origin=useRef<HTMLButtonElement|null>(null);
 const [action,setAction]=useState<Action|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const close=()=>{if(busy)return;setAction(null);origin.current?.focus();};
 const submit=async(reason="")=>{
  if(!action)return;setBusy(true);setError("");
  const result=await changeAttendanceTemplatePeriod(id,month,action,reason);setBusy(false);
  if(!result.ok){setError(result.error);return;}
  setAction(null);origin.current?.focus();router.refresh();
 };
 const open=(event:React.MouseEvent<HTMLButtonElement>,value:Action)=>{origin.current=event.currentTarget;setError("");setAction(value);};
 if(!canLock)return null;
 return <><button type="button" className={css.toolButton} onClick={event=>open(event,period?.lockedAt?"unlock":"lock")}><Check size={16} aria-hidden/>{period?.lockedAt?"Mở chốt":"Chốt"}</button><button type="button" className={css.toolButton} onClick={event=>open(event,period?.requestsLockedAt?"requests_unlock":"requests_lock")}><Lock size={16} aria-hidden/>{period?.requestsLockedAt?"Mở chốt đơn":"Chốt đơn"}</button>{action==="unlock"?<UnlockDialog busy={busy} error={error} onClose={close} onConfirm={submit}/>:action&&<ConfirmTaskDialog busy={busy} error={error} onClose={close} onConfirm={()=>void submit()}/>}</>;
}
function UnlockDialog({busy,error,onClose,onConfirm}:{busy:boolean;error:string;onClose:()=>void;onConfirm:(reason:string)=>Promise<void>}){
 const dialog=useRef<HTMLDialogElement>(null),[reason,setReason]=useState("");
 useEffect(()=>{dialog.current?.showModal();},[]);
 return <ModalDialog className="shift-dialog" ref={dialog} title="Mở chốt bảng công" onCloseRequest={onClose} onCancel={onClose}><div className="account-dialog-form"><label className="account-dialog-field"><span>Lý do mở chốt (bắt buộc)</span><textarea autoFocus value={reason} maxLength={1000} onChange={event=>setReason(event.target.value)}/></label>{error&&<p className="account-dialog-error" role="alert">{error}</p>}<div className="account-dialog-actions"><button type="button" className="secondary-button" disabled={busy} onClick={onClose}>HỦY BỎ</button><button type="button" className="primary-button" disabled={busy||!reason.trim()} onClick={()=>void onConfirm(reason)}>{busy?"ĐANG XỬ LÝ...":"MỞ CHỐT"}</button></div></div></ModalDialog>;
}
