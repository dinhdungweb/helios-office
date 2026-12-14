"use client";
import {useState} from "react";
import {salaryFilterInput,salaryFilterDisplay} from "@/lib/attendance-template-money";
import {Button} from "@/components/ui/primitives";
import {FormSelect} from "@/components/ui/form-controls";
import {TemplateDateCondition} from "./template-date-condition";
import {dateConditionOptions,keywordConditionOptions,keepSelectedOperator} from "@/lib/attendance-condition-options";
import {EmployeeCustomValueInput} from "@/components/user/employee-custom-value-input";
import {emptyEmployeeField} from "@/lib/employee-fields";
import {filterNeedsValue,filterOperators} from "@/lib/attendance-template-filters";
import type {TemplateCondition,TemplateCustomField} from "@/lib/attendance-template-types";
import css from "./attendance-template.module.css";

export function customConditionOperators(field:TemplateCustomField){
 if(field.kind==="unsupported")return [];
 if(field.kind==="date")return dateConditionOptions;
 if(field.kind==="text")return keywordConditionOptions;
 if(field.ref==="builtin:positionSalary")return filterOperators("tenureYears").filter(o=>o.value!=="notEmpty");
 if(field.kind==="catalog"&&field.multiple)return [...filterOperators("department").slice(0,2),{value:"all",label:"và"},...filterOperators("department").slice(2)];
 if(field.kind==="time"||field.kind==="monthyear")return [...filterOperators("startDate").filter(option=>["eq","before","after","between","empty","notEmpty"].includes(option.value))];
 return filterOperators(field.kind==="number"?"tenureYears":field.kind==="catalog"?"department":"code");
}
export function TemplateCustomCondition({condition,field,index,group,onChange,onRemove}:{condition:TemplateCondition;field?:TemplateCustomField;index:number;group:number;onChange:(condition:TemplateCondition)=>void;onRemove:()=>void}){
 const [editing,setEditing]=useState<number|null>(null);
 const salary=field?.ref==="builtin:positionSalary";
 const ids=condition.ids.slice(1),ref=condition.ids[0],label=field?.label??"Trường tùy chỉnh không còn tồn tại";
 const set=(values:string[])=>onChange({...condition,ids:[ref,...values]});
 const aria=`${label} (nhóm ${group+1}, dòng ${index+1})`;
 return <div role="group" aria-label={`Điều kiện ${index+1}: ${label}`} className={css.conditionLine}>
  <div className={css.conditionHeading}><span>{label}</span>{field&&field.kind!=="unsupported"&&<FormSelect floating ariaLabel={`Toán tử nhóm ${group+1}, dòng ${index+1}`} menuLabel="Toán tử" placeholder="Chọn toán tử" value={condition.operator} options={keepSelectedOperator(customConditionOperators(field),condition.operator,field.kind==="date"?filterOperators("startDate"):field.kind==="text"?filterOperators("code"):[])} onValueChange={operator=>onChange({...condition,operator,ids:[ref]})}/>}<Button variant="text" aria-label={`Bỏ điều kiện nhóm ${group+1}, dòng ${index+1}`} onClick={onRemove}>×</Button></div>
  {field?.kind==="unsupported"&&<input className="form-control" aria-label={`${label}: Không hỗ trợ tìm kiếm`} placeholder="Không hỗ trợ tìm kiếm" disabled/>}
  {field?.kind==="date"&&<TemplateDateCondition operator={condition.operator} values={ids} label={aria} set={set}/>}
  {field&&field.kind!=="date"&&field.kind!=="unsupported"&&!filterNeedsValue(condition.operator)&&<input className="form-control" aria-label={`${aria}: Giá trị không áp dụng`} disabled/>}
  {!field&&<p role="alert" className={css.error}>Kiểm tra cấu hình trường hoặc bỏ điều kiện này.</p>}
  {field&&field.kind!=="date"&&field.kind!=="unsupported"&&filterNeedsValue(condition.operator)&&<>
   {field.kind==="catalog"?<EmployeeCustomValueInput searchIcon={field.type==="country"} field={{...emptyEmployeeField(field.referenceType?field.referenceType==="user"?"users":field.referenceType==="department"?"department":"objects":"options"),name:label,placeholder:field.placeholder??"",multiple:true,objectType:field.referenceType??null,options:field.options}} value={ids} onChange={value=>set(Array.isArray(value)?value.map(String):value?[String(value)]:[])}/>:
   field.kind==="text"&&field.type==="text"?<textarea className="form-control" aria-label={aria} maxLength={200} placeholder="Từ khóa" value={ids[0]??""} onChange={e=>set([e.target.value])}/>:
   <div className={css.conditionDates}>{Array.from({length:condition.operator==="between"?2:1},(_,i)=><input key={i} className="form-control" aria-label={`${aria}${i?" đến":""}`} type={field.kind==="time"?"time":field.kind==="monthyear"?"month":"text"} inputMode={field.kind==="number"?"decimal":"text"} maxLength={200} placeholder={salary?"":field.kind==="number"?"Giá trị":"Từ khóa"}
     value={salary&&editing!==i?salaryFilterDisplay(ids[i]??""):ids[i]??""}
     onFocus={()=>setEditing(i)} onBlur={()=>setEditing(null)}
     onChange={event=>{
       const raw=salary?salaryFilterInput(event.target.value):event.target.value;
       set(condition.operator==="between"?[i===0?raw:ids[0]??"",i===1?raw:ids[1]??""]:[raw]);
     }}/>)}</div>}
  </>}
 </div>;
}
