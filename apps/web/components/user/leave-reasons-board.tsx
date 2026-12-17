"use client";
import {useEffect,useRef,useState,useTransition,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {FormField,FormInput,ModalDialog} from "@/components/ui/primitives";
import {FieldHint} from "@/components/ui/field-hint";
import {FormSelect} from "@/components/ui/form-controls";
import {RichNoteField} from "@/components/ui/rich-note-field";
import {TemplatePicker} from "@/components/attendance/template-picker";
import {PayrollRowMenu,usePayrollRowMenu} from "@/components/payroll/payroll-row-menu";
import {Clock,Copy,PencilSimple,Plus,Trash,X} from "@/lib/icons";
import {deleteLeaveTypeAction,getLeaveReasonCatalogAction,getLeaveTypeHistoryAction,saveLeaveTypeAction,type LeaveTypeInput} from "@/lib/request-actions";
import {leaveLimitText,MIN_UNIT_LABEL,type LeaveReason,type LeaveReasonCatalog,type LeaveType} from "@/lib/request-format";
import {EmploymentReasonHistoryDialog} from "./employment-reason-history";
import {RequestReasonTabs} from "./request-reason-tabs";
import css from "./employment-reasons.module.css";

type Option={value:string;label:string};
type Catalogs=LeaveReasonCatalog["catalogs"];
const yesNo:Option[]=[{value:"yes",label:"Có"},{value:"no",label:"Không"}];
const statuses:Option[]=[{value:"active",label:"Hoạt động"},{value:"archived",label:"Không hoạt động"}];
const demands:Option[]=[{value:"no",label:"Không bắt buộc"},{value:"yes",label:"Bắt buộc"}];
const probation:Option[]=[{value:"yes",label:"Được dùng"},{value:"no",label:"Chưa được dùng"}];
const genders:Option[]=[{value:"all",label:"Tất cả"},{value:"female",label:"Nữ"},{value:"male",label:"Nam"}];
const units:Option[]=Object.entries(MIN_UNIT_LABEL).map(([value,label])=>({value,label}));
const periods=[["maxDaysWeek","Tối đa/Tuần"],["maxDaysMonth","Tối đa/Tháng"],["maxDaysQuarter","Tối đa/Quý"],["maxDaysYear","Tối đa/Năm"]] as const;
const scopes=[
 ["departmentIds","Phòng ban áp dụng","Chọn phòng ban","departments","Nếu không chọn phòng ban thì sẽ áp dụng toàn bộ"],
 ["positionIds","Vị trí áp dụng","Chọn vị trí","positions","Nếu không chọn vị trí thì sẽ áp dụng toàn bộ"]
] as const;
// The same explanations 1Office gives next to each field.
const hints={
 minDaysBefore:"Số ngày tối thiểu đơn phải được tạo trước ngày bắt đầu nghỉ. Để trống nếu không giới hạn",
 paid:"Nếu lý do bạn chọn Có tính công thì khoảng thời gian xin nghỉ sẽ được tính vào công làm việc",
 maximum:"Số ngày nghỉ tối đa trong kỳ, để trống nếu không giới hạn. Cài nhiều kỳ thì đơn phải thỏa tất cả",
 accounts:"Người trong danh sách luôn được dùng lý do này, kể cả khi không thuộc phòng ban/vị trí áp dụng. Nếu chỉ chọn người thì lý do chỉ dành cho những người đó",
 document:"Chọn Bắt buộc để yêu cầu người tạo đơn phải đính kèm file khi sử dụng lý do này",
 annual:"Chọn Bắt buộc để chỉ cho phép tạo đơn với lý do này khi nhân sự đã sử dụng hết số dư phép năm (Ví dụ: Nghỉ không lương)",
 threshold:"Chỉ áp dụng khi Dùng hết phép năm trước là Bắt buộc. Nhân sự còn phép năm dưới số ngày này vẫn được tạo đơn (ví dụ: công ty chỉ cho nghỉ tối thiểu nửa ngày thì nhập 0.5). Để trống hoặc 0: còn phép là chặn"
};
const labelOf=(options:Option[],value:string)=>options.find(option=>option.value===value)?.label??"--";
const answer=(value:boolean)=>value?"yes":"no";
const textOf=(value:string|number|null|undefined)=>value===null||value===undefined?"":String(Number(value));
const numberOf=(value:string)=>value===""?null:Number(value);
const date=new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",day:"2-digit",month:"2-digit",year:"numeric"});
// A type created before signs existed shows its code until HR sets one.
const symbolOf=(type:LeaveType)=>type.symbol??type.code.toUpperCase();

function FieldLabel({text,required,hint}:{text:string;required?:boolean;hint?:string}){
 return <>{text}{required&&<> <b>*</b></>}{hint&&<FieldHint label={text} text={hint}/>}</>;
}

function Choice({label,required,hint,value,options,disabled,onChange}:{label:string;required?:boolean;hint?:string;value:string;options:Option[];disabled:boolean;onChange:(value:string)=>void}){
 return <FormField className={css.field} label={<FieldLabel text={label} required={required} hint={hint}/>}><FormSelect floating ariaLabel={label} menuLabel={label} placeholder={label} options={options} value={value} onValueChange={onChange} disabled={disabled}/></FormField>;
}

function Days({label,hint,value,min=0.01,max=366,step="any",placeholder="Ngày",disabled,onChange}:{label:string;hint?:string;value:string;min?:number;max?:number;step?:number|"any";placeholder?:string;disabled:boolean;onChange:(value:string)=>void}){
 return <FormField className={css.field} label={<FieldLabel text={label} hint={hint}/>}><FormInput type="number" min={min} max={max} step={step} aria-label={`${label} (ngày)`} placeholder={placeholder} value={value} disabled={disabled} onChange={event=>onChange(event.target.value)}/></FormField>;
}

function Targets({label,hint,placeholder,options,value,disabled,searchIcon,onChange}:{label:string;hint:string;placeholder:string;options:{id:string;name:string}[];value:string[];disabled:boolean;searchIcon?:boolean;onChange:(ids:string[])=>void}){
 return <div className={`${css.pickerField} ${value.length?css.selected:css.hinted}`}><span>{!!value.length&&label}<FieldHint label={label} text={hint}/></span><TemplatePicker label={label} placeholder={value.length?placeholder:label} searchIcon={searchIcon} multiple options={options.map(row=>({value:row.id,label:row.name}))} value={value} onChange={onChange} disabled={disabled}/></div>;
}

function LeaveReasonEditor({item,copy,catalogs,onClose,onSaved}:{item?:LeaveReason;copy?:LeaveReason;catalogs:Catalogs;onClose:()=>void;onSaved:()=>void}){
 const source=item??copy,dialog=useRef<HTMLDialogElement>(null);
 const [draft,setDraft]=useState({
  name:item?.name??"",symbol:item?symbolOf(item):"",paid:source?.paid??false,status:source?.status??"active" as LeaveType["status"],
  requiresDocument:source?.requiresDocument??false,deductsBalance:source?.deductsBalance??false,minUnit:source?.minUnit??"half_day" as LeaveType["minUnit"],
  gender:source?.gender??"all" as LeaveType["gender"],allowDuringProbation:source?.allowDuringProbation??true,requireAnnualUsed:source?.requireAnnualUsed??false,
  departmentIds:source?.departmentIds??[],positionIds:source?.positionIds??[],accountIds:source?.accountIds??[],description:source?.description??""
 });
 // Kept as typed until saving, so a half-typed number is not rewritten.
 const [numbers,setNumbers]=useState({
  minDaysBefore:textOf(source?.minDaysBefore),maxDaysWeek:textOf(source?.maxDaysWeek),maxDaysMonth:textOf(source?.maxDaysMonth),maxDaysQuarter:textOf(source?.maxDaysQuarter),
  maxDaysYear:textOf(source?.maxDaysYear),maxDaysPerRequest:textOf(source?.maxDaysPerRequest),annualUsedThreshold:textOf(source?.annualUsedThreshold),sortOrder:textOf(source?.sortOrder)
 });
 const [error,setError]=useState(""),[saving,startSaving]=useTransition();
 const set=(patch:Partial<typeof draft>)=>setDraft(current=>({...current,...patch}));
 const type=(key:keyof typeof numbers)=>(value:string)=>setNumbers(current=>({...current,[key]:value}));
 useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);
 const close=()=>{if(!saving)onClose();};
 const save=()=>{
  // A new type is created active, so a hidden one needs a second step.
  const {status,...creation}=draft;
  const input:LeaveTypeInput={
   ...(item?draft:creation),name:draft.name.trim(),symbol:draft.symbol.trim(),sortOrder:numberOf(numbers.sortOrder)??0,minDaysBefore:numberOf(numbers.minDaysBefore),
   maxDaysWeek:numberOf(numbers.maxDaysWeek),maxDaysMonth:numberOf(numbers.maxDaysMonth),maxDaysQuarter:numberOf(numbers.maxDaysQuarter),maxDaysYear:numberOf(numbers.maxDaysYear),
   maxDaysPerRequest:numberOf(numbers.maxDaysPerRequest),annualUsedThreshold:numberOf(numbers.annualUsedThreshold)
  };
  setError("");
  startSaving(async()=>{
   const result=await saveLeaveTypeAction(item?.id??null,input);
   if(!result.ok){setError(result.error);return;}
   if(!item&&status==="archived")await saveLeaveTypeAction(result.data.id,{status});
   onSaved();
  });
 };
 return createPortal(<ModalDialog ref={dialog} title={item?"Sửa lý do xin nghỉ":"Tạo mới"} className={css.dialog} onCloseRequest={close} onCancel={event=>{event.preventDefault();if(!dialog.current?.querySelector('[role="listbox"],[role="dialog"]'))close();}}>
  <form onSubmit={event=>{event.preventDefault();save();}}>
   <div className={css.fields}>
    <p className={css.systemNote}>Hệ thống đã có những lý do nghỉ theo luật hoặc đặc biệt. Đây là những lý do người dùng không thể xóa được.</p>
    <div className={css.nameRow}>
     <FormField className={css.field} label={<FieldLabel text="Lý do xin nghỉ" required/>}><FormInput aria-label="Lý do xin nghỉ" placeholder="Nhập lý do xin nghỉ" required minLength={2} maxLength={120} value={draft.name} disabled={saving} onChange={event=>set({name:event.target.value})}/></FormField>
     <FormField className={css.field} label={<FieldLabel text="Ký hiệu" required/>}><FormInput aria-label="Ký hiệu" placeholder="NB" required maxLength={20} value={draft.symbol} disabled={saving} onChange={event=>set({symbol:event.target.value})}/></FormField>
    </div>
    <div className={css.thirds}>
     <Days label="Được tạo trước" hint={hints.minDaysBefore} min={0} max={365} step={1} value={numbers.minDaysBefore} disabled={saving} onChange={type("minDaysBefore")}/>
     <Choice label="Tính công" required hint={hints.paid} value={answer(draft.paid)} options={yesNo} disabled={saving} onChange={value=>set({paid:value==="yes"})}/>
     <Choice label="Trạng thái" required value={draft.status} options={statuses} disabled={saving} onChange={value=>set({status:value as LeaveType["status"]})}/>
    </div>
    <div className={css.quarters}>{periods.map(([key,label])=><Days key={key} label={label} hint={hints.maximum} value={numbers[key]} disabled={saving} onChange={type(key)}/>)}</div>
    <div className={css.scopeRow}>{scopes.map(([key,label,placeholder,catalog,hint])=><Targets key={key} label={label} hint={hint} placeholder={placeholder} options={catalogs[catalog]} value={draft[key]} disabled={saving} onChange={ids=>set({[key]:ids})}/>)}</div>
    <Targets label="Người áp dụng" hint={hints.accounts} placeholder="Chọn người dùng" searchIcon options={catalogs.accounts} value={draft.accountIds} disabled={saving} onChange={accountIds=>set({accountIds})}/>
    <div className={css.orderRow}>
     <FormField className={css.field} label="Thứ tự"><FormInput type="number" min={0} step={1} aria-label="Thứ tự" placeholder="Thứ tự" value={numbers.sortOrder} disabled={saving} onChange={event=>type("sortOrder")(event.target.value)}/></FormField>
     <Choice label="Đính kèm file" hint={hints.document} value={answer(draft.requiresDocument)} options={demands} disabled={saving} onChange={value=>set({requiresDocument:value==="yes"})}/>
    </div>
    <div className={css.scopeRow}>
     <Choice label="Dùng hết phép năm trước" hint={hints.annual} value={answer(draft.requireAnnualUsed)} options={demands} disabled={saving} onChange={value=>set({requireAnnualUsed:value==="yes"})}/>
     <Days label="Bỏ qua khi phép dư dưới (ngày)" hint={hints.threshold} min={0} placeholder="Ví dụ: 0.5" value={numbers.annualUsedThreshold} disabled={saving} onChange={type("annualUsedThreshold")}/>
    </div>
    <div className={css.notes}><span>Mô tả</span><RichNoteField label="Nhập mô tả" value={draft.description} onChange={description=>set({description})} maxLength={20000} disabled={saving}/></div>
    <div className={css.thirds}>
     <Days label="Tối đa/Đơn" min={0.5} max={365} value={numbers.maxDaysPerRequest} disabled={saving} onChange={type("maxDaysPerRequest")}/>
     <Choice label="Trừ quỹ phép" value={answer(draft.deductsBalance)} options={yesNo} disabled={saving} onChange={value=>set({deductsBalance:value==="yes"})}/>
     <Choice label="Nghỉ tối thiểu" value={draft.minUnit} options={units} disabled={saving} onChange={value=>set({minUnit:value as LeaveType["minUnit"]})}/>
    </div>
    <div className={css.scopeRow}>
     <Choice label="Áp dụng cho" value={draft.gender} options={genders} disabled={saving} onChange={value=>set({gender:value as LeaveType["gender"]})}/>
     <Choice label="Khi thử việc" value={answer(draft.allowDuringProbation)} options={probation} disabled={saving} onChange={value=>set({allowDuringProbation:value==="yes"})}/>
    </div>
    {error&&<p className={css.error} role="alert">{error}</p>}
   </div>
   <footer className="account-dialog-actions"><button type="button" className="secondary-button" onClick={close} disabled={saving}>HỦY BỎ</button><button className="primary-button" disabled={saving||draft.description.length>20000}>{saving?"ĐANG LƯU…":"CẬP NHẬT"}</button></footer>
  </form>
 </ModalDialog>,document.body);
}

const namesOf=(ids:string[],rows:{id:string;name:string}[])=>ids.map(id=>rows.find(row=>row.id===id)?.name??"--").join(", ")||"--";
const person=(name:string|null)=>name?<span className={css.creator} title={name}>{name.split(/\s+/).slice(-2).map(part=>part[0]).join("")}</span>:"--";
const thresholdOf=(type:LeaveType)=>Number(type.annualUsedThreshold??0);
const columns:[string,(type:LeaveReason,catalogs:Catalogs)=>ReactNode][]=[
 ["Trạng thái",type=><span className={type.status==="active"?css.active:css.inactive}>{labelOf(statuses,type.status)}</span>],
 ["Lý do",type=>type.name],
 ["Tối đa",type=>leaveLimitText(type)??"Không giới hạn"],
 ["Số ngày tối thiểu tạo đơn xin nghỉ",type=>type.minDaysBefore?`Trước ${type.minDaysBefore} ngày`:"Không giới hạn"],
 ["Ký hiệu",symbolOf],
 ["Tính công",type=>type.paid?"Có":"Không"],
 ["Mô tả",type=>type.description?<div className={css.description} dangerouslySetInnerHTML={{__html:type.description}}/>:"--"],
 ["Phòng ban áp dụng",(type,catalogs)=>namesOf(type.departmentIds,catalogs.departments)],
 ["Vị trí áp dụng",(type,catalogs)=>namesOf(type.positionIds,catalogs.positions)],
 ["Người áp dụng",(type,catalogs)=>namesOf(type.accountIds,catalogs.accounts)],
 ["Người tạo",type=>person(type.creatorName)],
 ["Ngày tạo",type=>date.format(new Date(type.createdAt))],
 ["Người cập nhật",type=>person(type.updaterName)],
 ["Ngày cập nhật",type=>type.updaterName?date.format(new Date(type.updatedAt)):"--"],
 ["Thứ tự",type=>type.sortOrder],
 ["Đính kèm",type=>labelOf(demands,answer(type.requiresDocument))],
 ["Dùng hết phép năm trước",type=>labelOf(demands,answer(type.requireAnnualUsed))+(type.requireAnnualUsed&&thresholdOf(type)?` (bỏ qua khi dưới ${thresholdOf(type)} ngày)`:"")],
 ["Trừ quỹ phép",type=>type.deductsBalance?"Có":"Không"],
 ["Nghỉ tối thiểu",type=>MIN_UNIT_LABEL[type.minUnit]],
 ["Áp dụng cho",type=>labelOf(genders,type.gender)],
 ["Khi thử việc",type=>labelOf(probation,answer(type.allowDuringProbation))]
];

// LV-36: leave reasons in the same catalogue frame as the other request reasons.
export function LeaveReasonsBoard({initial,initialError,search,canManageAbsence,canManageEmployment}:{initial:LeaveReasonCatalog|null;initialError:string;search:string;canManageAbsence:boolean;canManageEmployment:boolean}){
 const [data,setData]=useState(initial),[error,setError]=useState(initialError),[notice,setNotice]=useState("");
 const [editing,setEditing]=useState<{item?:LeaveReason;copy?:LeaveReason}>(),[history,setHistory]=useState<LeaveReason|null>(null),[deleting,setDeleting]=useState<LeaveReason|null>(null);
 const [selected,setSelected]=useState<Set<string>>(new Set()),[loading,startLoading]=useTransition(),menu=usePayrollRowMenu<LeaveReason>(),deleteDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const element=deleteDialog.current;if(deleting)element?.showModal();return()=>element?.close();},[deleting]);
 const reload=async()=>{const result=await getLeaveReasonCatalogAction();if(!result.ok){setError(result.error);return;}setData(result.data);setError("");};
 const query=search.trim().toLocaleLowerCase("vi");
 const rows=(data?.items??[]).filter(type=>!query||[type.name,symbolOf(type)].some(text=>text.toLocaleLowerCase("vi").includes(query)));
 const count=rows.filter(row=>selected.has(row.id)).length;
 const toggle=(id:string,checked:boolean)=>setSelected(previous=>{const next=new Set(previous);if(checked)next.add(id);else next.delete(id);return next;});
 const pick=(action:(type:LeaveReason)=>void)=>()=>{action(menu.menu!.row);menu.close();};
 return <section className={css.panel} aria-label="Lý do xin nghỉ" aria-busy={loading}>
  <header className={css.toolbar}><RequestReasonTabs active="leave" absence={canManageAbsence} employment={canManageEmployment}/><button type="button" className="text-button" disabled={!data} onClick={()=>setEditing({})}><Plus size={16}/>Tạo mới</button></header>
  {error&&<p role="alert" className={css.error}>{error}<button type="button" className="text-button" disabled={loading} onClick={()=>startLoading(reload)}>Thử lại</button></p>}
  {notice&&<p className="export-status" role="status">{notice}<button type="button" aria-label="Đóng thông báo" onClick={()=>setNotice("")}><X size={14}/></button></p>}
  <div className={css.tableWrap} tabIndex={0} aria-label="Bảng lý do xin nghỉ, cuộn ngang để xem đủ cột"><table className={`${css.table} ${css.singleLine}`}>
   <thead><tr><th><input type="checkbox" aria-label="Chọn tất cả lý do trên trang" checked={!!rows.length&&count===rows.length} ref={element=>{if(element)element.indeterminate=count>0&&count<rows.length;}} onChange={event=>setSelected(new Set(event.target.checked?rows.map(row=>row.id):[]))}/></th>{columns.map(([label])=><th key={label}>{label}</th>)}</tr></thead>
   <tbody>{rows.map(row=><tr key={row.id} onDoubleClick={()=>setEditing({item:row})} onContextMenu={event=>{if(!loading)menu.open(event,row,true);}}>
    <td><input type="checkbox" aria-label={`Chọn ${row.name}`} checked={selected.has(row.id)} onChange={event=>toggle(row.id,event.target.checked)}/></td>{columns.map(([label,cell])=><td key={label}>{data&&cell(row,data.catalogs)}</td>)}
   </tr>)}{!rows.length&&<tr><td colSpan={columns.length+1}>{error?"Không tải được danh mục.":"Không tìm thấy kết quả nào"}</td></tr>}</tbody>
  </table></div>
  <footer className={css.count}>Hiển thị {rows.length?`1 - ${rows.length}`:"0"} / {rows.length} bản ghi</footer>
  <PayrollRowMenu controller={menu} label="Thao tác lý do xin nghỉ">{menu.menu&&<><button type="button" onClick={pick(item=>setEditing({item}))}><PencilSimple size={16}/>Sửa</button>{!menu.menu.row.system&&<button type="button" onClick={pick(setDeleting)}><Trash size={16}/>Xóa</button>}<button type="button" onClick={pick(copy=>setEditing({copy}))}><Copy size={16}/>Nhân bản</button><button type="button" onClick={pick(setHistory)}><Clock size={16}/>Lịch sử hoạt động</button></>}</PayrollRowMenu>
  {data&&editing&&<LeaveReasonEditor {...editing} catalogs={data.catalogs} onClose={()=>setEditing(undefined)} onSaved={()=>{setEditing(undefined);setNotice("Cập nhật thành công.");startLoading(reload);}}/>}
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
