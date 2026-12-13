"use client";
import {useEffect,useRef,useState,useTransition} from "react";
import {createPortal} from "react-dom";
import Link from "next/link";
import {FormField,FormInput,ModalDialog} from "@/components/ui/primitives";
import {FormSelect} from "@/components/ui/form-controls";
import {RichNoteField} from "@/components/ui/rich-note-field";
import {TemplatePicker} from "@/components/attendance/template-picker";
import {PayrollRowMenu,usePayrollRowMenu} from "@/components/payroll/payroll-row-menu";
import {Clock,Copy,PencilSimple,Plus,Trash,X} from "@/lib/icons";
import {deleteEmploymentReasonAction,getEmploymentReasonCatalogAction,saveEmploymentReasonAction,type EmploymentReason,type EmploymentReasonCatalog,type EmploymentReasonInput} from "@/lib/employment-reason-actions";
import {EmploymentReasonHistoryDialog} from "./employment-reason-history";
import {deleteAbsenceReasonAction,getAbsenceCatalogAction,saveAbsenceReasonAction,type AbsenceReasonInput} from "@/lib/request-actions";
import css from "./employment-reasons.module.css";

type CatalogRow=EmploymentReason & Partial<AbsenceReasonInput>;
const periodLabels={week:"Lần/Tuần",month:"Lần/Tháng",year:"Lần/Năm"};
const yesNo=[{value:"no",label:"Không"},{value:"yes",label:"Có"}];
type EditorProps={absence:boolean;copy?:CatalogRow;item?:CatalogRow;catalogs:EmploymentReasonCatalog["catalogs"];onClose:()=>void;onSaved:()=>void};
function ReasonEditor({item,copy,absence,catalogs,onClose,onSaved}:EditorProps){
 const source=item??copy;
 const label=absence?"Lý do đơn vắng mặt":"Lý do thôi việc";
 const [maximum,setMaximum]=useState(source?.maximum??null);
 const [period,setPeriod]=useState<AbsenceReasonInput["period"]>(source?.period??"week");
 const [paid,setPaid]=useState(source?.paid??false),[punch,setPunch]=useState(source?.requiredPunches??true);
 const dialog=useRef<HTMLDialogElement>(null),[draft,setDraft]=useState<EmploymentReasonInput>({name:item?.name??"",active:source?.active??true,description:source?.description??"",departmentIds:source?.departmentIds??[],positionIds:source?.positionIds??[],accountIds:source?.accountIds??[]}),[error,setError]=useState(""),[saving,startSaving]=useTransition();
 useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);
 const close=()=>{if(!saving)onClose();};
 return createPortal(<ModalDialog ref={dialog} title={item?absence?"Sửa lý do đơn vắng mặt":"Sửa lý do đơn thôi việc":"Tạo mới"} className={css.dialog} onCloseRequest={close} onCancel={event=>{event.preventDefault();if(!dialog.current?.querySelector('[role="listbox"],[role="dialog"]'))close();}}>
  <form onSubmit={event=>{event.preventDefault();setError("");startSaving(async()=>{const result=absence?await saveAbsenceReasonAction({...draft,maximum,period,paid,requiredPunches:punch},item?.id,item?.version):await saveEmploymentReasonAction(draft,item?.id,item?.version);if(!result.ok){setError(result.error);return;}onSaved();});}}>
   <div className={css.fields}>
    <div className={absence?css.fieldsName:css.topRow}>
     <FormField className={css.field} label={<>{label} <b>*</b></>}><FormInput aria-label={label} placeholder="Nhập lý do" required maxLength={200} value={draft.name} disabled={saving} onChange={event=>setDraft({...draft,name:event.target.value})}/></FormField>
     {absence&&<>
      <div className={css.scopeRow}>
       <FormField className={css.field} label="Tối đa"><FormInput type="number" min={1} max={999999} step={1} aria-label="Tối đa" placeholder="Tối đa" value={maximum??""} onChange={event=>setMaximum(event.target.value?Number(event.target.value):null)} disabled={saving}/></FormField>
       <FormField className={css.field} label="Đơn vị"><FormSelect floating ariaLabel="Đơn vị" menuLabel="Đơn vị" placeholder="Đơn vị" options={Object.entries(periodLabels).map(([value,label])=>({value,label}))} value={period} onValueChange={value=>setPeriod(value as typeof period)} disabled={saving}/></FormField>
      </div>
      <div className={css.scopeRow}>
       {(["Yêu cầu chốt","Tính công"] as const).map((name,index)=><FormField key={name} className={css.field} label={<>{name} <b>*</b></>}><FormSelect floating ariaLabel={name} menuLabel={name} placeholder={name} options={yesNo} value={(index?paid:punch)?"yes":"no"} onValueChange={value=>(index?setPaid:setPunch)(value==="yes")} disabled={saving}/></FormField>)}
      </div>
     </>}
     <FormField className={`${css.field} ${css.selected}`} label={<>Trạng thái <b>*</b></>}><FormSelect floating menuLabel="Trạng thái" placeholder="Trạng thái" ariaLabel={absence?"Trạng thái lý do vắng mặt":"Trạng thái lý do thôi việc"} value={draft.active?"active":"inactive"} options={[{value:"inactive",label:"Không hoạt động"},{value:"active",label:"Hoạt động"}]} onValueChange={value=>setDraft({...draft,active:value==="active"})} disabled={saving}/></FormField>
    </div>
    <div className={css.scopeRow}>
     {([['departmentIds','Phòng ban áp dụng','Chọn phòng ban','departments'],['positionIds','Vị trí áp dụng','Chọn vị trí','positions']] as const).map(([key,label,placeholder,catalog])=><div key={key} className={`${css.pickerField} ${draft[key].length?css.selected:""}`}><span>{label}</span><TemplatePicker label={label} placeholder={placeholder} multiple options={catalogs[catalog].map(row=>({value:row.id,label:row.name}))} value={draft[key]} onChange={ids=>setDraft({...draft,[key]:ids})} disabled={saving}/></div>)}
    </div>
    <div className={`${css.pickerField} ${draft.accountIds.length?css.selected:""}`}><span>Người áp dụng</span><TemplatePicker label="Người áp dụng" placeholder="Chọn người dùng" searchIcon multiple options={catalogs.accounts.map(row=>({value:row.id,label:row.name}))} value={draft.accountIds} onChange={accountIds=>setDraft({...draft,accountIds})} disabled={saving}/></div>
    <div className={css.notes}><span>Mô tả</span><RichNoteField label="Nhập mô tả" value={draft.description} onChange={description=>setDraft({...draft,description})} maxLength={20000} disabled={saving}/></div>
    {error&&<p className={css.error} role="alert">{error}</p>}
   </div>
   <footer className="account-dialog-actions"><button type="button" className="secondary-button" onClick={close} disabled={saving}>HỦY BỎ</button><button className="primary-button" disabled={saving||draft.description.length>20000}>{saving?"ĐANG LƯU…":"CẬP NHẬT"}</button></footer>
  </form>
 </ModalDialog>,document.body);
}
const date=new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",day:"2-digit",month:"2-digit",year:"numeric"});

export function EmploymentReasonsBoard({initial,initialError,search,absence=false,canManageAbsence=false}:{absence?:boolean;canManageAbsence?:boolean;initial:EmploymentReasonCatalog|null;initialError:string;search:string}){
 const [history,setHistory]=useState<EmploymentReason|null>(null),[deleting,setDeleting]=useState<EmploymentReason|null>(null),deleteDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const element=deleteDialog.current;if(deleting)element?.showModal();return()=>element?.close();},[deleting]);
 const [data,setData]=useState(initial),[error,setError]=useState(initialError),[notice,setNotice]=useState(""),[editing,setEditing]=useState<{item?:CatalogRow;copy?:CatalogRow}>(),[selected,setSelected]=useState<Set<string>>(new Set()),[loading,startLoading]=useTransition(),menu=usePayrollRowMenu<EmploymentReason>();
 const reload=async()=>{const result=absence?await getAbsenceCatalogAction():await getEmploymentReasonCatalogAction();if(!result.ok){setError(result.error);return;}setData(result.data);setError("");};
 const rows:CatalogRow[]=data?.items.filter(row=>!search||row.name.toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi")))??[];
 const labels=(ids:string[],catalog:{id:string;name:string}[])=>ids.map(id=>catalog.find(row=>row.id===id)?.name??"--").join(", ")||"--";
 const selectedCount=rows.filter(row=>selected.has(row.id)).length;
 return <section className={css.panel} aria-label={absence?"Lý do vắng mặt":"Lý do đơn thôi việc"} aria-busy={loading}>
  <header className={css.toolbar}><nav aria-label="Danh mục đơn từ"><Link href="/user/requests/settings/leave-types">Lý do xin nghỉ</Link>{(canManageAbsence||absence)&&<Link href="/user/requests/settings/absence-reasons" className={absence?css.current:undefined} aria-current={absence?"page":undefined}>Lý do vắng mặt</Link>}<Link href="/user/requests/settings/employment-reasons" className={absence?undefined:css.current} aria-current={absence?undefined:"page"}>Lý do đơn thôi việc</Link></nav>{data?.canManage&&<button type="button" className="text-button" onClick={()=>setEditing({})}><Plus size={16}/>Tạo mới</button>}</header>
  {error&&<p role="alert" className={css.error}>{error}<button type="button" className="text-button" disabled={loading} onClick={()=>startLoading(reload)}>Thử lại</button></p>}
  {notice&&<p className="export-status" role="status">{notice}<button type="button" aria-label="Đóng thông báo" onClick={()=>setNotice("")}><X size={14}/></button></p>}
  <div className={css.tableWrap} tabIndex={0} aria-label={absence?"Bảng lý do vắng mặt":"Bảng lý do thôi việc, cuộn ngang để xem đủ cột"}><table className={css.table}><thead><tr><th><input type="checkbox" aria-label="Chọn tất cả lý do trên trang" checked={!!rows.length&&selectedCount===rows.length} ref={element=>{if(element)element.indeterminate=selectedCount>0&&selectedCount<rows.length;}} onChange={event=>setSelected(new Set(event.target.checked?rows.map(row=>row.id):[]))}/></th>{['Trạng thái','Lý do',...(absence?['Số lượng đơn tối đa','Yêu cầu chốt','Tính công']:[]),'Mô tả','Phòng ban áp dụng','Vị trí áp dụng','Người áp dụng','Người tạo','Ngày tạo','Người cập nhật','Ngày cập nhật'].map(label=><th key={label}>{label}</th>)}</tr></thead>
   <tbody>{data&&rows.map(row=><tr key={row.id} onDoubleClick={()=>{if(data.canManage)setEditing({item:row});}} onContextMenu={event=>{if(data.canManage&&!loading)menu.open(event,row,true);}}>
    <td><input type="checkbox" aria-label={`Chọn ${row.name}`} checked={selected.has(row.id)} onChange={event=>{const checked=event.target.checked;setSelected(previous=>{const next=new Set(previous);if(checked)next.add(row.id);else next.delete(row.id);return next;});}}/></td>
    <td><span className={row.active?css.active:css.inactive}>{row.active?"Hoạt động":"Không hoạt động"}</span></td><td>{row.name}</td>{absence&&<><td>{row.period?((row.maximum?row.maximum+" ":"")+periodLabels[row.period].replace("/"," / ")):"--"}</td><td>{row.requiredPunches?"Có":"Không"}</td><td>{row.paid?"Có":"Không"}</td></>}<td>{row.description?<div className={css.description} dangerouslySetInnerHTML={{__html:row.description}}/>:"--"}</td><td>{labels(row.departmentIds,data.catalogs.departments)}</td><td>{labels(row.positionIds,data.catalogs.positions)}</td><td>{labels(row.accountIds,data.catalogs.accounts)}</td>
    <td><span className={css.creator} title={row.creatorName??"--"}>{row.creatorName?.split(/\s+/).slice(-2).map(part=>part[0]).join("")??"--"}</span></td><td>{date.format(new Date(row.createdAt))}</td><td><span className={css.creator} title={row.updaterName??"--"}>{row.updaterName?.split(/\s+/).slice(-2).map(part=>part[0]).join("")??"--"}</span></td><td>{row.updaterName?date.format(new Date(row.updatedAt)):"--"}</td>
   </tr>)}{!rows.length&&<tr><td colSpan={absence?14:11}>{error?"Không tải được danh mục.":"Không tìm thấy kết quả nào"}</td></tr>}</tbody></table></div>
  <footer className={css.count}>Hiển thị {rows.length?`1 - ${rows.length}`:"0"} / {rows.length} bản ghi</footer>
  <PayrollRowMenu controller={menu} label={absence?"Thao tác lý do vắng mặt":"Thao tác lý do thôi việc"}>{menu.menu&&<><button type="button" onClick={()=>{setEditing({item:menu.menu!.row});menu.close();}}><PencilSimple size={16}/>Sửa</button><button type="button" onClick={()=>{setDeleting(menu.menu!.row);menu.close();}}><Trash size={16}/>Xóa</button><button type="button" onClick={()=>{setEditing(absence?{copy:menu.menu!.row}:{});menu.close();}}><Copy size={16}/>Nhân bản</button><button type="button" onClick={()=>{setHistory(menu.menu!.row);menu.close();}}><Clock size={16}/>Lịch sử hoạt động</button></>}</PayrollRowMenu>
  {data&&editing!==undefined&&<ReasonEditor absence={absence} {...editing} catalogs={data.catalogs} onClose={()=>setEditing(undefined)} onSaved={()=>{setEditing(undefined);setNotice("Cập nhật thành công.");startLoading(reload);}}/>}
  {history&&<EmploymentReasonHistoryDialog absence={absence} item={history} onClose={()=>setHistory(null)}/>}
  {deleting&&createPortal(<ModalDialog ref={deleteDialog} title="Xác nhận" className={css.deleteDialog} aria-describedby="employment-reason-delete-message" onCloseRequest={()=>{if(!loading)setDeleting(null);}} onCancel={event=>{event.preventDefault();if(!loading)setDeleting(null);}}>
   <form onSubmit={event=>{event.preventDefault();startLoading(async()=>{
    const result=await (absence?deleteAbsenceReasonAction:deleteEmploymentReasonAction)(deleting.id,deleting.version);
    setDeleting(null);await reload();
    if(!result.ok){setError(result.error);return;}
    setSelected(previous=>{const next=new Set(previous);next.delete(deleting.id);return next;});setNotice("Xóa thành công.");
   });}}>
    <p id="employment-reason-delete-message">Bạn có chắc muốn xóa bản ghi này</p>
    <div><button className="primary-button" disabled={loading}>{loading?"Đang xóa…":"Đồng ý"}</button><button type="button" className="secondary-button" autoFocus disabled={loading} onClick={()=>setDeleting(null)}>Hủy bỏ</button></div>
   </form>
  </ModalDialog>,document.body)}
 </section>;
}
