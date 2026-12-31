"use client";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {FormCheckbox} from "@/components/ui/form-controls";
import {Tag} from "@/lib/icons";
import {getEmployeeLabelsAction,type EmployeeLabel} from "@/lib/employee-labels-actions";
import {personnelLabelIds,personnelListHref,type PersonnelListQuery} from "@/lib/personnel-list-query";
import css from "./employee-labels.module.css";
export function EmployeeLabelFilter({query}:{query:PersonnelListQuery}){
 const router=useRouter(),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),[open,setOpen]=useState(false),[items,setItems]=useState<EmployeeLabel[]|null>(null),[ids,setIds]=useState(personnelLabelIds(query.labelIds)),[all,setAll]=useState(query.labelMode==="all"),[error,setError]=useState("");
 useEffect(()=>{if(!open)return;let active=true;void getEmployeeLabelsAction().then(result=>{if(!active)return;if(!result.ok){setError(result.error);return;}setItems(result.data.items);});const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false);};const escape=(event:KeyboardEvent)=>{if(event.key==="Escape"){setOpen(false);trigger.current?.focus();}};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);return()=>{active=false;document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};},[open]);
 return <div ref={root} className={css.filter}><button ref={trigger} type="button" className="text-button" aria-expanded={open} aria-label="Lọc theo nhãn" onClick={()=>{setIds(personnelLabelIds(query.labelIds));setAll(query.labelMode==="all");setError("");setOpen(!open);}}><Tag size={16} aria-hidden="true"/><span>Nhãn</span>{query.labelIds?` (${query.labelIds.split(",").length})`:""}</button>{open&&<div className={css.filterMenu} role="group" aria-label="Lọc theo nhãn">{error?<p role="alert" className={css.error}>{error}</p>:items===null?<p>Đang tải…</p>:<><div className={css.filterOptions}>{items.map(item=><FormCheckbox key={item.id} label={item.name} checked={ids.includes(item.id)} onChange={()=>setIds(current=>current.includes(item.id)?current.filter(id=>id!==item.id):[...current,item.id])}/>)}</div><FormCheckbox label={'Lọc nhãn theo điều kiện "và"'} checked={all} onChange={()=>setAll(!all)}/><button className="primary-button" type="button" onClick={()=>{setOpen(false);router.push(personnelListHref({...query,page:1,labelIds:ids.join(","),labelMode:all?"all":"any"}));}}>Lọc theo nhãn đã chọn</button></>}</div>}</div>;
}
