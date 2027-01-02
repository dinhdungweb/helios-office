"use client";
import { tapRow } from "@/lib/phone-tap";
import {useEffect,useRef,useState,useTransition} from "react";
import {createPortal} from "react-dom";
import {FormField,FormInput,ModalDialog} from "@/components/ui/primitives";
import {PayrollRowMenu,usePayrollRowMenu} from "@/components/payroll/payroll-row-menu";
import {TemplateActionSubmenu} from "@/components/attendance/template-action-submenu";
import {Check,Clock,Copy,Export,PencilSimple,Plus,Trash,X} from "@/lib/icons";
import {exportCategory,PersonnelCategoryImportMenu} from "./personnel-category-import-menu";
import {PersonnelCategoryTabs} from "./personnel-category-tabs";
import {createMinimumWageRegionsAction,deleteMinimumWageRegionAction,getMinimumWageRegionsAction,updateMinimumWageRegionAction,type MinimumWageRegion} from "@/lib/minimum-wage-region-actions";
import {formatMinimumWageAmount} from "@/lib/minimum-wage-format";
import {PersonnelCategoryHistoryDialog} from "./personnel-category-history";
import css from "./minimum-wage-regions.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

type EditorProps={item?:MinimumWageRegion;copyFrom?:MinimumWageRegion;onClose:()=>void;onSaved:()=>void};
function RegionEditor({item,copyFrom,onClose,onSaved}:EditorProps){
 const dialog=useRef<HTMLDialogElement>(null);
 const [rows,setRows]=useState([{name:item?.name??"",amount:formatMinimumWageAmount(item?.amount??copyFrom?.amount??"0").slice(1)}]);
 const [error,setError]=useState(""),[saving,startSaving]=useTransition();
 useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);
 const close=()=>{if(!saving)onClose();};
 return createPortal(<ModalDialog ref={dialog} title={`${item?"Sửa":copyFrom?"Nhân bản":"Tạo mới"} Lương tối thiểu vùng`} className={css.dialog} onCloseRequest={close} onCancel={event=>{event.preventDefault();close();}}>
  <form onSubmit={event=>{
   event.preventDefault();setError("");startSaving(async()=>{
    const values=rows.map(row=>({...row,amount:row.amount.replaceAll(",","").trim()}));
    const result=item?await updateMinimumWageRegionAction(item.id,{version:item.version,...values[0]}):await createMinimumWageRegionsAction(values);
    if(!result.ok){setError(result.error);return;}onSaved();
   });
  }}>
   <div className={`${css.editorRows} ${item?css.editRows:""}`}>
    {rows.map((row,index)=><div className={css.editorRow} key={index}>
     <FormField className={index>0?css.unlabeledField:undefined} label={<>Tiêu đề <sup className={css.required}>*</sup></>}><FormInput aria-label={`Tiêu đề dòng ${index+1}`} placeholder="Nhập tiêu đề, ví dụ: Vùng 1, Vùng 2..." value={row.name} maxLength={200} required disabled={saving} onChange={event=>setRows(current=>current.map((value,i)=>i===index?{...value,name:event.target.value}:value))}/></FormField>
     <FormField className={index>0?css.unlabeledField:undefined} label={<>Số tiền <sup className={css.required}>*</sup></>}><FormInput className={css.amountInput} aria-label={`Số tiền dòng ${index+1}`} placeholder="1,000,000" inputMode="decimal" required value={row.amount} disabled={saving} onChange={event=>setRows(current=>current.map((value,i)=>i===index?{...value,amount:event.target.value}:value))} onBlur={()=>{const formatted=formatMinimumWageAmount(row.amount.replaceAll(",","").trim());if(formatted!=="--")setRows(current=>current.map((value,i)=>i===index?{...value,amount:formatted.slice(1)}:value));}}/></FormField>
     {!item&&<button type="button" className="icon-button" aria-label={`Bỏ vùng lương dòng ${index+1}`} disabled={saving} onClick={()=>setRows(current=>current.filter((_,i)=>i!==index))}><X size={16}/></button>}
    </div>)}
    {!item&&<button type="button" className={css.addRow} aria-label="Thêm dòng vùng lương" disabled={saving||rows.length>=100} onClick={()=>setRows(current=>[...current,{name:"",amount:"0"}])}><Plus size={16}/></button>}
   </div>
   {error&&<p role="alert" className={css.error}>{error}</p>}
   <div className="account-dialog-actions"><button type="button" className="secondary-button" disabled={saving} onClick={close}>HỦY BỎ</button><button className="primary-button" disabled={saving||!rows.length}>{saving?"ĐANG LƯU…":"CẬP NHẬT"}</button></div>
  </form>
 </ModalDialog>,document.body);
}

export function MinimumWageRegionsBoard(){
 const [data,setData]=useState<{items:MinimumWageRegion[];canManage:boolean}|null>(null);
 const [deleting,setDeleting]=useState<MinimumWageRegion|null>(null),deleteDialog=useRef<HTMLDialogElement>(null);
 const [exporting,setExporting]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState(""),[editing,setEditing]=useState<Pick<EditorProps,"item"|"copyFrom">>(),[history,setHistory]=useState<MinimumWageRegion|null>(null),[selected,setSelected]=useState<Set<string>>(new Set()),[saving,startSaving]=useTransition();
 const menu=usePayrollRowMenu<MinimumWageRegion>();
 const load=async()=>{const result=await getMinimumWageRegionsAction();if(result.ok){setData(result.data);setError("");}else setError(result.error);};
 useEffect(()=>{let active=true;void getMinimumWageRegionsAction().then(result=>{if(!active)return;if(result.ok)setData(result.data);else setError(result.error);});return()=>{active=false;};},[]);
 useEffect(()=>{const element=deleteDialog.current;if(deleting)element?.showModal();return()=>element?.close();},[deleting]);
 const setStatus=(row:MinimumWageRegion,active:boolean)=>{
  menu.close();startSaving(async()=>{
   const result=await updateMinimumWageRegionAction(row.id,{version:row.version,active});
   if(!result.ok){await load();setError(result.error);return;}
   setNotice("Cập nhật thành công.");await load();
  });
 };
 const visibleSelected=data?.items.filter(item=>selected.has(item.id)).length??0;
 return <section className={css.panel} aria-label="Lương tối thiểu vùng" aria-busy={saving||!data&&!error}>
  <div className={css.toolbar}><PersonnelCategoryTabs active="salary_areas"/>{data?.canManage&&<ToolbarMenu className={css.tools}><button type="button" className="text-button" onClick={()=>setEditing({})}><Plus size={16}/>Tạo mới</button><button type="button" className="text-button" disabled={exporting} onClick={()=>{setExporting(true);void exportCategory("salary_areas",data.items).catch(()=>setError("Không xuất được danh sách lương tối thiểu vùng.")).finally(()=>setExporting(false));}}><Export size={16}/>Export</button><PersonnelCategoryImportMenu kind="salary_areas" className="text-button"/></ToolbarMenu>}</div>
  {error&&<p role="alert" className={css.error}>{error}<button type="button" className="text-button" onClick={()=>void load()}>Thử lại</button></p>}
  {notice&&<p role="status" className="export-status">{notice}<button type="button" aria-label="Đóng thông báo" onClick={()=>setNotice("")}><X size={14}/></button></p>}
  <div className={css.tableWrap}><table className={css.table}>
   <thead><tr><th><input type="checkbox" aria-label="Chọn tất cả vùng lương" checked={Boolean(data?.items.length&&visibleSelected===data.items.length)} ref={element=>{if(element)element.indeterminate=visibleSelected>0&&visibleSelected!==(data?.items.length??0);}} onChange={event=>setSelected(new Set(event.target.checked?data?.items.map(item=>item.id):[]))}/></th><th>Người tạo</th><th>Tiêu đề</th><th>Số tiền</th><th>Trạng thái</th></tr></thead>
   <tbody>{data?.items.map(item=><tr key={item.id} onClick={tapRow(()=>{if(data.canManage&&!saving)setEditing({item});})} onDoubleClick={()=>{if(data.canManage)setEditing({item});}} onContextMenu={event=>{if(data.canManage&&!saving)menu.open(event,item,true);}}>
    <td><input type="checkbox" aria-label={`Chọn ${item.name}`} checked={selected.has(item.id)} onChange={event=>{const checked=event.target.checked;setSelected(previous=>{const next=new Set(previous);if(checked)next.add(item.id);else next.delete(item.id);return next;});}}/></td>
    <td><span className={css.creator} title={item.creatorName??"--"} aria-label={item.creatorName??"Chưa có thông tin người tạo"}>{item.creatorName?.split(/\s+/).slice(-2).map(part=>part[0]).join("")??"--"}</span></td><td>{item.name}</td><td className={css.money}>{formatMinimumWageAmount(item.amount)}</td><td><span className={item.active?css.active:css.inactive}>{item.active?"Hoạt động":"Không hoạt động"}</span></td>
   </tr>)}{!data&&!error&&<tr><td colSpan={5}>Đang tải…</td></tr>}{data&&!data.items.length&&<tr><td colSpan={5}>Chưa có vùng lương.</td></tr>}</tbody>
  </table></div>
  <PayrollRowMenu controller={menu} label="Thao tác vùng lương">{menu.menu&&<>
   <button type="button" onClick={()=>{setEditing({item:menu.menu!.row});menu.close();}}><PencilSimple size={16}/>Sửa</button>
   <TemplateActionSubmenu label="Trạng thái" Icon={Check}>{[true,false].map(active=><button type="button" key={String(active)} disabled={saving||menu.menu!.row.active===active} onClick={()=>setStatus(menu.menu!.row,active)}>{active?"Hoạt động":"Không hoạt động"}{menu.menu!.row.active===active&&<span><Check size={14}/></span>}</button>)}</TemplateActionSubmenu>
   <button type="button" onClick={()=>{setDeleting(menu.menu!.row);menu.close();}}><Trash size={16}/>Xóa</button>
   <button type="button" onClick={()=>{setEditing({copyFrom:menu.menu!.row});menu.close();}}><Copy size={16}/>Nhân bản</button>
   <button type="button" onClick={()=>{setHistory(menu.menu!.row);menu.close();}}><Clock size={16}/>Lịch sử hoạt động</button>
  </>}</PayrollRowMenu>
  {editing!==undefined&&<RegionEditor {...editing} onClose={()=>setEditing(undefined)} onSaved={()=>{setEditing(undefined);setNotice("Cập nhật thành công.");void load();}}/>}
  {history&&<PersonnelCategoryHistoryDialog kind="salary_areas" item={history} onClose={()=>setHistory(null)}/>}
  {deleting&&createPortal(<ModalDialog ref={deleteDialog} title="Xác nhận" className={css.deleteDialog} aria-describedby="minimum-wage-delete-message" onCloseRequest={()=>{if(!saving)setDeleting(null);}} onCancel={event=>{event.preventDefault();if(!saving)setDeleting(null);}}>
   <form onSubmit={event=>{event.preventDefault();startSaving(async()=>{
    const result=await deleteMinimumWageRegionAction(deleting.id,deleting.version);
    setDeleting(null);await load();
    if(!result.ok){setError(result.error);return;}
    setSelected(previous=>{const next=new Set(previous);next.delete(deleting.id);return next;});setNotice("Xóa thành công.");
   });}}>
    <p id="minimum-wage-delete-message">Bạn có chắc muốn xóa bản ghi này</p>
    <div><button className="primary-button" disabled={saving}>{saving?"Đang xóa…":"Đồng ý"}</button><button type="button" className="secondary-button" autoFocus disabled={saving} onClick={()=>setDeleting(null)}>Hủy bỏ</button></div>
   </form>
  </ModalDialog>,document.body)}
 </section>;
}
