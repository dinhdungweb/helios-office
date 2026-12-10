"use client";
import {useState} from "react";
import {Button} from "@/components/ui/primitives";
import {FormSelect} from "@/components/ui/form-controls";
import {AssignmentMultiSelect} from "@/components/hcns/assignment-multi-select";
import type {TemplatePerson,TemplateCondition,TemplateConditionGroup,AttendanceTemplateInput} from "@/lib/attendance-template-types";
import css from "./attendance-template.module.css";

const fields=[{value:"department",label:"Phòng ban"},{value:"position",label:"Vị trí"},{value:"jobTitle",label:"Chức vụ"}] as const;
export const emptyCondition=(field:TemplateCondition["field"]):TemplateCondition=>({field,operator:"in",ids:[]});
export function legacyConditionGroups(draft:Pick<AttendanceTemplateInput,"criteriaGroups"|"departmentIds"|"positionIds"|"jobTitleIds"|"matchMode">):TemplateConditionGroup[]{
  if(draft.criteriaGroups?.length)return draft.criteriaGroups;
  const conditions=fields.map(({value})=>({field:value,operator:"in" as const,ids:draft[value==="department"?"departmentIds":value==="position"?"positionIds":"jobTitleIds"]}));
  const filled=conditions.filter(c=>c.ids.length);
  return draft.matchMode==="or"&&filled.length?filled.map(condition=>({conditions:[condition]})):[{conditions}];
}
export function compactConditionGroups(groups:TemplateConditionGroup[]):TemplateConditionGroup[]{
  return groups.map(group=>({conditions:group.conditions.filter(c=>c.ids.length)})).filter(group=>group.conditions.length);
}
export function matchesTemplateConditions(person:TemplatePerson,groups:TemplateConditionGroup[]):boolean{
  const active=compactConditionGroups(groups);
  return !active.length||active.some(group=>group.conditions.every(c=>c.ids.includes(person[c.field]?.id??"") === (c.operator==="in")));
}
export function TemplateConditions({people,value,onChange,label="Đối tượng áp dụng",required=false}:{people:TemplatePerson[];value:TemplateConditionGroup[];onChange:(v:TemplateConditionGroup[])=>void;label?:string;required?:boolean}){
  const [addField,setAddField]=useState<Record<number,string>>({});
  const groups=value.length?value:[{conditions:fields.map(field=>emptyCondition(field.value))}];
  const update=(i:number,conditions:TemplateCondition[])=>onChange(groups.map((group,index)=>index===i?{conditions}:group));
  const options=(field:TemplateCondition["field"])=>Array.from(new Map(people.flatMap(p=>p[field]?[[p[field]!.id,p[field]!] as const]:[])).values()).map(x=>({value:x.id,label:x.name}));
  return <div className={css.conditionBuilder}><strong>{label}{required?" *":""}</strong><p className={css.fieldHelp}>VÀ trong cùng nhóm · HOẶC giữa các nhóm.</p>
    {groups.map((group,i)=><div role="group" aria-label={`Nhóm điều kiện ${i+1}`} key={i} className={css.conditionGroup}>
      {i>0&&<span className={css.orLabel}>HOẶC</span>}
      {group.conditions.map((condition,j)=><div role="group" aria-label={`Điều kiện ${j+1}: ${fields.find(f=>f.value===condition.field)?.label}`} key={j} className={css.conditionLine}><div className={css.conditionHeading}><span>{fields.find(f=>f.value===condition.field)?.label}</span><FormSelect floating ariaLabel={`Toán tử nhóm ${i+1}, dòng ${j+1}`} menuLabel="Toán tử" placeholder="Chọn toán tử" value={condition.operator} options={[{value:"in",label:"thuộc"},{value:"notIn",label:"không thuộc"}]} onValueChange={operator=>update(i,group.conditions.map((c,k)=>k===j?{...c,operator:operator as TemplateCondition["operator"]}:c))}/><Button variant="text" aria-label={`Bỏ điều kiện nhóm ${i+1}, dòng ${j+1}`} onClick={()=>update(i,group.conditions.filter((_,k)=>k!==j))}>×</Button></div>
       <AssignmentMultiSelect label={`Chọn ${fields.find(f=>f.value===condition.field)?.label.toLowerCase()}`} options={options(condition.field)} value={condition.ids} onChange={ids=>update(i,group.conditions.map((c,k)=>k===j?{...c,ids}:c))}/></div>)}
      <div className={css.conditionActions}><FormSelect floating ariaLabel={`Thêm điều kiện nhóm ${i+1}`} menuLabel="Thêm điều kiện" placeholder="+ Điều kiện" value={addField[i]??""} options={fields.map(f=>({...f}))} onValueChange={field=>{setAddField(s=>({...s,[i]:""}));if(group.conditions.length<12)update(i,[...group.conditions,emptyCondition(field as TemplateCondition["field"])]);}}/><Button disabled={groups.length>=20} variant="secondary" onClick={()=>onChange([...groups,{conditions:[]}])}>Hoặc</Button>{groups.length>1&&<Button variant="text" onClick={()=>onChange(groups.filter((_,k)=>k!==i))}>Xóa nhóm</Button>}</div>
    </div>)}
  </div>;
}
