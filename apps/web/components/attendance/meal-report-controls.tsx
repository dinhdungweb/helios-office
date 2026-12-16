"use client";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {Eye} from "@/lib/icons";
import {FormMonthPicker} from "@/components/ui/form-month-picker";
import styles from "./attendance-subreport.module.css";

type Option={id:string;name:string};
export function MealReportControls({month,mode,selected,q,options,pageCount,loadTemplates,ctab="",filter=""}:{month:string;mode:string;selected:string;q:string;options:Option[];pageCount:number|null;loadTemplates:(page:number)=>Promise<{items:Option[];pageCount:number}>;ctab?:string;filter?:string}){
  const router=useRouter();
  const root=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    // A native details element can be opened before hydration finishes.
    if(root.current?.open)root.current.dispatchEvent(new Event("toggle"));
    const close=(event:PointerEvent)=>{if(root.current&&!root.current.contains(event.target as Node))root.current.open=false;};
    document.addEventListener("pointerdown",close);
    return()=>document.removeEventListener("pointerdown",close);
  },[]);
  const [extra,setExtra]=useState<Option[]>([]);
  const [status,setStatus]=useState<"idle"|"loading"|"done"|"error">("idle");
  const load=async()=>{
    if(status==="loading"||status==="done")return;
    setStatus("loading");
    try{
      const rest:Option[]=[];
      for(let page=pageCount===null?1:2,last=pageCount??1;page<=last;page++){
        const data=await loadTemplates(page);
        rest.push(...data.items);
        if(page===1)last=data.pageCount;
      }
      setExtra(rest);
      setStatus("done");
    }catch{setStatus("error");}
  };
  const choices=Array.from(new Map([...options,...extra].map(item=>[item.id,item])).values());
  const navigate=(nextMonth:string,nextTemplate:string)=>{
    if(root.current)root.current.open=false;
    const params=new URLSearchParams({month:nextMonth,mode,template:nextTemplate,q,...(ctab?{ctab,filter}:{})});
    router.push(`/user/attendance/timesheet/meals?${params}`);
  };
  return <div className={styles.mealControls}>
    <details ref={root} onToggle={e=>{if(e.currentTarget.open)void load()}} className={styles.templateMenu} onKeyDown={event=>{if(event.key==="Escape"&&root.current){event.preventDefault();root.current.open=false;root.current.querySelector("summary")?.focus();}}}>
      <summary><Eye size={16} aria-hidden="true"/>Xem theo</summary>
      <div className={`${styles.templateOptions} ${styles.mealChoices}`}>
        <button type="button" aria-current={!selected?"true":undefined} onClick={()=>navigate(month,"")}>Bảng công toàn bộ công ty</button>
        {choices.map(option=><button key={option.id} type="button" aria-current={selected===option.id?"true":undefined} onClick={()=>navigate(month,option.id)}>{option.name}</button>)}
        {status==="loading"&&<span role="status">Đang tải…</span>}
        {status==="error"&&<button type="button" onClick={load}>Tải lại danh sách bảng công</button>}
      </div>
    </details>
    <FormMonthPicker compact label="Thời gian" currentYear={Number(month.slice(0,4))} value={`${month.slice(5)}/${month.slice(0,4)}`} onChange={value=>{if(/^(0[1-9]|1[0-2])\/(20\d{2}|2100)$/.test(value))navigate(`${value.slice(3)}-${value.slice(0,2)}`,selected);}}/>
  </div>;
}
