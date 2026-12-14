"use client";

import {loadSupervisorGroups} from "@/lib/org-chart-actions";
import {variants} from "@/lib/attendance-template-viewer-options";
import {useEffect, useId, useMemo, useRef, useState} from "react";
import {useFloatingMenu} from "@/components/ui/form-controls";
import {bindAssignmentPickerDismissal} from "@/components/hcns/assignment-picker-dismissal";
import {CaretDown, Check, MagnifyingGlass, X} from "@/lib/icons";
import type {DepartmentRecord} from "@/lib/org-chart-api";
import {supervisorOptions,type SupervisorKind,type SupervisorOption} from "./supervisor-options";
import style from "./department-supervisors.module.css";

const kinds: SupervisorKind[] = ["Nhân sự","Vị trí"];
const label="Giám sát công việc";

export function DepartmentSupervisors({department, options}: {department?: DepartmentRecord; options: SupervisorOption[]}) {
  const [catalog,setCatalog] = useState<SupervisorOption[]>([]);
  useEffect(() => {
    let active = true;
    void loadSupervisorGroups().then(rows => { if (active) setCatalog(rows); }).catch(() => {});
    return () => {active = false;};
  }, []);
  // Preserve legacy head-based supervision until an actual selection changes.
  const [edited, setEdited] = useState(false);
  const [ids, setIds] = useState(() => department?.supervisorsConfigured
    ? department.supervisorIds ?? []
    : department?.headId ? [department.headId] : []);
  const [open,setOpen]=useState(false), [showGroups,setShowGroups]=useState(false);
  const [query,setQuery]=useState(""), [filters,setFilters]=useState<SupervisorKind[]>([]);
  const anchor=useRef<HTMLDivElement>(null), menu=useRef<HTMLDivElement>(null), input=useRef<HTMLInputElement>(null);
  const id=useId();
  const all=useMemo(()=>[...options,...catalog.flatMap(item=>{
    if(!item.value.startsWith("@position:"))return [item];
    const choices=variants({id:item.value,name:item.label,category:"Vị trí"});
    return [item,...choices.map(choice=>({value:choice.id,label:choice.name,description:choice.code}))];
  })],[options,catalog]);
  const {departments,users,groups}=useMemo(()=>supervisorOptions(all,query,filters),[all,query,filters]);
  const searching=Boolean(query.trim());
  const height=showGroups ? Math.min(455,62+42*Math.max(groups.length,1)) : 455;
  useFloatingMenu(open,anchor,menu,undefined,height);
  const reset=()=>{setQuery("");setFilters([]);setShowGroups(false);};
  useEffect(()=>{
    if(open&&anchor.current)return bindAssignmentPickerDismissal(document,anchor.current,()=>{setOpen(false);reset();},()=>input.current?.focus());
  },[open]);
  const toggle=(key:string)=>{
    setEdited(true);
    setIds(prev=>prev.includes(key)?prev.filter(v=>v!==key):[...prev,key]);
    input.current?.focus();
  };
  const option=(o:SupervisorOption)=><button type="button" className={style.option} key={o.value}
    aria-pressed={ids.includes(o.value)} onClick={()=>toggle(o.value)}>
    <span>{o.label}{!showGroups&&<small>{o.description}</small>}</span>
    {ids.includes(o.value)&&<Check size={16} aria-hidden="true"/>}
  </button>;
  return <div className={"form-field form-field--wide org-supervisor-picker "+style.root} ref={anchor}>
    {(open || ids.length>0) && <span className="org-supervisor-label">{label}</span>}
    <MagnifyingGlass size={18} aria-hidden="true" />
    <div className={style.control}>
      {ids.map(v=>{
        const name=all.find(o=>o.value===v)?.label??"Ngoài phạm vi";
        return <span key={v}>{name}<button type="button" aria-label={"Bỏ "+name} onClick={()=>toggle(v)}><X size={13}/></button></span>;
      })}
      <input ref={input} type="text" aria-label={label} autoComplete="off" role="combobox" aria-haspopup="dialog"
        aria-expanded={open} aria-controls={open?id:undefined} placeholder={open?"Vị trí hoặc người có quyền giám sát công việc phòng ban này":ids.length?"":label}
        value={query} onClick={()=>setOpen(true)} onChange={e=>{
          setQuery(e.target.value);setOpen(true);setShowGroups(false);
          if(!e.target.value.trim())setFilters([]);
        }} onKeyDown={e=>{
          if(e.key==="Enter"||e.key==="ArrowDown"){
            e.preventDefault();
            if(!open)setOpen(true);
            else if(e.key==="Enter"&&searching&&!showGroups&&users.length===1){toggle(users[0].value);reset();}
            else menu.current?.querySelector<HTMLElement>("summary, section button")?.focus();
          }
        }}/>
    </div>
    {open&&<div ref={menu} id={id} role="dialog" aria-label={label} className={style.menu} style={{height}}>
      <div className={style.tabs}>
        <button type="button" aria-pressed={!showGroups} onClick={()=>setShowGroups(false)}>Tất cả</button>
        <button type="button" aria-pressed={showGroups} onClick={()=>setShowGroups(true)}>Nhóm người dùng ({groups.length})</button>
      </div>
      {!showGroups&&searching&&<>
        <div className={style.filters}>{kinds.map(kind=><button key={kind} type="button" aria-pressed={filters.includes(kind)}
          onClick={()=>setFilters(prev=>prev.includes(kind)?prev.filter(v=>v!==kind):[...prev,kind])}>
          {filters.includes(kind)&&<Check size={12}/>}{kind}</button>)}</div>
        <div className={style.query}><span>Kết quả cho <strong>{query}</strong></span><button type="button" onClick={()=>{reset();input.current?.focus();}}>Xóa tìm kiếm</button></div>
      </>}
      <section className={style.results} aria-label="Kết quả giám sát">
        {showGroups?groups.map(option):searching?users.map(option):Array.from(departments,([name,people])=>
          <details key={name}><summary><CaretDown size={14}/>{name} ({people.length})</summary>{people.map(option)}</details>)}
        {!(showGroups?groups.length:searching?users.length:departments.size)&&<p role="status">Không tìm thấy dữ liệu phù hợp.</p>}
      </section>
    </div>}
    {edited && <>
      <input type="hidden" name="supervisorsConfigured" value="1" />
      {ids.map(v => <input type="hidden" key={v} name="supervisorIds" value={v} />)}
    </>}
  </div>;
}
