"use client";
import {fixedHrOptions,trialTemplateFilterRank} from "@/lib/attendance-template-hr-fields";
import {useEffect,useId,useRef,useState} from "react";
import {Button} from "@/components/ui/primitives";
import {FormSelect,useFloatingMenu} from "@/components/ui/form-controls";
import {TemplateDateCondition} from "./template-date-condition";
import {conditionOptions} from "@/lib/attendance-condition-options";
import {TemplateCustomCondition,customConditionOperators} from "./template-custom-condition";
import {TemplatePicker} from "./template-picker";
import {activeRosterConditions} from "@/lib/attendance-template-roster";
import {bindAssignmentPickerDismissal} from "@/components/hcns/assignment-picker-dismissal";
import {TEMPLATE_FILTER_FIELDS,FILTER_STATUS_LABELS,filterDefinition,filterOperators,filterNeedsValue,filterValue,filterValueLabel,type TemplateFilterField} from "@/lib/attendance-template-filters";
import type {TemplatePerson,TemplateCondition,TemplateConditionGroup,AttendanceTemplateInput,TemplateCatalogs,TemplateCustomField} from "@/lib/attendance-template-types";
import css from "./attendance-template.module.css";

const legacyFields=[{value:"department",key:"departmentIds"},{value:"position",key:"positionIds"},{value:"jobTitle",key:"jobTitleIds"}] as const;
export const emptyCondition=(field:TemplateCondition["field"]):TemplateCondition=>({field,operator:filterOperators(field)[0].value,ids:field==="currentDate"?["","-","0"]:[]});
export function legacyConditionGroups(draft:Pick<AttendanceTemplateInput,"criteriaGroups"|"departmentIds"|"positionIds"|"jobTitleIds"|"matchMode">):TemplateConditionGroup[]{
  if(draft.criteriaGroups?.length)return draft.criteriaGroups;
  const conditions=legacyFields.map(({value,key})=>({field:value,operator:"in",ids:draft[key]}));
  const filled=conditions.filter(c=>c.ids.length);
  return draft.matchMode==="or"&&filled.length?filled.map(condition=>({conditions:[condition]})):[{conditions}];
}
export function compactConditionGroups(groups:TemplateConditionGroup[]):TemplateConditionGroup[]{
  return activeRosterConditions(groups);
}
function ConditionFieldPicker({label,onSelect,disabled,fields,customFields=[]}:{label:string;onSelect:(field:TemplateCondition["field"],ref?:string)=>void;disabled:boolean;fields?:TemplateFilterField[];customFields?:TemplateCustomField[]}){
  const [open,setOpen]=useState(false),[search,setSearch]=useState("");
  const anchor=useRef<HTMLDivElement>(null),menu=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),id=useId();
  useFloatingMenu(open,anchor,menu,360);
  useEffect(()=>{if(open&&anchor.current)return bindAssignmentPickerDismissal(document,anchor.current,()=>setOpen(false),()=>trigger.current?.focus());},[open]);
  const matching:[...Array<{value:TemplateCondition["field"];label:string;ref?:string}>]=[
    ...TEMPLATE_FILTER_FIELDS.filter(field=>fields?fields.includes(field.value):!("hr" in field&&field.hr)).map(field=>({value:field.value,label:field.label})),
    ...customFields.filter(field=>field.active).map(field=>({value:"customField" as const,label:field.label,ref:field.ref}))
  ].filter(field=>field.label.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi"))).sort((a,b)=>trialTemplateFilterRank(a.label)-trialTemplateFilterRank(b.label));
  return <div className={css.conditionFieldPicker} ref={anchor}><button ref={trigger} type="button" className="form-control leave-control" aria-label={label} aria-controls={id} aria-expanded={open} aria-haspopup="dialog" disabled={disabled} onClick={()=>{setSearch("");setOpen(!open);}}>+ Điều kiện</button>{open&&<div id={id} ref={menu} className={`form-select-menu leave-reason-menu form-menu-floating ${css.conditionFieldMenu}`} role="dialog" aria-label="Chọn trường điều kiện"><input autoFocus type="search" className="request-catalog-search" aria-label="Tìm trường điều kiện" placeholder="Tìm kiếm" value={search} onChange={e=>setSearch(e.target.value)}/><div role="listbox" aria-label="Các trường điều kiện">{matching.map(field=><button key={field.ref??field.value} type="button" role="option" aria-selected={false} className="form-select-option leave-reason-option" onClick={()=>{onSelect(field.value,field.ref);setOpen(false);trigger.current?.focus();}}>{field.label}</button>)}{!matching.length&&<p className={css.fieldHelp}>Không tìm thấy điều kiện phù hợp.</p>}</div></div>}</div>;
}
export function TemplateConditions({people,value,onChange,label="Đối tượng áp dụng",required=false,catalogs,fields,customFields=[],subjectOnly=false}:{people:TemplatePerson[];value:TemplateConditionGroup[];onChange:(v:TemplateConditionGroup[])=>void;label?:string;required?:boolean;catalogs?:TemplateCatalogs;fields?:TemplateFilterField[];customFields?:TemplateCustomField[];subjectOnly?:boolean}){
  const groups=value.length?value:[{conditions:[emptyCondition("department"),emptyCondition("position"),...(required?[emptyCondition("jobTitle")]:[])]}];
  const update=(i:number,conditions:TemplateCondition[])=>onChange(groups.map((group,index)=>index===i?{conditions}:group));
  const options=(field:TemplateCondition["field"])=>{
    // A saved filter may target a category with no current employees.
    const fixed=Object.entries(fixedHrOptions[field]??{}).map(([value,label])=>({value,label}));
    if(field==="hrGender")return fixed;
    if(field==="hrDigitalContract")return [{value:"0",label:"Không"},{value:"1",label:"Có"}];
    const catalog=field==="department"||field==="managedDepartment"?catalogs?.departments:field==="position"?catalogs?.positions:field==="jobTitle"?catalogs?.jobTitles:field==="hrMinimumWageRegion"?catalogs?.minimumWageRegions:undefined;
    const available=catalog?catalog.map(reference=>({value:reference.id,label:reference.name})):field==="status"?Object.entries(FILTER_STATUS_LABELS).map(([value,label])=>({value,label})):Array.from(new Map(people.flatMap(p=>{const v=filterValue(p,field),values=Array.isArray(v)?v:v?[v]:[];return values.map(value=>[value,{value,label:filterValueLabel(p,field,value)}] as const);})).values()).sort((a,b)=>a.label.localeCompare(b.label,"vi"));
    return fixed.length?[...fixed,...available.filter(item=>!fixed.some(option=>option.value===item.value))]:available;
  };
  return <div className={css.conditionBuilder}><strong>{label}{required?" *":""}</strong><p className="sr-only">VÀ trong cùng nhóm · HOẶC giữa các nhóm.</p>
    {groups.map((group,i)=><div role="group" aria-label={`Nhóm điều kiện ${i+1}`} key={i} className={css.conditionGroup}>
      {i>0&&<span className={css.orLabel}>HOẶC</span>}
      {group.conditions.map((condition,j)=>{if(condition.field==="customField")return <TemplateCustomCondition key={j} group={i} index={j} condition={condition} field={customFields.find(field=>field.ref===condition.ids[0])} onChange={next=>update(i,group.conditions.map((c,k)=>k===j?next:c))} onRemove={()=>update(i,group.conditions.filter((_,k)=>k!==j))}/>;const field=filterDefinition(condition.field),fieldLabel=field?.label??condition.field;const change=(ids:string[])=>update(i,group.conditions.map((c,k)=>k===j?{...c,ids}:c));return <div role="group" aria-label={`Điều kiện ${j+1}: ${fieldLabel}`} key={j} className={css.conditionLine}>
       <div className={css.conditionHeading}><span>{fieldLabel}</span><FormSelect floating ariaLabel={`Toán tử nhóm ${i+1}, dòng ${j+1}`} menuLabel="Toán tử" placeholder="Chọn toán tử" value={condition.operator} options={conditionOptions(condition.field,condition.operator)} onValueChange={operator=>update(i,group.conditions.map((c,k)=>k===j?{...c,operator,ids:field?.kind==="date"||field?.kind==="number"||!filterNeedsValue(operator)?[]:c.ids}:c))}/><Button variant="text" aria-label={`Bỏ điều kiện nhóm ${i+1}, dòng ${j+1}`} onClick={()=>update(i,group.conditions.filter((_,k)=>k!==j))}>×</Button></div>
       {field?.kind==="catalog"&&filterNeedsValue(condition.operator)&&<TemplatePicker multiple label={`Chọn ${fieldLabel.toLowerCase()}`} placeholder={condition.field==="managedDepartment"?"Chọn phòng ban":(condition.field==="position"||Object.hasOwn(fixedHrOptions,condition.field))&&!subjectOnly?"Chọn nhiều":undefined} options={options(condition.field)} value={condition.ids} onChange={change}/>}
       {field?.kind==="text"&&filterNeedsValue(condition.operator)&&<input className="form-control" type="text" aria-label={`${fieldLabel} (nhóm ${i+1}, dòng ${j+1})`} placeholder="Từ khóa" maxLength={200} value={condition.ids[0]??""} onChange={e=>change([e.target.value])}/>}
       {field?.kind==="number"&&filterNeedsValue(condition.operator)&&<div className={css.conditionDates}><input className="form-control" type="number" step="any" aria-label={`${fieldLabel}${condition.operator==="between"?" từ":""} (nhóm ${i+1}, dòng ${j+1})`} placeholder="Giá trị" value={condition.ids[0]??""} onChange={e=>change(condition.operator==="between"?[e.target.value,condition.ids[1]??""]:[e.target.value])}/>{condition.operator==="between"&&<input className="form-control" type="number" step="any" aria-label={`${fieldLabel} đến (nhóm ${i+1}, dòng ${j+1})`} placeholder="Đến" value={condition.ids[1]??""} onChange={e=>change([condition.ids[0]??"",e.target.value])}/>}</div>}
       {field?.kind==="relativeDate"&&<div className={css.conditionRelativeDate}><FormSelect floating ariaLabel={`Trường ngày so sánh (nhóm ${i+1}, dòng ${j+1})`} menuLabel="Trường ngày" placeholder="Chọn một" value={condition.ids[0]??""} options={TEMPLATE_FILTER_FIELDS.filter(f=>f.kind==="date"&&(fields?fields.includes(f.value):!("hr" in f&&f.hr))).map(f=>({value:f.value as string,label:f.label as string})).concat(customFields.filter(field=>field.kind==="date"&&field.active).map(field=>({value:"custom:"+field.ref,label:field.label})))} onValueChange={v=>change([v,condition.ids[1]??"-",condition.ids[2]??"0"])}/><FormSelect floating ariaLabel={`Cộng trừ ngày (nhóm ${i+1}, dòng ${j+1})`} menuLabel="Cộng / trừ" placeholder="Chọn" value={condition.ids[1]??"-"} options={[{value:"+",label:"+"},{value:"-",label:"−"}]} onValueChange={v=>change([condition.ids[0]??"",v,condition.ids[2]??"0"])}/><label className={css.conditionDayOffset}><input className="form-control" type="number" min={0} max={36500} step={1} aria-label={`Số ngày (nhóm ${i+1}, dòng ${j+1})`} value={condition.ids[2]??"0"} onChange={e=>change([condition.ids[0]??"",condition.ids[1]??"-",e.target.value])}/><span aria-hidden="true">ngày</span></label></div>}
       {field?.kind==="date"&&<TemplateDateCondition operator={condition.operator} values={condition.ids} label={`${fieldLabel} (nhóm ${i+1}, dòng ${j+1})`} set={change}/>}
       {field?.kind!=="relativeDate"&&field?.kind!=="date"&&!filterNeedsValue(condition.operator)&&<input className="form-control" aria-label={`${fieldLabel} (nhóm ${i+1}, dòng ${j+1}): Giá trị không áp dụng`} disabled/>}
      </div>;})}
      <div className={css.conditionActions}><ConditionFieldPicker fields={subjectOnly?legacyFields.map(field=>field.value):fields} customFields={subjectOnly?[]:customFields} label={`Thêm điều kiện nhóm ${i+1}`} disabled={group.conditions.length>=30} onSelect={(field,ref)=>update(i,[...group.conditions,ref?{field:"customField",operator:customConditionOperators(customFields.find(field=>field.ref===ref)!)[0]?.value??"unsupported",ids:[ref]}:emptyCondition(field)])}/><Button disabled={groups.length>=20} variant="secondary" onClick={()=>onChange([...groups,{conditions:[]}])}>Hoặc</Button>{groups.length>1&&<Button variant="text" onClick={()=>onChange(groups.filter((_,k)=>k!==i))}>Xóa nhóm</Button>}</div>
    </div>)}
  </div>;
}
