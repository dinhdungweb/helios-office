"use client";
import {useEffect, useId, useRef, useState} from "react";
import {Button} from "@/components/ui/primitives";
import {FormSelect, useFloatingMenu} from "@/components/ui/form-controls";
import {bindAssignmentPickerDismissal} from "@/components/hcns/assignment-picker-dismissal";
import {Briefcase, Buildings, Check, IdentificationBadge, MagnifyingGlass, Plus, ShieldCheck, User, X} from "@/lib/icons";
import type {TemplateOptions,TemplatePerson} from "@/lib/attendance-template-types";
import type {TemplateViewerDraft} from "@/lib/attendance-template-draft";
import {selectedViewer,viewerMatches,type ViewerOption} from "@/lib/attendance-template-viewer-options";
import css from "./attendance-template.module.css";

const modes=[{value:"all",label:"Tất cả"},{value:"company",label:"Công ty"},{value:"branch",label:"Chi nhánh"},{value:"department",label:"Phòng ban"}];
const empty:TemplateViewerDraft={employeeId:"",mode:""};
const normalize=(s:string)=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/[đĐ]/g,"d").toLocaleLowerCase("vi").trim();


const viewerIcons:Record<string,typeof User> = {
  "Nhân sự":User, "Phòng ban":Buildings, "Vị trí":Briefcase, "Chức vụ":IdentificationBadge, "Quyền":ShieldCheck
};

export function ViewerInput({label,options,chosen,selected,choose,multiple,disabled}:{multiple?:string[];disabled?:boolean;label:string;options:ViewerOption[];chosen:Set<string>;selected:string;choose:(id:string)=>void}){
  const [open,setOpen]=useState(false), [query,setQuery]=useState(""), [category,setCategory]=useState("");
  const [groupsOnly,setGroupsOnly]=useState(false);
  const [typed,setTyped]=useState("");
  const anchor=useRef<HTMLDivElement>(null),menu=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
  const id=useId();
  useFloatingMenu(open,anchor,menu,466);
  useEffect(()=>{
    if(open&&anchor.current)return bindAssignmentPickerDismissal(document,anchor.current,()=>setOpen(false),()=>input.current?.focus());
  },[open]);
  const categories=["Nhân sự","Phòng ban","Vị trí","Chức vụ","Quyền"].filter(name=>options.some(o=>o.category===name));
  const current=selectedViewer(options,selected);
  const text=normalize(query);
  const filtered=text?options.filter(o=>normalize(o.name+" "+(o.code??"")).includes(text)):options;
  const unavailable = new Set(chosen);
  multiple?.forEach(key=>unavailable.delete(key));
  const groups = multiple ? options.filter(o=>o.id.startsWith("@permission:") && !unavailable.has(o.id)) : [];
  const matches = !open ? [] : groupsOnly ? groups : viewerMatches(filtered,text,category,unavailable,selected);
  const show=()=>{if(!open){setQuery("");setTyped("");setGroupsOnly(false);setCategory("");setOpen(true);}};
  const select=(key:string)=>{
    choose(key);
    setTyped("");
    if(!multiple || !key)setQuery("");
    input.current?.focus();
    setOpen(Boolean(multiple && key));
  };
  return <div className={css.templatePicker} ref={anchor}>
    <div className={css.viewerInput} data-multiple={multiple?"true":undefined}>
      {multiple?.map(key=>{
        const name=selectedViewer(options,key)?.name??options.find(o=>o.id===key)?.name??"Không còn trong phạm vi";
        return <span key={key} className={css.reportChip}><span>{name}</span>
          <button type="button" disabled={disabled} aria-label={"Bỏ "+name} onClick={()=>choose(key)}><X size={12}/></button></span>;
      })}
      <input role="combobox" aria-label={label} autoComplete="off" aria-autocomplete="list" aria-expanded={open} aria-controls={open?id:undefined}
        ref={input} disabled={disabled} placeholder={multiple ? multiple.length ? "" : "Người xem báo cáo" : "Chọn..."} value={open?(multiple?typed:query):current?.name??(selected?"Không còn trong phạm vi":"")}
        onClick={multiple?undefined:show} onChange={e=>{show();setGroupsOnly(false);setTyped(e.target.value);setQuery(e.target.value);}}
        onKeyDown={e=>{
          if(e.key==="ArrowDown"){e.preventDefault();if(!open)show();else menu.current?.querySelector<HTMLButtonElement>('[role="option"]')?.focus();}
          if(e.key==="Enter"){e.preventDefault();if(open&&matches.length===1)select(matches[0].id);else show();}
        }}/>
      {selected || multiple?.length?<button disabled={disabled} type="button" aria-label={"Bỏ lựa chọn "+label} onClick={()=>select("")}><X size={16}/></button>:multiple?<button type="button" disabled={disabled} aria-label={"Tìm "+label} onClick={()=>{show();input.current?.focus();}}><MagnifyingGlass size={20}/></button>:<MagnifyingGlass size={20} aria-hidden="true"/>}
    </div>
    {open&&<div ref={menu} className={css.templatePickerMenu} data-report={multiple?"true":undefined}>
      {multiple && <div className={css.viewerTabs}>
        <button type="button" aria-pressed={!groupsOnly} onClick={()=>{setGroupsOnly(false);setCategory("");input.current?.focus();}}>Tất cả</button>
        <button type="button" aria-pressed={groupsOnly} onClick={()=>{setGroupsOnly(true);input.current?.focus();}}>Nhóm người dùng ({groups.length})</button>
      </div>}
      {!groupsOnly && <div className={css.viewerCategories}>{categories.map(name=><button type="button" key={name} aria-pressed={category===name}
        onClick={()=>{setCategory(category===name?"":name);input.current?.focus();}}>{name}</button>)}</div>}
      {!groupsOnly&&query&&<div className={css.viewerQuery}><span>Kết quả cho “{query}”</span><button type="button" onClick={()=>{setQuery("");setTyped("");input.current?.focus();}}>Xóa tìm kiếm</button></div>}
      <div id={id} role="listbox" aria-label={label} aria-multiselectable={multiple?true:undefined}>{matches.map(o=>{
        const Icon=viewerIcons[o.category]??User;
        const checked=multiple?multiple.includes(o.id):o.id===selected;
        return <button type="button" role="option" key={o.id}
        className={css.pickerOption} aria-selected={checked} onClick={()=>select(o.id)}
        onKeyDown={e=>{if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();const next=e.key==="ArrowDown"?e.currentTarget.nextElementSibling:e.currentTarget.previousElementSibling;
          if(next instanceof HTMLElement)next.focus();else if(e.key==="ArrowUp")input.current?.focus();}}}>
        {multiple&&<Icon size={18} aria-hidden="true"/>}
        <span>{o.name}</span><small>{o.code??o.category}</small>
        {multiple&&checked&&<Check size={16} aria-hidden="true"/>}
      </button>})}</div>
      {!matches.length&&<p role="status" className={css.pickerEmpty}>Không tìm thấy dữ liệu phù hợp.</p>}
    </div>}
  </div>;
}

export function AttendanceTemplateViewers({people,groups=[],value,onChange}:{people:TemplatePerson[];groups?:TemplateOptions["viewerGroups"];value:TemplateViewerDraft[];onChange:(rows:TemplateViewerDraft[])=>void}){
  const rows=value.length?value:[empty];
  const edit=(index:number,change:Partial<TemplateViewerDraft>)=>onChange(rows.map((row,i)=>i===index?{...row,...change}:row));
  const options:ViewerOption[]=[...people.map(person=>({id:person.id,name:person.fullName,code:person.code,category:"Nhân sự"})),...groups];
  const chosen=new Set(rows.map(r=>r.employeeId));
  return <div className={css.viewerRows}>
    <div className={css.viewerLabels}><span>Quyền xem bảng chấm công <span tabIndex={0} className={css.viewerHint} aria-label="Nhân sự chỉ có quyền xem danh sách bảng chấm công tại trang cá nhân" role="img">?<span aria-hidden="true">Nhân sự chỉ có quyền xem danh sách bảng chấm công tại trang cá nhân</span></span></span><span>Xem theo</span></div>
    {rows.map((row,index)=><div className={css.viewerRow} key={index}>
      <ViewerInput label={`Người xem dòng ${index+1}`} selected={row.employeeId} options={options} chosen={chosen} choose={employeeId=>edit(index,{employeeId})}/>
      <div className={css.viewerScope}>
      <FormSelect floating ariaLabel={`Xem theo dòng ${index+1}`} menuLabel="Xem theo" placeholder="Chọn..." value={row.mode} options={modes} onValueChange={mode=>edit(index,{mode:mode as TemplateViewerDraft["mode"]})}/>
      {row.mode&&<button type="button" className={css.clearScope} aria-label={`Xóa phạm vi dòng ${index+1}`} onClick={()=>edit(index,{mode:""})}><X size={15}/></button>}
      </div>
      <Button variant="text" aria-label={`Bỏ người xem dòng ${index+1}`} onClick={()=>onChange(rows.filter((_,i)=>i!==index))}><X size={16}/></Button>
    </div>)}
    <Button variant="text" disabled={rows.length>=500} aria-label="Thêm người xem" onClick={()=>onChange([...rows,empty])}><Plus size={14}/></Button>
  </div>;
}
