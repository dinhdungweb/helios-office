"use client";
import {useEffect, useId, useRef, useState} from "react";
import {Button} from "@/components/ui/primitives";
import {FormSelect, useFloatingMenu} from "@/components/ui/form-controls";
import {bindAssignmentPickerDismissal} from "@/components/hcns/assignment-picker-dismissal";
import {MagnifyingGlass, Plus, X} from "@/lib/icons";
import type {TemplateOptions,TemplatePerson} from "@/lib/attendance-template-types";
import type {TemplateViewerDraft} from "@/lib/attendance-template-draft";
import css from "./attendance-template.module.css";

const modes=[{value:"all",label:"Tất cả"},{value:"company",label:"Công ty"},{value:"branch",label:"Chi nhánh"},{value:"department",label:"Phòng ban"}];
const empty:TemplateViewerDraft={employeeId:"",mode:""};
const normalize=(s:string)=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/[đĐ]/g,"d").toLocaleLowerCase("vi").trim();
type Option={id:string;name:string;category:string;code?:string};

function ViewerInput({label,options,selected,choose}:{label:string;options:Option[];selected:string;choose:(id:string)=>void}){
  const [open,setOpen]=useState(false), [query,setQuery]=useState(""), [category,setCategory]=useState("");
  const anchor=useRef<HTMLDivElement>(null),menu=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
  const id=useId();
  useFloatingMenu(open,anchor,menu,466);
  useEffect(()=>{
    if(open&&anchor.current)return bindAssignmentPickerDismissal(document,anchor.current,()=>setOpen(false),()=>input.current?.focus());
  },[open]);
  const categories=["Nhân sự","Phòng ban","Vị trí","Chức vụ","Quyền"].filter(name=>options.some(o=>o.category===name));
  const current=options.find(o=>o.id===selected);
  const text=normalize(query);
  const matches=options.filter(o=>(!category||o.category===category)&&(!text||normalize(o.name+" "+(o.code??"")).includes(text)));
  const show=()=>{if(!open){setQuery("");setCategory("");setOpen(true);}};
  const select=(key:string)=>{choose(key);setQuery("");input.current?.focus();setOpen(false);};
  return <div className={css.templatePicker} ref={anchor}>
    <div className={css.viewerInput}>
      <input role="combobox" aria-label={label} autoComplete="off" aria-autocomplete="list" aria-expanded={open} aria-controls={open?id:undefined}
        ref={input} placeholder="Chọn..." value={open?query:current?.name??(selected?"Không còn trong phạm vi":"")}
        onClick={show} onChange={e=>{show();setQuery(e.target.value);}}
        onKeyDown={e=>{
          if(e.key==="ArrowDown"){e.preventDefault();if(!open)show();else menu.current?.querySelector<HTMLButtonElement>('[role="option"]')?.focus();}
          if(e.key==="Enter"){e.preventDefault();if(open&&matches.length===1)select(matches[0].id);else show();}
        }}/>
      {selected?<button type="button" aria-label={"Bỏ lựa chọn "+label} onClick={()=>select("")}><X size={16}/></button>:<MagnifyingGlass size={20} aria-hidden="true"/>}
    </div>
    {open&&<div ref={menu} className={css.templatePickerMenu}>
      <div className={css.viewerCategories}>{categories.map(name=><button type="button" key={name} aria-pressed={category===name}
        onClick={()=>{setCategory(category===name?"":name);input.current?.focus();}}>{name}</button>)}</div>
      {query&&<div className={css.viewerQuery}><span>Kết quả cho “{query}”</span><button type="button" onClick={()=>{setQuery("");input.current?.focus();}}>Xóa tìm kiếm</button></div>}
      <div id={id} role="listbox" aria-label={label}>{matches.map(o=><button type="button" role="option" key={o.id}
        className={css.pickerOption} aria-selected={o.id===selected} onClick={()=>select(o.id)}
        onKeyDown={e=>{if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();const next=e.key==="ArrowDown"?e.currentTarget.nextElementSibling:e.currentTarget.previousElementSibling;
          if(next instanceof HTMLElement)next.focus();else if(e.key==="ArrowUp")input.current?.focus();}}}>
        <span>{o.name}</span><small>{o.code??o.category}</small></button>)}</div>
      {!matches.length&&<p role="status" className={css.pickerEmpty}>Không tìm thấy dữ liệu phù hợp.</p>}
    </div>}
  </div>;
}

export function AttendanceTemplateViewers({people,groups=[],value,onChange}:{people:TemplatePerson[];groups?:TemplateOptions["viewerGroups"];value:TemplateViewerDraft[];onChange:(rows:TemplateViewerDraft[])=>void}){
  const rows=value.length?value:[empty];
  const edit=(index:number,change:Partial<TemplateViewerDraft>)=>onChange(rows.map((row,i)=>i===index?{...row,...change}:row));
  const options:Option[]=[...people.map(person=>({id:person.id,name:person.fullName,code:person.code,category:"Nhân sự"})),...groups];
  const chosen=new Set(rows.map(r=>r.employeeId));
  return <div className={css.viewerRows}>
    <div className={css.viewerLabels}><span>Quyền xem bảng chấm công</span><span>Xem theo</span></div>
    {rows.map((row,index)=><div className={css.viewerRow} key={index}>
      <ViewerInput label={`Người xem dòng ${index+1}`} selected={row.employeeId} options={options.filter(o=>o.id===row.employeeId||!chosen.has(o.id))} choose={employeeId=>edit(index,{employeeId})}/>
      <FormSelect floating ariaLabel={`Xem theo dòng ${index+1}`} menuLabel="Xem theo" placeholder="Chọn..." value={row.mode} options={modes} onValueChange={mode=>edit(index,{mode:mode as TemplateViewerDraft["mode"]})}/>
      <Button variant="text" aria-label={`Bỏ người xem dòng ${index+1}`} onClick={()=>onChange(rows.filter((_,i)=>i!==index))}><X size={16}/></Button>
    </div>)}
    <Button variant="text" disabled={rows.length>=500} aria-label="Thêm người xem" onClick={()=>onChange([...rows,empty])}><Plus size={14}/></Button>
  </div>;
}
