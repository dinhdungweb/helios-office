"use client";
import { tapRow } from "@/lib/phone-tap";
import {useEffect,useRef,useState,useTransition,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {FormCheckbox} from "@/components/ui/form-controls";
import {FormField,FormInput,ModalDialog} from "@/components/ui/primitives";
import {PayrollRowMenu,usePayrollRowMenu} from "@/components/payroll/payroll-row-menu";
import {TemplateActionSubmenu} from "@/components/attendance/template-action-submenu";
import {Check,Clock,Copy,Export,PencilSimple,Plus,Trash,X} from "@/lib/icons";
import {deleteReceiptsAction,createCategoryAction,deleteCategoryAction,listCategoryAction,updateCategoryAction} from "@/lib/personnel-category-actions";
import type {CategoryItem} from "@/lib/personnel-category-types";
import {exportCategory,PersonnelCategoryImportMenu} from "./personnel-category-import-menu";
import {PersonnelCategoryHistoryDialog} from "./personnel-category-history";
import {PersonnelCategoryTabs} from "./personnel-category-tabs";
import css from "./minimum-wage-regions.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

// HR-24: Trial Cài đặt hồ sơ → Trình độ học vấn and Loại chứng chỉ, same actions as Lương tối thiểu vùng.
type Kind="receives"|"degree"|"certificate";
type Row={attachment?:boolean;name:string;sortOrder:string};
const zone="Asia/Ho_Chi_Minh";
const day=(stamp?:string|null)=>stamp?new Intl.DateTimeFormat("vi-VN",{timeZone:zone,day:"2-digit",month:"2-digit",year:"numeric"}).format(new Date(stamp)):"--";
const clock=(stamp?:string)=>stamp?new Intl.DateTimeFormat("vi-VN",{timeZone:zone,hour:"2-digit",minute:"2-digit"}).format(new Date(stamp))+" "+day(stamp):"";
const initials=(name?:string|null)=>name?.split(/\s+/).slice(-2).map(part=>part[0]).join("")??"--";
const person=(name?:string|null)=>name?<span className={css.creator} title={name} aria-label={name}>{initials(name)}</span>:"--";
const status=(item:CategoryItem)=><span className={item.active?css.active:css.inactive}>{item.active?"Hoạt động":"Không hoạt động"}</span>;
const copy={
 degree:{noun:"Trình độ học vấn",label:"Trình độ",placeholder:"Nhập trình độ",empty:"Chưa có trình độ học vấn.",
  head:["Tên trình độ học vấn","Trạng thái","Thứ tự","Nguồn","Người tạo","Ngày tạo","Người sửa","Ngày sửa"],
  cells:(item:CategoryItem):ReactNode[]=>[item.name,status(item),item.sortOrder??"--",item.system?<span className={css.system}>Hệ thống</span>:"--",person(item.creatorName),day(item.createdAt),person(item.updaterName),day(item.updatedAt)]},
 receives:{noun:"Thủ tục tiếp nhận",label:"Thủ tục tiếp nhận",placeholder:"Nhập tên thủ tục",empty:"Chưa có thủ tục tiếp nhận.",
  head:["Người tạo","Thủ tục tiếp nhận","Trạng thái","Đính kèm"],
  cells:(item:CategoryItem):ReactNode[]=>[person(item.creatorName),<>{item.name}<span className={css.sub}>{clock(item.createdAt)}</span></>,status(item),<span key="attachment" className={item.attachment?css.active:css.inactive}>{item.attachment?"Có đính kèm":"Không đính kèm"}</span>]},
 certificate:{noun:"loại chứng chỉ",label:"Tên loại chứng chỉ",placeholder:"Nhập tên loại chứng chỉ",empty:"Chưa có loại chứng chỉ.",
  head:["Người tạo","Tên loại chứng chỉ","Trạng thái"],
  cells:(item:CategoryItem):ReactNode[]=>[person(item.creatorName),<>{item.name}<span className={css.sub}>{clock(item.createdAt)}</span></>,status(item)]}
};

type EditorProps={kind:Kind;item?:CategoryItem;copyFrom?:CategoryItem;onClose:()=>void;onSaved:()=>void};
function Editor({kind,item,copyFrom,onClose,onSaved}:EditorProps){
 const dialog=useRef<HTMLDialogElement>(null),text=copy[kind],source=item??copyFrom;
 const [rows,setRows]=useState<Row[]>([{attachment:!!source?.attachment,name:(kind==="receives"?source:item)?.name??"",sortOrder:source?.sortOrder===undefined?"":String(source.sortOrder)}]);
 const [error,setError]=useState(""),[saving,startSaving]=useTransition();
 useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);
 const close=()=>{if(!saving)onClose();};
 const set=(index:number,patch:Partial<Row>)=>setRows(current=>current.map((value,i)=>i===index?{...value,...patch}:value));
 return createPortal(<ModalDialog ref={dialog} title={`${item?"Sửa":copyFrom?"Nhân bản":"Tạo mới"} ${text.noun}`} className={css.dialog} onCloseRequest={close} onCancel={event=>{event.preventDefault();close();}}>
  <form onSubmit={event=>{
   event.preventDefault();setError("");
   const values=rows.map(row=>kind==="receives"?{name:row.name.trim(),attachment:!!row.attachment}:kind==="degree"?{name:row.name.trim(),sortOrder:Number(row.sortOrder)}:row.name.trim());
   if(kind==="degree"&&rows.some(row=>!/^\d{1,9}$/.test(row.sortOrder.trim()))){setError("Thứ tự phải là số nguyên không âm.");return;}
   startSaving(async()=>{
    const result=item?await updateCategoryAction(kind,item.id,{version:item.version,...(kind!=="certificate"?values[0] as object:{name:values[0]})}):await createCategoryAction(kind,values);
    if(!result.ok){setError(result.error);return;}onSaved();
   });
  }}>
   <div className={`${css.editorRows} ${item?css.editRows:""}`}>
    {rows.map((row,index)=><div className={css.editorRow} key={index}>
     <FormField className={index>0?css.unlabeledField:undefined} label={<>{text.label} <sup className={css.required}>*</sup></>}><FormInput aria-label={`${text.label} dòng ${index+1}`} placeholder={text.placeholder} value={row.name} maxLength={200} required disabled={saving} onChange={event=>set(index,{name:event.target.value})}/></FormField>
     {kind==="receives"&&<FormCheckbox label="Đính kèm" disabled={saving} checked={!!row.attachment} onChange={event=>set(index,{attachment:event.target.checked})}/>}
     {kind==="degree"&&<FormField className={index>0?css.unlabeledField:undefined} label={<>Thứ tự <sup className={css.required}>*</sup></>}><FormInput aria-label={`Thứ tự dòng ${index+1}`} inputMode="numeric" required value={row.sortOrder} disabled={saving} onChange={event=>set(index,{sortOrder:event.target.value})}/></FormField>}
     {!item&&<button type="button" className="icon-button" aria-label={`Bỏ dòng ${index+1}`} disabled={saving} onClick={()=>setRows(current=>current.filter((_,i)=>i!==index))}><X size={16}/></button>}
    </div>)}
    {!item&&<button type="button" className={css.addRow} aria-label="Thêm dòng" disabled={saving||rows.length>=100} onClick={()=>setRows(current=>[...current,{name:"",sortOrder:""}])}><Plus size={16}/></button>}
   </div>
   {error&&<p role="alert" className={css.error}>{error}</p>}
   <div className="account-dialog-actions"><button type="button" className="secondary-button" disabled={saving} onClick={close}>HỦY BỎ</button><button className="primary-button" disabled={saving||!rows.length}>{saving?"ĐANG LƯU…":"CẬP NHẬT"}</button></div>
  </form>
 </ModalDialog>,document.body);
}

export function PersonnelCategoryBoard({kind}:{kind:Kind}){
 const text=copy[kind];
 const [data,setData]=useState<{items:CategoryItem[];canManage:boolean}|null>(null);
 const [deleting,setDeleting]=useState<CategoryItem[]|null>(null),deleteDialog=useRef<HTMLDialogElement>(null);
 const [exporting,setExporting]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [editing,setEditing]=useState<Pick<EditorProps,"item"|"copyFrom">>(),[history,setHistory]=useState<CategoryItem|null>(null),[selected,setSelected]=useState<Set<string>>(new Set()),[saving,startSaving]=useTransition();
 const menu=usePayrollRowMenu<CategoryItem>();
 const load=async()=>{const result=await listCategoryAction(kind);if(result.ok){setData(result.data);setError("");}else setError(result.error);};
 useEffect(()=>{let active=true;void listCategoryAction(kind).then(result=>{if(!active)return;if(result.ok)setData(result.data);else setError(result.error);});return()=>{active=false;};},[kind]);
 useEffect(()=>{const element=deleteDialog.current;if(deleting)element?.showModal();return()=>element?.close();},[deleting]);
 const setStatus=(row:CategoryItem,active:boolean)=>{
  menu.close();startSaving(async()=>{
   const result=await updateCategoryAction(kind,row.id,{version:row.version,active});
   if(!result.ok){await load();setError(result.error);return;}
   setNotice("Cập nhật thành công.");await load();
  });
 };
 const columns=text.head.length+1,visibleSelected=data?.items.filter(item=>selected.has(item.id)).length??0;
 return <section className={css.panel} aria-label={text.noun} aria-busy={saving||!data&&!error}>
  <div className={css.toolbar}><PersonnelCategoryTabs active={kind}/>{data?.canManage&&<ToolbarMenu className={css.tools}>
  {kind==="receives"&&visibleSelected>0&&<button type="button" className="text-button" disabled={saving} onClick={()=>setDeleting(data.items.filter(row=>selected.has(row.id)))}><Trash size={16}/>Xóa ({visibleSelected})</button>}
  <button type="button" className="text-button" onClick={()=>setEditing({})}><Plus size={16}/>Tạo mới</button><button type="button" className="text-button" disabled={exporting} onClick={()=>{setExporting(true);void exportCategory(kind,data.items).catch(()=>setError("Không xuất được danh sách.")).finally(()=>setExporting(false));}}><Export size={16}/>Export</button><PersonnelCategoryImportMenu kind={kind} className="text-button"/></ToolbarMenu>}</div>
  {error&&<p role="alert" className={css.error}>{error}<button type="button" className="text-button" onClick={()=>void load()}>Thử lại</button></p>}
  {notice&&<p role="status" className="export-status">{notice}<button type="button" aria-label="Đóng thông báo" onClick={()=>setNotice("")}><X size={14}/></button></p>}
  <div className={css.tableWrap}><table className={css.table}>
   <thead><tr><th><input type="checkbox" aria-label="Chọn tất cả" checked={Boolean(data?.items.length&&visibleSelected===data.items.length)} ref={element=>{if(element)element.indeterminate=visibleSelected>0&&visibleSelected!==(data?.items.length??0);}} onChange={event=>setSelected(new Set(event.target.checked?data?.items.map(item=>item.id):[]))}/></th>{text.head.map(head=><th key={head}>{head}</th>)}</tr></thead>
   <tbody>{data?.items.map(item=><tr key={item.id} onClick={tapRow(()=>{if(data.canManage&&!saving)setEditing({item});})} onDoubleClick={()=>{if(data.canManage)setEditing({item});}} onContextMenu={event=>{if(data.canManage&&!saving)menu.open(event,item,true);}}>
    <td><input type="checkbox" aria-label={`Chọn ${item.name}`} checked={selected.has(item.id)} onChange={event=>{const checked=event.target.checked;setSelected(previous=>{const next=new Set(previous);if(checked)next.add(item.id);else next.delete(item.id);return next;});}}/></td>
    {text.cells(item).map((cell,index)=><td key={index}>{cell}</td>)}
   </tr>)}{!data&&!error&&<tr><td colSpan={columns}>Đang tải…</td></tr>}{data&&!data.items.length&&<tr><td colSpan={columns}>{text.empty}</td></tr>}</tbody>
  </table></div>
  <PayrollRowMenu controller={menu} label={`Thao tác ${text.noun}`}>{menu.menu&&<>
   <button type="button" onClick={()=>{setEditing({item:menu.menu!.row});menu.close();}}><PencilSimple size={16}/>Sửa</button>
   <TemplateActionSubmenu label="Trạng thái" Icon={Check}>{[true,false].map(active=><button type="button" key={String(active)} disabled={saving||menu.menu!.row.active===active} onClick={()=>setStatus(menu.menu!.row,active)}>{active?"Hoạt động":"Không hoạt động"}{menu.menu!.row.active===active&&<span><Check size={14}/></span>}</button>)}</TemplateActionSubmenu>
   <button type="button" onClick={()=>{setDeleting([menu.menu!.row]);menu.close();}}><Trash size={16}/>Xóa</button>
   <button type="button" onClick={()=>{setEditing({copyFrom:menu.menu!.row});menu.close();}}><Copy size={16}/>Nhân bản</button>
   <button type="button" onClick={()=>{setHistory(menu.menu!.row);menu.close();}}><Clock size={16}/>Lịch sử hoạt động</button>
  </>}</PayrollRowMenu>
  {editing!==undefined&&<Editor kind={kind} {...editing} onClose={()=>setEditing(undefined)} onSaved={()=>{setEditing(undefined);setNotice("Cập nhật thành công.");void load();}}/>}
  {history&&<PersonnelCategoryHistoryDialog kind={kind} item={history} onClose={()=>setHistory(null)}/>}
  {deleting&&createPortal(<ModalDialog ref={deleteDialog} title="Xác nhận" className={css.deleteDialog} aria-describedby="category-delete-message" onCloseRequest={()=>{if(!saving)setDeleting(null);}} onCancel={event=>{event.preventDefault();if(!saving)setDeleting(null);}}>
   <form onSubmit={event=>{event.preventDefault();startSaving(async()=>{
    const result=deleting.length>1?await deleteReceiptsAction(deleting.map(({id,version})=>({id,version}))):await deleteCategoryAction(kind,deleting[0].id,deleting[0].version);
    setDeleting(null);await load();
    if(!result.ok){setError(result.error);return;}
    setSelected(previous=>{const next=new Set(previous);for(const item of deleting)next.delete(item.id);return next;});setNotice("Xóa thành công.");
   });}}>
    <p id="category-delete-message">Bạn có chắc muốn xóa {deleting.length>1?deleting.length+" bản ghi đã chọn":"bản ghi này"}?</p>
    <div><button className="primary-button" disabled={saving}>{saving?"Đang xóa…":"Đồng ý"}</button><button type="button" className="secondary-button" autoFocus disabled={saving} onClick={()=>setDeleting(null)}>Hủy bỏ</button></div>
   </form>
  </ModalDialog>,document.body)}
 </section>;
}
