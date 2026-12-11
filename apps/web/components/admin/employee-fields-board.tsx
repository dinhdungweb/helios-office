"use client";
import {useEffect,useRef,useState,useTransition} from "react";
import {useRouter} from "next/navigation";
import {EmployeeFieldEditor} from "./employee-field-editor";
import {saveEmployeeField} from "@/lib/employee-field-actions";
import {EMPLOYEE_FIELD_TYPES,type EmployeeFieldCatalog,type EmployeeField} from "@/lib/employee-fields";
import {Plus} from "@/lib/icons";
import css from "./employee-fields.module.css";

export function EmployeeFieldCreateTrigger(){return <button className={`icon-button ${css.createTrigger}`} type="button" aria-label="Tạo mới trường hồ sơ" onClick={()=>window.dispatchEvent(new Event("employee-field-create"))}><Plus size={18}/></button>;}
export function EmployeeFieldsBoard({data,error,query=""}:{data?:EmployeeFieldCatalog;error?:string;query?:string}){
 const router=useRouter(),[editing,setEditing]=useState<EmployeeField|null|undefined>(),[message,setMessage]=useState(""),[pending,start]=useTransition();
 const [menu,setMenu]=useState<{field:EmployeeField;x:number;y:number}|null>(null),menuRef=useRef<HTMLDivElement>(null);
 const [selected,setSelected]=useState<string[]>([]);
 useEffect(()=>{if(!data?.canManage)return;const create=()=>setEditing(null);window.addEventListener("employee-field-create",create);return()=>window.removeEventListener("employee-field-create",create);},[data?.canManage]);
 useEffect(()=>{if(!menu)return;menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();const dismiss=(event:PointerEvent)=>{if(!menuRef.current?.contains(event.target as Node))setMenu(null);};document.addEventListener("pointerdown",dismiss);return()=>document.removeEventListener("pointerdown",dismiss);},[menu]);
 const items=(data?.items??[]).filter(field=>field.name.toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi")));
 const status=(field:EmployeeField)=>{setMenu(null);setMessage("");start(async()=>{const result=await saveEmployeeField(field,!field.active,field.id,field.version);if(!result.ok)setMessage(result.error);else router.refresh();});};
 const date=(value:string)=>new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",day:"2-digit",month:"2-digit",year:"numeric"}).format(new Date(value));
 return <main className={css.catalog} aria-label="Trường tùy chỉnh hồ sơ nhân sự">
  {(error||message)&&<p className="account-dialog-error" role="alert">{error||message}</p>}
  <div className={css.tableScroll}><table className={css.fieldsTable}><caption className="sr-only">Danh sách trường tùy chỉnh</caption><thead><tr><th><input type="checkbox" aria-label="Chọn tất cả trường" checked={items.length>0&&items.every(field=>selected.includes(field.id))} onChange={event=>setSelected(event.target.checked?items.map(field=>field.id):[])}/></th><th>Tên trường</th><th>Trạng thái</th><th>Kiểu trường</th><th>Bắt buộc nhập</th><th>Người tạo</th><th>Người cập nhật</th><th>Ngày tạo</th><th>Ngày cập nhật</th></tr></thead><tbody>
   <tr className={css.groupRow}><td/><td colSpan={8}>Trường tùy chỉnh ({items.length})</td></tr>
   {items.map(field=><tr key={field.id} aria-selected={selected.includes(field.id)} onDoubleClick={()=>setEditing(field)} onContextMenu={event=>{if(!data?.canManage)return;event.preventDefault();setMenu({field,x:Math.min(event.clientX,window.innerWidth-210),y:Math.min(event.clientY,window.innerHeight-110)});}}>
    <td><input type="checkbox" aria-label={`Chọn ${field.name}`} checked={selected.includes(field.id)} onChange={event=>setSelected(event.target.checked?[...selected,field.id]:selected.filter(id=>id!==field.id))}/></td>
    <td><button className={css.nameButton} type="button" onClick={()=>setEditing(field)}>{field.name}</button></td><td><button type="button" className={css.statusButton} data-active={field.active} disabled={!data?.canManage||pending} onClick={()=>status(field)}>{field.active?"Hoạt động":"Không hoạt động"}</button></td><td>{EMPLOYEE_FIELD_TYPES.find(type=>type.value===field.type)?.label??field.type}</td><td>{field.required?"Có":"Không"}</td><td>{field.creatorName??"--"}</td><td>{field.updaterName??"--"}</td><td>{date(field.createdAt)}</td><td>{date(field.updatedAt)}</td>
   </tr>)}
   {!items.length&&!error&&<tr><td colSpan={9} className={css.empty}>Không có trường phù hợp.</td></tr>}
  </tbody></table></div>
  {menu&&<div className={css.rowMenu} ref={menuRef} role="menu" style={{left:menu.x,top:menu.y}} onKeyDown={event=>{const buttons=Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>("button")??[]);const index=buttons.indexOf(document.activeElement as HTMLButtonElement);if(event.key==="Escape"||event.key==="Tab")setMenu(null);if(event.key==="ArrowDown"||event.key==="ArrowUp"){event.preventDefault();buttons[(index+(event.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length]?.focus();}}}><button role="menuitem" type="button" onClick={()=>{setEditing(menu.field);setMenu(null);}}>Sửa</button><button role="menuitem" type="button" onClick={()=>status(menu.field)}>{menu.field.active?"Không hoạt động":"Hoạt động"}</button></div>}
  {editing!==undefined&&<EmployeeFieldEditor initial={editing??undefined} canManage={data?.canManage} onClose={()=>setEditing(undefined)} onSaved={()=>router.refresh()}/>}
 </main>;
}
