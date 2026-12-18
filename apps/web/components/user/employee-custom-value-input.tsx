"use client";
import {useEffect,useId,useRef,useState} from "react";
import {FormCheckbox,FormDatePicker,FormSelect} from "@/components/ui/form-controls";
import {FormInput} from "@/components/ui/primitives";
import {FormTimePicker} from "@/components/ui/form-time-picker";
import {FormMonthPicker} from "@/components/ui/form-month-picker";
import {RichNoteEditor} from "@/components/ui/rich-note-editor";
import {TemplatePicker} from "@/components/attendance/template-picker";
import {Plus,X} from "@/lib/icons";
import {searchEmployeeFieldReferences} from "@/lib/employee-field-actions";
import {employeeFieldCatalog,employeeFieldMany,employeeFieldReference,type EmployeeFieldDefinition} from "@/lib/employee-fields";
import css from "../admin/employee-fields.module.css";

// WF-05: work process forms look people up through their own endpoint, not the HR one.
export type ReferenceSearch=(type:NonNullable<EmployeeFieldDefinition["objectType"]>,q:string,ids?:string[])=>ReturnType<typeof searchEmployeeFieldReferences>;

function ReferenceInput({field,value,onChange,disabled,search=searchEmployeeFieldReferences}:{field:EmployeeFieldDefinition;value:unknown;onChange:(value:unknown)=>void;disabled:boolean;search?:ReferenceSearch}){
 const many=employeeFieldMany(field),selected=(Array.isArray(value)?value:value?[value]:[]).map(String);
 const type=field.type==="user"||field.type==="users"?"user":field.type==="department"?"department":field.objectType??"employee";
 const [query,setQuery]=useState(""),[matches,setMatches]=useState<{value:string;label:string}[]>([]),[known,setKnown]=useState<Record<string,string>>({}),[loading,setLoading]=useState(false),[error,setError]=useState("");
 const sequence=useRef(0),selectedKey=selected.join(",");
 useEffect(()=>{
  if(!selectedKey)return;
  let alive=true;const ids=selectedKey.split(",");
  search(type,"",ids).then(result=>{
   if(!alive)return;
   if(!result.ok){setError(result.error);setKnown(current=>({...current,...Object.fromEntries(ids.map(id=>[type+":"+id,current[type+":"+id]??"Không tải được tên"]))}));return;}
   const names=new Map(result.data.map(row=>[row.id,row.name]));
   setKnown(current=>({...current,...Object.fromEntries(ids.map(id=>[type+":"+id,names.get(id)??"Không còn truy cập được"]))}));
  }).catch(()=>{if(alive){setError("Không tải được tên đối tượng. Thử lại sau.");setKnown(current=>({...current,...Object.fromEntries(ids.map(id=>[type+":"+id,current[type+":"+id]??"Không tải được tên"]))}));}});
  return()=>{alive=false;};
 },[type,selectedKey,search]);
 useEffect(()=>{
  if(disabled)return;
  const current=++sequence.current;let alive=true;
  const timer=setTimeout(()=>{setLoading(true);setError("");search(type,query).then(result=>{
   if(!alive||current!==sequence.current)return;setLoading(false);
   if(!result.ok){setError(result.error);return;}
   const options=result.data.map(row=>({value:row.id,label:row.name}));setMatches(options);setKnown(known=>({...known,...Object.fromEntries(options.map(row=>[type+":"+row.value,row.label]))}));
  }).catch(()=>{if(alive&&current===sequence.current){setLoading(false);setError("Không tải được danh sách. Thử lại sau.");}});},200);
  return()=>{alive=false;clearTimeout(timer);};
 },[query,type,disabled,search]);
 const options=[...matches,...selected.filter(id=>!matches.some(row=>row.value===id)).map(id=>({value:id,label:known[type+":"+id]??"Đang tải…"}))];
 return <TemplatePicker label={field.name} placeholder={field.placeholder||"Chọn..."} value={selected} options={options} multiple={many} onChange={ids=>onChange(many?ids:ids[0]??null)} onSearchChange={setQuery} loading={loading} error={error} disabled={disabled}/>;
}

export function EmployeeCustomValueInput({field,value,onChange,disabled=false,searchIcon=false,searchReferences}:{field:EmployeeFieldDefinition;value:unknown;onChange:(value:unknown)=>void;disabled?:boolean;searchIcon?:boolean;searchReferences?:ReferenceSearch}){
 const inputId=useId();
 const scalar=typeof value==="string"||typeof value==="number"?String(value):"";
 if(employeeFieldReference(field.type))return <ReferenceInput field={field} value={value} onChange={onChange} disabled={disabled} search={searchReferences}/>;
 if(field.type==="tableplus"){
  const rows=Array.isArray(value)?value as Record<string,unknown>[]:[];
  const update=(index:number,key:string,next:unknown)=>onChange(rows.map((row,i)=>i===index?{...row,[key]:next}:row));
  return <div className={css.tableValues}><div className={css.tableScroll}><table><thead><tr>{field.children.map(child=><th key={child.id}>{child.name}{child.required&&" *"}</th>)}{!disabled&&<th aria-label="Thao tác"/>}</tr></thead><tbody>{rows.map((row,index)=><tr key={index}>{field.children.map(child=><td key={child.id}><EmployeeCustomValueInput field={child} value={row[child.id!]} onChange={next=>update(index,child.id!,next)} disabled={disabled} searchReferences={searchReferences}/></td>)}{!disabled&&<td><button className="icon-button" type="button" aria-label={`Xóa dòng ${index+1} ${field.name}`} onClick={()=>onChange(rows.filter((_,i)=>i!==index))}><X size={16}/></button></td>}</tr>)}</tbody></table></div>{!disabled&&rows.length<200&&<button className="icon-button" type="button" aria-label={`Thêm dòng ${field.name}`} onClick={()=>onChange([...rows,Object.fromEntries(field.children.map(child=>[child.id!,child.defaultValue??null]))])}><Plus size={18}/></button>}</div>;
 }
 if(employeeFieldCatalog(field.type)){
  const options=field.options.map(option=>({value:option.value,label:option.label,description:option.description}));
  if(field.type==="checkbox")return <div className={css.checklist}>{options.map(option=><FormCheckbox key={option.value} disabled={disabled} label={option.label} checked={Array.isArray(value)&&value.includes(option.value)} onChange={event=>onChange(event.target.checked?[...(Array.isArray(value)?value:[]),option.value]:(Array.isArray(value)?value:[]).filter(id=>id!==option.value))}/>)}</div>;
  if(field.type==="radio")return <div className={css.checklist}>{options.map(option=><label key={option.value}><input type="radio" disabled={disabled} name={`custom-${inputId}`} value={option.value} checked={scalar===option.value} onChange={()=>onChange(option.value)}/>{option.label}</label>)}</div>;
  return <TemplatePicker label={field.name} value={(Array.isArray(value)?value:value?[value]:[]).map(String)} options={options} multiple={employeeFieldMany(field)} searchIcon={searchIcon} disabled={disabled} placeholder={field.placeholder||"Chọn một"} onChange={ids=>onChange(employeeFieldMany(field)?ids:ids[0]??null)}/>;
 }
 if(field.type==="date")return <FormDatePicker ariaLabel={field.name} placeholder={field.placeholder||"dd/mm/yyyy"} value={scalar} onValueChange={onChange} disabled={disabled} required={field.required} yearRange={{from:1900,to:2199}}/>;
 if(field.type==="time")return disabled?<FormInput aria-label={field.name} value={scalar} disabled/>:<FormTimePicker ariaLabel={field.name} value={scalar} onValueChange={onChange} required={field.required}/>;
 if(field.type==="monthyear")return <FormMonthPicker label={field.name} currentYear={scalar?Number(scalar.slice(0,4)):new Date().getFullYear()} value={scalar?scalar.slice(5)+"/"+scalar.slice(0,4):""} onChange={next=>onChange(next?next.slice(3)+"-"+next.slice(0,2):null)} disabled={disabled} required={field.required}/>;
 if(field.type==="month")return <FormSelect ariaLabel={field.name} menuLabel={field.name} placeholder={field.placeholder||"Chọn tháng"} value={scalar} onValueChange={onChange} options={Array.from({length:12},(_,i)=>({value:String(i+1),label:String(i+1)}))} disabled={disabled}/>;
 if(field.type==="editor")return <RichNoteEditor label={field.name} value={scalar} onChange={onChange} disabled={disabled}/>;
 if(field.type==="text")return <textarea className="form-input" aria-label={field.name} value={scalar} onChange={event=>onChange(event.target.value)} placeholder={field.placeholder} maxLength={4000} required={field.required} disabled={disabled} rows={3}/>;
 return <FormInput aria-label={field.name} value={scalar} onChange={event=>onChange(event.target.value)} placeholder={field.placeholder} maxLength={4000} required={field.required} disabled={disabled} inputMode={["integer","real","money"].includes(field.type)?"decimal":"text"}/>;
}
