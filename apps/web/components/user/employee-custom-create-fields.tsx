"use client";

import {useEffect,useId,useState} from "react";
import {CaretDown} from "@/lib/icons";
import {getEmployeeCustomValues,getEmployeeFields} from "@/lib/employee-field-actions";
import type {EmployeeCustomValues,EmployeeFieldValue} from "@/lib/employee-fields";
import {isTypedField,profileCustomValues} from "@/lib/employee-profile-custom";
import css from "./employee-custom-create-fields.module.css";
import {EmployeeProfileFieldInputs} from "./employee-profile-field-inputs";

async function loadProfileFields(employeeId?:string) {
  if (employeeId) return getEmployeeCustomValues(employeeId);
  const result = await getEmployeeFields();
  if (!result.ok) return result;
  const fields = result.data.canWriteValues ? result.data.items.filter(field => field.active) : [];
  return {ok:true as const, data:{
    fields, canManage:true, referenceLabels:{},
    values: fields.map(field => ({fieldId:field.id, fieldVersion:field.version, version:0, value:field.defaultValue ?? null}))
  }};
}

export function EmployeeCustomCreateFields({employeeId,disabled,onReady,onInvalid}:{
  employeeId?:string; disabled:boolean; onReady:(ready:boolean)=>void; onInvalid?:()=>void
}){
  const id=useId(), [collapsed,setCollapsed]=useState(false), [revision,setRevision]=useState(0);
  const [data,setData]=useState<EmployeeCustomValues|null>(null), [error,setError]=useState("");
  const [values,setValues]=useState<EmployeeFieldValue[]>([]);
  useEffect(()=>{
    let alive=true;
    onReady(false);
    void loadProfileFields(employeeId).then(result=>{
      if(!alive)return;
      if(!result.ok){
        if(result.status===403 || (employeeId && result.status===404)){
          setData({fields:[],values:[],referenceLabels:{},canManage:false});
          onReady(true);
          return;
        }
        setError(result.error);
        return;
      }
      setData(result.data);
      setValues(result.data.values);
      onReady(true);
    });
    return()=>{alive=false;};
  },[employeeId,onReady,revision]);
  if(data&&(!data.canManage || !data.fields.some(isTypedField)))return null;
  const payload=data && profileCustomValues(data.fields,values);
  const changed=data && (!employeeId || JSON.stringify(payload)!==JSON.stringify(profileCustomValues(data.fields,data.values)));
  return <section className={[css.group,"personnel-create-section",collapsed && "is-collapsed"].filter(Boolean).join(" ")}
    aria-label="Trường tùy biến" onInvalidCapture={()=>{setCollapsed(false);onInvalid?.();}}>
    <h2><button className="personnel-create-section-toggle" type="button" aria-controls={id}
      aria-expanded={!collapsed} onClick={()=>setCollapsed(value=>!value)}>
      <CaretDown size={16} weight="duotone" aria-hidden="true"/><span>Trường tùy biến</span>
    </button></h2>
    <div className="personnel-create-section-body" id={id} hidden={collapsed}>
      {error ? <p role="alert" className="account-dialog-error">{error}
        <button type="button" className="text-button" onClick={()=>{setError("");setRevision(value=>value+1);}}>Thử lại</button>
      </p> : !data ? <p role="status">Đang tải trường tùy biến…</p> :
        <EmployeeProfileFieldInputs fields={data.fields} values={values} labels={data.referenceLabels}
          disabled={disabled} onChange={setValues}/>}
    </div>
    {changed && <input type="hidden" name="customFieldsJson" value={JSON.stringify({values:payload})}/>}
  </section>;
}
