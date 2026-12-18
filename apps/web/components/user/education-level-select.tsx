"use client";
import {useEffect,useState} from "react";
import {FormSelect} from "@/components/ui/form-controls";
import {listCategoryAction} from "@/lib/personnel-category-actions";
import {educationLevelNames} from "@/lib/employee-profile-display";

// HR-24: "Trình độ" comes from Cài đặt hồ sơ → Trình độ học vấn; profiles keep the name as text.
// With an empty catalog the field stays free text, as before.
export function EducationLevelSelect({name,value,defaultValue="",onValueChange,label="Trình độ",floating=true,className}:{name?:string;value?:string;defaultValue?:string;onValueChange?:(value:string)=>void;label?:string;floating?:boolean;className?:string}){
 const [internal,setInternal]=useState(defaultValue),selected=value??internal;
 const [names,setNames]=useState<string[]|null>(null);
 useEffect(() => {
   let active = true;
   void listCategoryAction("degree").then(result => {
     if (active) setNames(result.ok ? educationLevelNames(result.data.items) : []);
   });
   return () => { active = false; };
 }, []);
 const change=(next:string)=>{if(value===undefined)setInternal(next);onValueChange?.(next);};
 const hidden=name?<input type="hidden" name={name} value={selected}/>:null;
 if(names!==null&&!names.length)return <>{hidden}<input className={className??"form-control"} aria-label={label} placeholder={label} value={selected} maxLength={200} onChange={event=>change(event.target.value)}/></>;
 const options=(names??[]).map(item=>({value:item,label:item}));
 if(selected&&!options.some(option=>option.value===selected))options.push({value:selected,label:selected});
 return <>{hidden}<FormSelect floating={floating} registeredOnly ariaLabel={label} menuLabel={label} placeholder={names===null?"Đang tải…":"Chọn trình độ"} value={selected} disabled={names===null} options={options} onValueChange={change}/></>;
}
