"use client";
import {FieldHint} from "@/components/ui/field-hint";
import {FormSelect} from "@/components/ui/form-controls";
import {FormField} from "@/components/ui/primitives";
import {TemplatePicker} from "@/components/attendance/template-picker";
import css from "./employment-reasons.module.css";

// Fields and cells shared by the request reason catalogues.
export type Option={value:string;label:string};
export const yesNo:Option[]=[{value:"yes",label:"Có"},{value:"no",label:"Không"}];
export const reasonDate=new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",day:"2-digit",month:"2-digit",year:"numeric"});
export const namesOf=(ids:string[],rows:{id:string;name:string}[])=>ids.map(id=>rows.find(row=>row.id===id)?.name??"--").join(", ")||"--";
export const person=(name:string|null)=>name?<span className={css.creator} title={name}>{name.split(/\s+/).slice(-2).map(part=>part[0]).join("")}</span>:"--";

export function FieldLabel({text,required,hint}:{text:string;required?:boolean;hint?:string}){
 return <>{text}{required&&<> <b>*</b></>}{hint&&<FieldHint label={text} text={hint}/>}</>;
}

export function Choice({label,required,hint,value,options,disabled,onChange}:{label:string;required?:boolean;hint?:string;value:string;options:Option[];disabled:boolean;onChange:(value:string)=>void}){
 return <FormField className={css.field} label={<FieldLabel text={label} required={required} hint={hint}/>}><FormSelect floating ariaLabel={label} menuLabel={label} placeholder={label} options={options} value={value} onValueChange={onChange} disabled={disabled}/></FormField>;
}

export function Targets({label,hint,placeholder,options,value,disabled,searchIcon,onChange}:{label:string;hint:string;placeholder:string;options:{id:string;name:string}[];value:string[];disabled:boolean;searchIcon?:boolean;onChange:(ids:string[])=>void}){
 return <div className={`${css.pickerField} ${value.length?css.selected:css.hinted}`}><span>{!!value.length&&label}<FieldHint label={label} text={hint}/></span><TemplatePicker label={label} placeholder={value.length?placeholder:label} searchIcon={searchIcon} multiple options={options.map(row=>({value:row.id,label:row.name}))} value={value} onChange={onChange} disabled={disabled}/></div>;
}
