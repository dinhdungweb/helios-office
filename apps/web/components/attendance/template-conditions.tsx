"use client";
import {useEffect,useId,useRef,useState} from "react";
import {Button} from "@/components/ui/primitives";
import {FormDatePicker,FormSelect,useFloatingMenu} from "@/components/ui/form-controls";
import {AssignmentMultiSelect} from "@/components/hcns/assignment-multi-select";
import {bindAssignmentPickerDismissal} from "@/components/hcns/assignment-picker-dismissal";
import {TEMPLATE_FILTER_FIELDS,FILTER_STATUS_LABELS,filterDefinition,filterOperators,filterNeedsValue,filterValue,filterValueLabel,matchTemplateFilter,templateFilterToday} from "@/lib/attendance-template-filters";
import type {TemplatePerson,TemplateCondition,TemplateConditionGroup,AttendanceTemplateInput} from "@/lib/attendance-template-types";
import css from "./attendance-template.module.css";

const legacyFields=[{value:"department",key:"departmentIds"},{value:"position",key:"positionIds"},{value:"jobTitle",key:"jobTitleIds"}] as const;
export const emptyCondition=(field:TemplateCondition["field"]):TemplateCondition=>({field,operator:filterOperators(field)[0].value,ids:[]});
export function legacyConditionGroups(draft:Pick<AttendanceTemplateInput,"criteriaGroups"|"departmentIds"|"positionIds"|"jobTitleIds"|"matchMode">):TemplateConditionGroup[]{
  if(draft.criteriaGroups?.length)return draft.criteriaGroups;
  const conditions=legacyFields.map(({value,key})=>({field:value,operator:"in",ids:draft[key]}));
  const filled=conditions.filter(c=>c.ids.length);
  return draft.matchMode==="or"&&filled.length?filled.map(condition=>({conditions:[condition]})):[{conditions}];
}
export function compactConditionGroups(groups:TemplateConditionGroup[]):TemplateConditionGroup[]{
  return groups.map(group=>({conditions:group.conditions.filter(c=>!filterNeedsValue(c.operator)||c.ids.some(v=>v.trim()))})).filter(group=>group.conditions.length);
}
export function matchesTemplateConditions(person:TemplatePerson,groups:TemplateConditionGroup[]):boolean{
  const active=compactConditionGroups(groups),today=templateFilterToday();
  return !active.length||active.some(group=>group.conditions.every(c=>matchTemplateFilter(person,c,today)));
}
function ConditionFieldPicker({label,onSelect,disabled}:{label:string;onSelect:(field:TemplateCondition["field"])=>void;disabled:boolean}){
  const [open,setOpen]=useState(false),[search,setSearch]=useState("");
  const anchor=useRef<HTMLDivElement>(null),menu=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),id=useId();
  useFloatingMenu(open,anchor,menu,360);
  useEffect(()=>{if(open&&anchor.current)return bindAssignmentPickerDismissal(document,anchor.current,()=>setOpen(false),()=>trigger.current?.focus());},[open]);
  const matching=TEMPLATE_FILTER_FIELDS.filter(f=>f.label.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")));
  return <div className={css.conditionFieldPicker} ref={anchor}><button ref={trigger} type="button" className="form-control leave-control" aria-label={label} aria-controls={id} aria-expanded={open} aria-haspopup="dialog" disabled={disabled} onClick={()=>{setSearch("");setOpen(!open);}}>+ Điều kiện <span aria-hidden>⌄</span></button>{open&&<div id={id} ref={menu} className={`form-select-menu leave-reason-menu form-menu-floating ${css.conditionFieldMenu}`} role="dialog" aria-label="Chọn trường điều kiện"><input autoFocus type="search" className="request-catalog-search" aria-label="Tìm trường điều kiện" placeholder="Tìm kiếm" value={search} onChange={e=>setSearch(e.target.value)}/><div role="listbox" aria-label="Các trường điều kiện">{matching.map(field=><button key={field.value} type="button" role="option" aria-selected={false} className="form-select-option leave-reason-option" onClick={()=>{onSelect(field.value);setOpen(false);trigger.current?.focus();}}>{field.label}</button>)}{!matching.length&&<p className={css.fieldHelp}>Không tìm thấy điều kiện phù hợp.</p>}</div></div>}</div>;
}
export function TemplateConditions({people,value,onChange,label="Đối tượng áp dụng",required=false}:{people:TemplatePerson[];value:TemplateConditionGroup[];onChange:(v:TemplateConditionGroup[])=>void;label?:string;required?:boolean}){
  const groups=value.length?value:[{conditions:legacyFields.map(field=>emptyCondition(field.value))}];
  const update=(i:number,conditions:TemplateCondition[])=>onChange(groups.map((group,index)=>index===i?{conditions}:group));
  const options=(field:TemplateCondition["field"])=>field==="status"?Object.entries(FILTER_STATUS_LABELS).map(([value,label])=>({value,label})):Array.from(new Map(people.flatMap(p=>{const v=filterValue(p,field);return v?[[v,{value:v,label:filterValueLabel(p,field,v)}] as const]:[]})).values()).sort((a,b)=>a.label.localeCompare(b.label,"vi"));
  return <div className={css.conditionBuilder}><strong>{label}{required?" *":""}</strong><p className={css.fieldHelp}>VÀ trong cùng nhóm · HOẶC giữa các nhóm.</p>
    {groups.map((group,i)=><div role="group" aria-label={`Nhóm điều kiện ${i+1}`} key={i} className={css.conditionGroup}>
      {i>0&&<span className={css.orLabel}>HOẶC</span>}
      {group.conditions.map((condition,j)=>{const field=filterDefinition(condition.field),fieldLabel=field?.label??condition.field;const change=(ids:string[])=>update(i,group.conditions.map((c,k)=>k===j?{...c,ids}:c));return <div role="group" aria-label={`Điều kiện ${j+1}: ${fieldLabel}`} key={j} className={css.conditionLine}>
       <div className={css.conditionHeading}><span>{fieldLabel}</span><FormSelect floating ariaLabel={`Toán tử nhóm ${i+1}, dòng ${j+1}`} menuLabel="Toán tử" placeholder="Chọn toán tử" value={condition.operator} options={filterOperators(condition.field)} onValueChange={operator=>update(i,group.conditions.map((c,k)=>k===j?{...c,operator,ids:field?.kind==="date"?[]:c.ids}:c))}/><Button variant="text" aria-label={`Bỏ điều kiện nhóm ${i+1}, dòng ${j+1}`} onClick={()=>update(i,group.conditions.filter((_,k)=>k!==j))}>×</Button></div>
       {field?.kind==="catalog"&&<AssignmentMultiSelect label={`Chọn ${fieldLabel.toLowerCase()}`} options={options(condition.field)} value={condition.ids} onChange={change}/>}
       {field?.kind==="text"&&<input className="form-control" type="text" aria-label={`${fieldLabel} (nhóm ${i+1}, dòng ${j+1})`} placeholder="Từ khóa" maxLength={200} value={condition.ids[0]??""} onChange={e=>change([e.target.value])}/>}
       {field?.kind==="date"&&filterNeedsValue(condition.operator)&&<div className={css.conditionDates}><FormDatePicker floating ariaLabel={`${fieldLabel} từ ngày (nhóm ${i+1}, dòng ${j+1})`} value={condition.ids[0]??""} placeholder="dd/mm/yyyy" onValueChange={v=>change(condition.operator==="between"?[v,condition.ids[1]??""]:[v])}/>{condition.operator==="between"&&<FormDatePicker floating ariaLabel={`${fieldLabel} đến ngày (nhóm ${i+1}, dòng ${j+1})`} value={condition.ids[1]??""} min={condition.ids[0]||undefined} placeholder="dd/mm/yyyy" onValueChange={v=>change([condition.ids[0]??"",v])}/>}</div>}
      </div>;})}
      <div className={css.conditionActions}><ConditionFieldPicker label={`Thêm điều kiện nhóm ${i+1}`} disabled={group.conditions.length>=30} onSelect={field=>update(i,[...group.conditions,emptyCondition(field)])}/><Button disabled={groups.length>=20} variant="secondary" onClick={()=>onChange([...groups,{conditions:[]}])}>Hoặc</Button>{groups.length>1&&<Button variant="text" onClick={()=>onChange(groups.filter((_,k)=>k!==i))}>Xóa nhóm</Button>}</div>
    </div>)}
  </div>;
}
