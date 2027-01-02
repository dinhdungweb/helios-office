"use client";
import { tapRow } from "@/lib/phone-tap";
import {useEffect,useRef,useState,useTransition,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {FormField,FormInput,ModalDialog} from "@/components/ui/primitives";
import {FieldHint} from "@/components/ui/field-hint";
import {FormTimePicker} from "@/components/ui/form-time-picker";
import {RichNoteField} from "@/components/ui/rich-note-field";
import {PayrollRowMenu,usePayrollRowMenu} from "@/components/payroll/payroll-row-menu";
import {Clock,Copy,PencilSimple,Plus,Trash,X} from "@/lib/icons";
import {createOvertimeReasonAction,deleteOvertimeReasonAction,getOvertimeReasonCatalogAction,getOvertimeReasonHistoryAction,updateOvertimeReasonAction} from "@/lib/request-actions";
import type {OvertimeReason,OvertimeReasonCatalog,ReasonDraft} from "@/lib/request-format";
import {EmploymentReasonHistoryDialog} from "./employment-reason-history";
import {Choice,FieldLabel,Targets,namesOf,person,reasonDate,yesNo,type Option} from "./request-reason-fields";
import {RequestReasonTabs} from "./request-reason-tabs";
import css from "./employment-reasons.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

const statuses:Option[]=[{value:"yes",label:"Hoạt động"},{value:"no",label:"Không hoạt động"}];
const units:Option[]=[{value:"week",label:"Lần/Tuần"},{value:"month",label:"Lần/Tháng"}];
const answer=(value:boolean)=>value?"yes":"no";
// The same explanations 1Office gives next to each field.
const hints={
 maximum:"Để hạn chế nhân viên làm thêm quá nhiều lần trên tuần hoặc tháng",
 punches:"Nếu lý do làm thêm của bạn có yêu cầu chốt vân tay, bạn cần phải chốt vân tay trong khoảng thời gian bắt đầu và kết thúc làm thêm.",
 departments:"Nếu không chọn phòng ban thì sẽ áp dụng toàn bộ",
 positions:"Nếu không chọn vị trí thì sẽ áp dụng toàn bộ",
 accounts:"Người trong danh sách luôn được dùng lý do này, kể cả khi không thuộc phòng ban/vị trí áp dụng",
 breaks:"Khoảng nghỉ trong giờ làm thêm. Phần nghỉ nằm trong giờ làm thêm được trừ khỏi số giờ của đơn và khi tính công"
};

function OvertimeReasonEditor({item,copy,catalogs,onClose,onSaved}:{item?:OvertimeReason;copy?:OvertimeReason;catalogs:OvertimeReasonCatalog["catalogs"];onClose:()=>void;onSaved:()=>void}){
 const source=item??copy,dialog=useRef<HTMLDialogElement>(null),nextKey=useRef(source?.breaks.length??0);
 const [draft,setDraft]=useState<Omit<ReasonDraft,"breaks">>({name:item?.name??"",active:source?.active??true,maximum:source?.maximum??null,period:source?.period??"week",requiredPunches:source?.requiredPunches??false,
  departmentIds:source?.departmentIds??[],positionIds:source?.positionIds??[],accountIds:source?.accountIds??[],description:source?.description??""});
 const [breaks,setBreaks]=useState(()=>(source?.breaks??[]).map((row,key)=>({...row,key})));
 const [error,setError]=useState(""),[saving,startSaving]=useTransition();
 const set=(patch:Partial<typeof draft>)=>setDraft(previous=>({...previous,...patch}));
 useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);
 const close=()=>{if(!saving)onClose();};
 const save=()=>{
  if(!draft.name.trim())return setError("Hãy nhập lý do làm thêm.");
  if(breaks.some(row=>!row.fromTime||!row.toTime||row.fromTime===row.toTime))return setError("Hãy kiểm tra giờ Nghỉ từ và Nghỉ đến.");
  setError("");
  startSaving(async()=>{
   const body={...draft,breaks:breaks.map(({fromTime,toTime})=>({fromTime,toTime}))};
   const result=item?await updateOvertimeReasonAction(item.id,item.version,body):await createOvertimeReasonAction(body);
   if(result.ok)onSaved();else setError(result.error);
  });
 };
 return createPortal(<ModalDialog ref={dialog} title={item?"Sửa lý do làm thêm":"Tạo mới"} className={css.dialog} onCloseRequest={close} onCancel={event=>{event.preventDefault();if(!dialog.current?.querySelector('[role="listbox"],[role="dialog"]'))close();}}>
  <form onSubmit={event=>{event.preventDefault();save();}}>
   <div className={css.fields}>
    <div className={css.topRow}>
     <FormField className={css.field} label={<FieldLabel text="Lý do làm thêm" required/>}><FormInput aria-label="Lý do làm thêm" placeholder="Nhập lý do" required maxLength={300} value={draft.name} disabled={saving} onChange={event=>set({name:event.target.value})}/></FormField>
     <Choice label="Trạng thái" required value={answer(draft.active)} options={statuses} disabled={saving} onChange={value=>set({active:value==="yes"})}/>
    </div>
    <div className={css.thirds}>
     <FormField className={css.field} label={<FieldLabel text="Tối đa" hint={hints.maximum}/>}><FormInput type="number" min={1} max={999999} step={1} aria-label="Tối đa" placeholder="1" value={draft.maximum??""} disabled={saving} onChange={event=>set({maximum:event.target.value?Number(event.target.value):null})}/></FormField>
     <Choice label="Đơn vị" value={draft.period} options={units} disabled={saving} onChange={value=>set({period:value==="month"?"month":"week"})}/>
     <Choice label="Yêu cầu chốt" required hint={hints.punches} value={answer(draft.requiredPunches)} options={yesNo} disabled={saving} onChange={value=>set({requiredPunches:value==="yes"})}/>
    </div>
    <div className={css.scopeRow}>
     <Targets label="Phòng ban áp dụng" hint={hints.departments} placeholder="Chọn phòng ban" options={catalogs.departments} value={draft.departmentIds} disabled={saving} onChange={departmentIds=>set({departmentIds})}/>
     <Targets label="Vị trí áp dụng" hint={hints.positions} placeholder="Chọn vị trí" options={catalogs.positions} value={draft.positionIds} disabled={saving} onChange={positionIds=>set({positionIds})}/>
    </div>
    <Targets label="Người áp dụng" hint={hints.accounts} placeholder="Chọn người dùng" searchIcon options={catalogs.accounts} value={draft.accountIds} disabled={saving} onChange={accountIds=>set({accountIds})}/>
    <div className={css.notes}><span>Mô tả</span><RichNoteField label="Nhập mô tả" value={draft.description} onChange={description=>set({description})} maxLength={20000} disabled={saving}/></div>
    <div className={css.breaks} role="group" aria-label="Thời gian nghỉ">
     <p>Thời gian nghỉ<FieldHint label="Thời gian nghỉ" text={hints.breaks}/></p>
     {breaks.map((row,index)=><div key={row.key}>
      {([["fromTime","Nghỉ từ"],["toTime","Nghỉ đến"]] as const).map(([field,label])=><div key={field}><span>{label}</span><FormTimePicker ariaLabel={`${label}, khoảng ${index+1}`} value={row[field]} onValueChange={value=>setBreaks(rows=>rows.map(other=>other.key===row.key?{...other,[field]:value}:other))}/></div>)}
      <button type="button" className="icon-button" aria-label={`Bỏ khoảng nghỉ ${index+1}`} disabled={saving} onClick={()=>setBreaks(rows=>rows.filter(other=>other.key!==row.key))}><X size={18}/></button>
     </div>)}
     <button type="button" className={css.addBreak} aria-label="Thêm thời gian nghỉ" disabled={saving||breaks.length>=100} onClick={()=>{const key=nextKey.current++;setBreaks(rows=>[...rows,{key,fromTime:"",toTime:""}]);}}><Plus size={14}/></button>
    </div>
    {error&&<p className={css.error} role="alert">{error}</p>}
   </div>
   <footer className="account-dialog-actions"><button type="button" className="secondary-button" onClick={close} disabled={saving}>HỦY BỎ</button><button className="primary-button" disabled={saving||draft.description.length>20000}>{saving?"ĐANG LƯU…":"CẬP NHẬT"}</button></footer>
  </form>
 </ModalDialog>,document.body);
}

const columns:[string,(row:OvertimeReason,catalogs:OvertimeReasonCatalog["catalogs"])=>ReactNode][]=[
 ["Trạng thái",row=><span className={row.active?css.active:css.inactive}>{row.active?"Hoạt động":"Không hoạt động"}</span>],
 ["Lý do",row=>row.name],
 ["Số lượng đơn tối đa",row=>`${row.maximum?row.maximum+" ":""}Lần / ${row.period==="month"?"Tháng":"Tuần"}`],
 ["Yêu cầu chốt",row=>row.requiredPunches?"Có":"Không"],
 ["Thời gian nghỉ",row=>row.breaks.map(({fromTime,toTime})=>`${fromTime} - ${toTime}`).join(", ")||"--"],
 ["Mô tả",row=>row.description?<div className={css.description} dangerouslySetInnerHTML={{__html:row.description}}/>:"--"],
 ["Phòng ban áp dụng",(row,catalogs)=>namesOf(row.departmentIds,catalogs.departments)],
 ["Vị trí áp dụng",(row,catalogs)=>namesOf(row.positionIds,catalogs.positions)],
 ["Người áp dụng",(row,catalogs)=>namesOf(row.accountIds,catalogs.accounts)],
 ["Người tạo",row=>person(row.creatorName)],
 ["Ngày tạo",row=>reasonDate.format(new Date(row.createdAt))],
 ["Người cập nhật",row=>person(row.updaterName)],
 ["Ngày cập nhật",row=>row.updaterName?reasonDate.format(new Date(row.updatedAt)):"--"]
];

// LV-34: overtime reasons in the same catalogue frame as the other request reasons.
export function OvertimeReasonsBoard({initial,initialError,search}:{initial:OvertimeReasonCatalog|null;initialError:string;search:string}){
 const [data,setData]=useState(initial),[error,setError]=useState(initialError),[notice,setNotice]=useState("");
 const [editing,setEditing]=useState<{item?:OvertimeReason;copy?:OvertimeReason}>(),[history,setHistory]=useState<OvertimeReason|null>(null),[deleting,setDeleting]=useState<OvertimeReason|null>(null);
 const [selected,setSelected]=useState<Set<string>>(new Set()),[loading,startLoading]=useTransition(),menu=usePayrollRowMenu<OvertimeReason>(),deleteDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const element=deleteDialog.current;if(deleting)element?.showModal();return()=>element?.close();},[deleting]);
 const reload=async()=>{const result=await getOvertimeReasonCatalogAction();if(!result.ok){setError(result.error);return;}setData(result.data);setError("");};
 const query=search.trim().toLocaleLowerCase("vi");
 const rows=(data?.items??[]).filter(row=>!query||row.name.toLocaleLowerCase("vi").includes(query));
 const count=rows.filter(row=>selected.has(row.id)).length;
 const toggle=(id:string,checked:boolean)=>setSelected(previous=>{const next=new Set(previous);if(checked)next.add(id);else next.delete(id);return next;});
 const pick=(action:(row:OvertimeReason)=>void)=>()=>{action(menu.menu!.row);menu.close();};
 return <section className={css.panel} aria-label="Lý do làm thêm" aria-busy={loading}>
  <header className={css.toolbar}><RequestReasonTabs active="overtime" absence/><ToolbarMenu><button type="button" className="text-button" disabled={!data} onClick={()=>setEditing({})}><Plus size={16}/>Tạo mới</button></ToolbarMenu></header>
  {error&&<p role="alert" className={css.error}>{error}<button type="button" className="text-button" disabled={loading} onClick={()=>startLoading(reload)}>Thử lại</button></p>}
  {notice&&<p className="export-status" role="status">{notice}<button type="button" aria-label="Đóng thông báo" onClick={()=>setNotice("")}><X size={14}/></button></p>}
  <div className={css.tableWrap} tabIndex={0} aria-label="Bảng lý do làm thêm, cuộn ngang để xem đủ cột"><table className={`${css.table} ${css.singleLine}`}>
   <thead><tr><th><input type="checkbox" aria-label="Chọn tất cả lý do trên trang" checked={!!rows.length&&count===rows.length} ref={element=>{if(element)element.indeterminate=count>0&&count<rows.length;}} onChange={event=>setSelected(new Set(event.target.checked?rows.map(row=>row.id):[]))}/></th>{columns.map(([label])=><th key={label}>{label}</th>)}</tr></thead>
   <tbody>{rows.map(row=><tr key={row.id} onClick={tapRow(()=>setEditing({item:row}))} onDoubleClick={()=>setEditing({item:row})} onContextMenu={event=>{if(!loading)menu.open(event,row,true);}}>
    <td><input type="checkbox" aria-label={`Chọn ${row.name}`} checked={selected.has(row.id)} onChange={event=>toggle(row.id,event.target.checked)}/></td>{columns.map(([label,cell])=><td key={label}>{data&&cell(row,data.catalogs)}</td>)}
   </tr>)}{!rows.length&&<tr><td colSpan={columns.length+1}>{error?"Không tải được danh mục.":"Không tìm thấy kết quả nào"}</td></tr>}</tbody>
  </table></div>
  <footer className={css.count}>Hiển thị {rows.length?`1 - ${rows.length}`:"0"} / {rows.length} bản ghi</footer>
  <PayrollRowMenu controller={menu} label="Thao tác lý do làm thêm">{menu.menu&&<><button type="button" onClick={pick(item=>setEditing({item}))}><PencilSimple size={16}/>Sửa</button><button type="button" onClick={pick(setDeleting)}><Trash size={16}/>Xóa</button><button type="button" onClick={pick(copy=>setEditing({copy}))}><Copy size={16}/>Nhân bản</button><button type="button" onClick={pick(setHistory)}><Clock size={16}/>Lịch sử hoạt động</button></>}</PayrollRowMenu>
  {data&&editing&&<OvertimeReasonEditor {...editing} catalogs={data.catalogs} onClose={()=>setEditing(undefined)} onSaved={()=>{setEditing(undefined);setNotice("Cập nhật thành công.");startLoading(reload);}}/>}
  {history&&<EmploymentReasonHistoryDialog load={getOvertimeReasonHistoryAction} item={history} onClose={()=>setHistory(null)}/>}
  {deleting&&createPortal(<ModalDialog ref={deleteDialog} title="Xác nhận" className={css.deleteDialog} aria-describedby="overtime-reason-delete-message" onCloseRequest={()=>{if(!loading)setDeleting(null);}} onCancel={event=>{event.preventDefault();if(!loading)setDeleting(null);}}>
   <form onSubmit={event=>{event.preventDefault();startLoading(async()=>{
    const result=await deleteOvertimeReasonAction(deleting.id,deleting.version);
    setDeleting(null);await reload();
    if(!result.ok){setError(result.error);return;}
    toggle(deleting.id,false);setNotice("Xóa thành công.");
   });}}>
    <p id="overtime-reason-delete-message">Bạn có chắc muốn xóa bản ghi này</p>
    <div><button className="primary-button" disabled={loading}>{loading?"Đang xóa…":"Đồng ý"}</button><button type="button" className="secondary-button" autoFocus disabled={loading} onClick={()=>setDeleting(null)}>Hủy bỏ</button></div>
   </form>
  </ModalDialog>,document.body)}
 </section>;
}
