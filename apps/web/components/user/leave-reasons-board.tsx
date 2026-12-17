"use client";
import {useEffect,useRef,useState,useTransition,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {FormField,FormInput,ModalDialog} from "@/components/ui/primitives";
import {FormSelect} from "@/components/ui/form-controls";
import {PayrollRowMenu,usePayrollRowMenu} from "@/components/payroll/payroll-row-menu";
import {Clock,Copy,PencilSimple,Plus,Trash,X} from "@/lib/icons";
import {deleteLeaveTypeAction,getLeaveTypeHistoryAction,getLeaveTypesAction,saveLeaveTypeAction,type LeaveTypeInput} from "@/lib/request-actions";
import {MIN_UNIT_LABEL,type LeaveType} from "@/lib/request-format";
import {EmploymentReasonHistoryDialog} from "./employment-reason-history";
import {RequestReasonTabs} from "./request-reason-tabs";
import css from "./employment-reasons.module.css";

type Option={value:string;label:string};
const yesNo:Option[]=[{value:"yes",label:"Có"},{value:"no",label:"Không"}];
const statuses:Option[]=[{value:"active",label:"Hoạt động"},{value:"archived",label:"Không hoạt động"}];
const documents:Option[]=[{value:"no",label:"Không bắt buộc"},{value:"yes",label:"Bắt buộc"}];
const probation:Option[]=[{value:"yes",label:"Được dùng"},{value:"no",label:"Chưa được dùng"}];
const genders:Option[]=[{value:"all",label:"Tất cả"},{value:"female",label:"Nữ"},{value:"male",label:"Nam"}];
const units:Option[]=Object.entries(MIN_UNIT_LABEL).map(([value,label])=>({value,label}));
const labelOf=(options:Option[],value:string)=>options.find(option=>option.value===value)?.label??"--";
const answer=(value:boolean)=>value?"yes":"no";
const date=new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",day:"2-digit",month:"2-digit",year:"numeric"});
// A type created before signs existed shows its code until HR sets one.
const symbolOf=(type:LeaveType)=>type.symbol??type.code.toUpperCase();
const maximumOf=(type:LeaveType)=>type.maxDaysPerRequest===null?null:Number(type.maxDaysPerRequest);

function Choice({label,required,value,options,disabled,onChange}:{label:string;required?:boolean;value:string;options:Option[];disabled:boolean;onChange:(value:string)=>void}){
 return <FormField className={css.field} label={<>{label}{required&&<> <b>*</b></>}</>}><FormSelect floating ariaLabel={label} menuLabel={label} placeholder={label} options={options} value={value} onValueChange={onChange} disabled={disabled}/></FormField>;
}

function LeaveReasonEditor({item,copy,onClose,onSaved}:{item?:LeaveType;copy?:LeaveType;onClose:()=>void;onSaved:()=>void}){
 const source=item??copy,dialog=useRef<HTMLDialogElement>(null);
 const [draft,setDraft]=useState({
  name:item?.name??"",symbol:item?symbolOf(item):"",paid:source?.paid??false,status:source?.status??"active" as LeaveType["status"],
  maximum:source?maximumOf(source)?.toString()??"":"",sortOrder:String(source?.sortOrder??0),requiresDocument:source?.requiresDocument??false,
  deductsBalance:source?.deductsBalance??false,minUnit:source?.minUnit??"half_day" as LeaveType["minUnit"],gender:source?.gender??"all" as LeaveType["gender"],
  allowDuringProbation:source?.allowDuringProbation??true
 });
 const [error,setError]=useState(""),[saving,startSaving]=useTransition();
 const set=(patch:Partial<typeof draft>)=>setDraft(current=>({...current,...patch}));
 useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);
 const close=()=>{if(!saving)onClose();};
 const save=()=>{
  const {maximum,sortOrder,...fields}=draft;
  // A new type is created active, so a hidden one needs a second step.
  const {status,...creation}=fields;
  const input:LeaveTypeInput={...(item?fields:creation),name:draft.name.trim(),symbol:draft.symbol.trim(),maxDaysPerRequest:maximum?Number(maximum):null,sortOrder:Number(sortOrder)||0};
  setError("");
  startSaving(async()=>{
   const result=await saveLeaveTypeAction(item?.id??null,input);
   if(!result.ok){setError(result.error);return;}
   if(!item&&status==="archived")await saveLeaveTypeAction(result.data.id,{status});
   onSaved();
  });
 };
 const choices=(row:ReactNode)=><div className={css.scopeRow}>{row}</div>;
 return createPortal(<ModalDialog ref={dialog} title={item?"Sửa lý do xin nghỉ":"Tạo mới"} className={css.dialog} onCloseRequest={close} onCancel={event=>{event.preventDefault();if(!dialog.current?.querySelector('[role="listbox"]'))close();}}>
  <form onSubmit={event=>{event.preventDefault();save();}}>
   <div className={css.fields}>
    <div className={css.nameRow}>
     <FormField className={css.field} label={<>Lý do xin nghỉ <b>*</b></>}><FormInput aria-label="Lý do xin nghỉ" placeholder="Nhập lý do xin nghỉ" required minLength={2} maxLength={120} value={draft.name} disabled={saving} onChange={event=>set({name:event.target.value})}/></FormField>
     <FormField className={css.field} label={<>Ký hiệu <b>*</b></>}><FormInput aria-label="Ký hiệu" placeholder="NB" required maxLength={20} value={draft.symbol} disabled={saving} onChange={event=>set({symbol:event.target.value})}/></FormField>
    </div>
    <div className={css.thirds}>
     <FormField className={css.field} label="Tối đa/Đơn"><FormInput type="number" min={0.5} max={365} step={0.5} aria-label="Tối đa mỗi đơn (ngày)" placeholder="Ngày" value={draft.maximum} disabled={saving} onChange={event=>set({maximum:event.target.value})}/></FormField>
     <Choice label="Tính công" required value={answer(draft.paid)} options={yesNo} disabled={saving} onChange={value=>set({paid:value==="yes"})}/>
     <Choice label="Trạng thái" required value={draft.status} options={statuses} disabled={saving} onChange={value=>set({status:value as LeaveType["status"]})}/>
    </div>
    <div className={css.orderRow}>
     <FormField className={css.field} label="Thứ tự"><FormInput type="number" min={0} step={1} aria-label="Thứ tự" placeholder="Thứ tự" value={draft.sortOrder} disabled={saving} onChange={event=>set({sortOrder:event.target.value})}/></FormField>
     <Choice label="Đính kèm file" value={answer(draft.requiresDocument)} options={documents} disabled={saving} onChange={value=>set({requiresDocument:value==="yes"})}/>
    </div>
    {choices(<>
     <Choice label="Trừ quỹ phép" value={answer(draft.deductsBalance)} options={yesNo} disabled={saving} onChange={value=>set({deductsBalance:value==="yes"})}/>
     <Choice label="Nghỉ tối thiểu" value={draft.minUnit} options={units} disabled={saving} onChange={value=>set({minUnit:value as LeaveType["minUnit"]})}/>
    </>)}
    {choices(<>
     <Choice label="Áp dụng cho" value={draft.gender} options={genders} disabled={saving} onChange={value=>set({gender:value as LeaveType["gender"]})}/>
     <Choice label="Khi thử việc" value={answer(draft.allowDuringProbation)} options={probation} disabled={saving} onChange={value=>set({allowDuringProbation:value==="yes"})}/>
    </>)}
    {error&&<p className={css.error} role="alert">{error}</p>}
   </div>
   <footer className="account-dialog-actions"><button type="button" className="secondary-button" onClick={close} disabled={saving}>HỦY BỎ</button><button className="primary-button" disabled={saving}>{saving?"ĐANG LƯU…":"CẬP NHẬT"}</button></footer>
  </form>
 </ModalDialog>,document.body);
}

const columns:[string,(type:LeaveType)=>ReactNode][]=[
 ["Trạng thái",type=><span className={type.status==="active"?css.active:css.inactive}>{labelOf(statuses,type.status)}</span>],
 ["Lý do",type=>type.name],
 ["Tối đa",type=>type.maxDaysPerRequest===null?"Không giới hạn":`${maximumOf(type)} Ngày / Đơn`],
 ["Ký hiệu",symbolOf],
 ["Tính công",type=>type.paid?"Có":"Không"],
 ["Trừ quỹ phép",type=>type.deductsBalance?"Có":"Không"],
 ["Nghỉ tối thiểu",type=>MIN_UNIT_LABEL[type.minUnit]],
 ["Áp dụng cho",type=>labelOf(genders,type.gender)],
 ["Khi thử việc",type=>labelOf(probation,answer(type.allowDuringProbation))],
 ["Ngày tạo",type=>date.format(new Date(type.createdAt))],
 ["Ngày cập nhật",type=>date.format(new Date(type.updatedAt))],
 ["Thứ tự",type=>type.sortOrder],
 ["Đính kèm",type=>labelOf(documents,answer(type.requiresDocument))]
];

// LV-36: leave reasons in the same catalogue frame as the other request reasons.
export function LeaveReasonsBoard({initial,initialError,search,canManageAbsence,canManageEmployment}:{initial:LeaveType[];initialError:string;search:string;canManageAbsence:boolean;canManageEmployment:boolean}){
 const [types,setTypes]=useState(initial),[error,setError]=useState(initialError),[notice,setNotice]=useState("");
 const [editing,setEditing]=useState<{item?:LeaveType;copy?:LeaveType}>(),[history,setHistory]=useState<LeaveType|null>(null),[deleting,setDeleting]=useState<LeaveType|null>(null);
 const [selected,setSelected]=useState<Set<string>>(new Set()),[loading,startLoading]=useTransition(),menu=usePayrollRowMenu<LeaveType>(),deleteDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const element=deleteDialog.current;if(deleting)element?.showModal();return()=>element?.close();},[deleting]);
 const reload=async()=>{const result=await getLeaveTypesAction();if(!result.ok){setError(result.error);return;}setTypes(result.data);setError("");};
 const query=search.trim().toLocaleLowerCase("vi");
 const rows=types.filter(type=>!query||[type.name,symbolOf(type)].some(text=>text.toLocaleLowerCase("vi").includes(query)));
 const count=rows.filter(row=>selected.has(row.id)).length;
 const toggle=(id:string,checked:boolean)=>setSelected(previous=>{const next=new Set(previous);if(checked)next.add(id);else next.delete(id);return next;});
 const pick=(action:(type:LeaveType)=>void)=>()=>{action(menu.menu!.row);menu.close();};
 return <section className={css.panel} aria-label="Lý do xin nghỉ" aria-busy={loading}>
  <header className={css.toolbar}><RequestReasonTabs active="leave" absence={canManageAbsence} employment={canManageEmployment}/><button type="button" className="text-button" onClick={()=>setEditing({})}><Plus size={16}/>Tạo mới</button></header>
  {error&&<p role="alert" className={css.error}>{error}<button type="button" className="text-button" disabled={loading} onClick={()=>startLoading(reload)}>Thử lại</button></p>}
  {notice&&<p className="export-status" role="status">{notice}<button type="button" aria-label="Đóng thông báo" onClick={()=>setNotice("")}><X size={14}/></button></p>}
  <div className={css.tableWrap} tabIndex={0} aria-label="Bảng lý do xin nghỉ, cuộn ngang để xem đủ cột"><table className={`${css.table} ${css.singleLine}`}>
   <thead><tr><th><input type="checkbox" aria-label="Chọn tất cả lý do trên trang" checked={!!rows.length&&count===rows.length} ref={element=>{if(element)element.indeterminate=count>0&&count<rows.length;}} onChange={event=>setSelected(new Set(event.target.checked?rows.map(row=>row.id):[]))}/></th>{columns.map(([label])=><th key={label}>{label}</th>)}</tr></thead>
   <tbody>{rows.map(row=><tr key={row.id} onDoubleClick={()=>setEditing({item:row})} onContextMenu={event=>{if(!loading)menu.open(event,row,true);}}>
    <td><input type="checkbox" aria-label={`Chọn ${row.name}`} checked={selected.has(row.id)} onChange={event=>toggle(row.id,event.target.checked)}/></td>{columns.map(([label,cell])=><td key={label}>{cell(row)}</td>)}
   </tr>)}{!rows.length&&<tr><td colSpan={columns.length+1}>{error?"Không tải được danh mục.":"Không tìm thấy kết quả nào"}</td></tr>}</tbody>
  </table></div>
  <footer className={css.count}>Hiển thị {rows.length?`1 - ${rows.length}`:"0"} / {rows.length} bản ghi</footer>
  <PayrollRowMenu controller={menu} label="Thao tác lý do xin nghỉ">{menu.menu&&<><button type="button" onClick={pick(item=>setEditing({item}))}><PencilSimple size={16}/>Sửa</button><button type="button" onClick={pick(setDeleting)}><Trash size={16}/>Xóa</button><button type="button" onClick={pick(copy=>setEditing({copy}))}><Copy size={16}/>Nhân bản</button><button type="button" onClick={pick(setHistory)}><Clock size={16}/>Lịch sử hoạt động</button></>}</PayrollRowMenu>
  {editing&&<LeaveReasonEditor {...editing} onClose={()=>setEditing(undefined)} onSaved={()=>{setEditing(undefined);setNotice("Cập nhật thành công.");startLoading(reload);}}/>}
  {history&&<EmploymentReasonHistoryDialog load={getLeaveTypeHistoryAction} item={history} onClose={()=>setHistory(null)}/>}
  {deleting&&createPortal(<ModalDialog ref={deleteDialog} title="Xác nhận" className={css.deleteDialog} aria-describedby="leave-reason-delete-message" onCloseRequest={()=>{if(!loading)setDeleting(null);}} onCancel={event=>{event.preventDefault();if(!loading)setDeleting(null);}}>
   <form onSubmit={event=>{event.preventDefault();startLoading(async()=>{
    const result=await deleteLeaveTypeAction(deleting.id);
    setDeleting(null);
    if(!result.ok){setError(result.error);return;}
    toggle(deleting.id,false);setNotice("Xóa thành công.");await reload();
   });}}>
    <p id="leave-reason-delete-message">Bạn có chắc muốn xóa bản ghi này</p>
    <div><button className="primary-button" disabled={loading}>{loading?"Đang xóa…":"Đồng ý"}</button><button type="button" className="secondary-button" autoFocus disabled={loading} onClick={()=>setDeleting(null)}>Hủy bỏ</button></div>
   </form>
  </ModalDialog>,document.body)}
 </section>;
}
