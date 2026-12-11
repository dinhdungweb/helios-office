"use client";
import {useEffect,useRef} from "react";
import {useRouter} from "next/navigation";
import {Eye} from "@/lib/icons";
import {FormMonthPicker} from "@/components/ui/form-month-picker";
import styles from "./attendance-subreport.module.css";

export function MealReportControls({month,mode,selected,q,options,templateSearch,ctab="",filter=""}:{month:string;mode:string;selected:string;q:string;options:{id:string;name:string}[];templateSearch:string;ctab?:string;filter?:string}){
  const router=useRouter();
  const root=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    const close=(event:PointerEvent)=>{if(root.current&&!root.current.contains(event.target as Node))root.current.open=false;};
    document.addEventListener("pointerdown",close);
    return()=>document.removeEventListener("pointerdown",close);
  },[]);
  const navigate=(nextMonth:string,nextTemplate:string)=>{
    if(root.current)root.current.open=false;
    const params=new URLSearchParams({month:nextMonth,mode,template:nextTemplate,q,...(ctab?{ctab,filter}:{})});
    router.push(`/user/attendance/timesheet/meals?${params}`);
  };
  return <div className={styles.mealControls}>
    <details ref={root} className={styles.templateMenu} onKeyDown={event=>{if(event.key==="Escape"&&root.current){event.preventDefault();root.current.open=false;root.current.querySelector("summary")?.focus();}}}>
      <summary><Eye size={16} aria-hidden="true"/>Xem theo</summary>
      <div className={styles.templateOptions}>
        <form><input type="hidden" name="month" value={month}/><input type="hidden" name="mode" value={mode}/><input type="hidden" name="template" value={selected}/><input type="hidden" name="q" value={q}/>{ctab?<><input type="hidden" name="ctab" value={ctab}/><input type="hidden" name="filter" value={filter}/></>:null}<input name="templateSearch" aria-label="Tìm mẫu bảng công" placeholder="Tìm mẫu bảng công" defaultValue={templateSearch}/><button type="submit">Tìm</button></form>
        <button type="button" aria-current={!selected?"true":undefined} onClick={()=>navigate(month,"")}>Toàn bộ công ty</button>
        {options.map(option=><button key={option.id} type="button" aria-current={selected===option.id?"true":undefined} onClick={()=>navigate(month,option.id)}>{option.name}</button>)}
      </div>
    </details>
    <FormMonthPicker compact label="Thời gian" currentYear={Number(month.slice(0,4))} value={`${month.slice(5)}/${month.slice(0,4)}`} onChange={value=>{if(/^(0[1-9]|1[0-2])\/(20\d{2}|2100)$/.test(value))navigate(`${value.slice(3)}-${value.slice(0,2)}`,selected);}}/>
  </div>;
}
