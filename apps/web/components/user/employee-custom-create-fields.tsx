"use client";
import {useEffect,useId,useState} from "react";
import {CaretDown} from "@/lib/icons";
import {getEmployeeFields} from "@/lib/employee-field-actions";
import type {EmployeeField,EmployeeFieldValue} from "@/lib/employee-fields";
import {EmployeeCustomValueInput} from "./employee-custom-value-input";
import css from "./employee-custom-create-fields.module.css";

export function EmployeeCustomCreateFields({disabled,onReady,onInvalid}:{disabled:boolean;onReady:(ready:boolean)=>void;onInvalid:()=>void}){
 const id=useId(),[collapsed,setCollapsed]=useState(false),[revision,setRevision]=useState(0);
 const [data,setData]=useState<{fields:EmployeeField[];values:EmployeeFieldValue[]}|null>(null),[error,setError]=useState("");
 useEffect(()=>{
  let alive=true;onReady(false);
  void getEmployeeFields().then(result=>{
   if(!alive)return;
   if(!result.ok){
    if(result.status===403){setData({fields:[],values:[]});setError("");onReady(true);return;}
    setError(result.error);return;
   }
   const fields=result.data.canWriteValues?result.data.items.filter(field=>field.active):[];
   setData({fields,values:fields.map(field=>({fieldId:field.id,fieldVersion:field.version,version:0,value:field.defaultValue??null}))});
   setError("");onReady(true);
  });
  return()=>{alive=false;};
 },[onReady,revision]);
 if(data&&!data.fields.length&&!error)return null;
 return <section className={collapsed?"personnel-create-section is-collapsed":"personnel-create-section"} aria-label="Trường tùy biến" onInvalidCapture={()=>{setCollapsed(false);onInvalid();}}>
  <h2><button className="personnel-create-section-toggle" type="button" aria-controls={id} aria-expanded={!collapsed} onClick={()=>setCollapsed(value=>!value)}><CaretDown size={16} weight="duotone" aria-hidden="true"/><span>Trường tùy biến</span></button></h2>
  <div className={`personnel-create-section-body ${css.fields}`} id={id} hidden={collapsed}>
   {error?<p role="alert" className="account-dialog-error">{error}<button type="button" className="text-button" onClick={()=>{setError("");setRevision(value=>value+1);}}>Thử lại</button></p>:!data?<p role="status">Đang tải trường tùy biến…</p>:data.fields.map(field=><div key={field.id} className={css.field} data-type={field.type} data-required={field.required}>{field.type!=="monthyear"&&<label>{field.name}{field.required&&" *"}</label>}<EmployeeCustomValueInput field={field} value={data.values.find(value=>value.fieldId===field.id)?.value} onChange={value=>setData(current=>current?{...current,values:current.values.map(row=>row.fieldId===field.id?{...row,value}:row)}:current)} disabled={disabled}/>{field.hint&&<small>{field.hint}</small>}</div>)}
  </div>
  {data&&data.fields.length>0&&<input type="hidden" name="customFieldsJson" value={JSON.stringify({values:data.values})}/>}
 </section>;
}
