"use client";
import {useEffect,useId,useRef,useState} from "react";
import {CaretDown,MagnifyingGlass,X} from "@/lib/icons";
import {useFloatingMenu} from "@/components/ui/form-controls";
import {bindAssignmentPickerDismissal} from "@/components/hcns/assignment-picker-dismissal";
import css from "./attendance-template.module.css";

type PickerOption={value:string;label:string;description?:string};
const normalized=(value:string)=>value.normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/[đĐ]/g,"d").toLocaleLowerCase("vi");
export function TemplatePicker({label,options,value,onChange,multiple=false,placeholder,onSearchChange,loading=false,error,disabled=false,searchIcon=false}:{label:string;options:PickerOption[];value:string[];onChange:(ids:string[])=>void;multiple?:boolean;placeholder?:string;onSearchChange?:(query:string)=>void;loading?:boolean;error?:string;disabled?:boolean;searchIcon?:boolean}){
  const [open,setOpen]=useState(false),[search,setSearch]=useState("");
  const anchor=useRef<HTMLDivElement>(null),menu=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),id=useId();
  useFloatingMenu(open,anchor,menu);
  useEffect(()=>{if(open&&anchor.current)return bindAssignmentPickerDismissal(document,anchor.current,()=>setOpen(false),()=>trigger.current?.focus());},[open]);
  const selected=value.map(key=>options.find(o=>o.value===key)??{value:key,label:"Không có dữ liệu"});
  const matches=onSearchChange?options:options.filter(o=>normalized(`${o.label} ${o.description??""}`).includes(normalized(search.trim())));
  const select=(key:string)=>{
    if(multiple)onChange(value.includes(key)?value.filter(v=>v!==key):[...value,key]);
    else {onChange([key]);setOpen(false);trigger.current?.focus();}
  };
  return <div ref={anchor} className={css.templatePicker}><div className={`${css.pickerControl} ${open?css.pickerOpen:""}`}>
    {multiple&&selected.map(o=><span className={css.pickerChip} key={o.value}>{o.label}<button type="button" disabled={disabled} aria-label={`Bỏ ${o.label}`} onClick={()=>onChange(value.filter(v=>v!==o.value))}><X size={12}/></button></span>)}
    <button type="button" ref={trigger} disabled={disabled} aria-label={label} aria-controls={id} aria-expanded={open} className={css.pickerTrigger} onClick={()=>{setSearch("");onSearchChange?.("");setOpen(v=>!v);}}>
      <span className={selected.length&&!multiple?css.pickerSelected:css.pickerPlaceholder}>{multiple&&selected.length?"":!multiple&&selected.length?selected[0].label:placeholder??label}</span>{multiple&&!searchIcon?<CaretDown size={15}/>:<MagnifyingGlass size={16}/>}</button>
    {!!value.length&&<button type="button" disabled={disabled} className={css.pickerClear} aria-label={`Bỏ lựa chọn ${label.toLocaleLowerCase("vi")}`} onClick={()=>onChange([])}><X size={14}/></button>}
    </div>{open&&<div id={id} ref={menu} role="dialog" aria-label={label} className={`form-select-menu leave-reason-menu form-menu-floating ${css.templatePickerMenu}`}>
      <input type="search" autoFocus aria-label={`Tìm ${label.toLocaleLowerCase("vi")}`} placeholder="Tìm theo tên hoặc mã" value={search} onChange={e=>{setSearch(e.target.value);onSearchChange?.(e.target.value);}}/>
      {loading&&<p className={css.pickerEmpty} role="status">Đang tìm kiếm…</p>}{error&&<p className={css.pickerEmpty} role="alert">{error}</p>}
      <div role="listbox" aria-busy={loading} aria-multiselectable={multiple} aria-label={label}>{!loading&&!error&&matches.map(o=><button type="button" role="option" aria-selected={value.includes(o.value)} key={o.value} onClick={()=>select(o.value)} className={css.pickerOption}><span>{o.label}</span>{o.description&&<small>{o.description}</small>}</button>)}{!loading&&!error&&!matches.length&&<p className={css.pickerEmpty}>Không tìm thấy dữ liệu phù hợp.</p>}</div>
    </div>}</div>;
}
