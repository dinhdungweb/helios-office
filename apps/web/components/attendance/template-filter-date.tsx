"use client";
import {useId,useRef} from "react";
import {FormDatePicker} from "@/components/ui/form-controls";
import {templateDateInputIso,templateDateInputLabel} from "@/lib/attendance-template-date-input";
import css from "./attendance-template.module.css";

// Trial permits typing a date as well as picking it. Retain an incomplete or
// invalid draft in the condition so validation cannot silently save an old date.
export function TemplateFilterDate({ariaLabel,value,min,placeholder="dd/mm/yyyy",onValueChange}:{ariaLabel:string;value:string;min?:string;placeholder?:string;onValueChange:(value:string)=>void}){
 const root=useRef<HTMLDivElement>(null),errorId=useId(),iso=templateDateInputIso(value),lower=min?templateDateInputIso(min):null;
 const invalid=Boolean(value&&(!iso||lower&&iso<lower));
 return <div className={css.filterDate} ref={root}>
  <input className="form-control" type="text" aria-label={ariaLabel} placeholder={placeholder} maxLength={10} autoComplete="off" aria-invalid={invalid||undefined} aria-describedby={invalid?errorId:undefined} value={templateDateInputLabel(value)} onChange={event=>onValueChange(templateDateInputIso(event.target.value)??event.target.value)} onKeyDown={event=>{if(event.key==="ArrowDown"||event.key==="Enter"){event.preventDefault();root.current?.querySelector('button')?.click();}}}/>
  <FormDatePicker floating ariaLabel={`Mở lịch: ${ariaLabel}`} placeholder="dd/mm/yyyy" value={iso??""} min={lower??undefined} yearRange={{from:1900,to:2199}} onValueChange={onValueChange}/>
  {invalid&&<span id={errorId} className="sr-only">Nhập ngày hợp lệ theo định dạng dd/mm/yyyy{lower?" và không trước ngày bắt đầu":""}.</span>}
 </div>;
}
