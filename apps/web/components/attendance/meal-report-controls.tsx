"use client";
import { BoardTemplateMenu } from "./board-template-menu";
import {useRouter} from "next/navigation";
import {Eye} from "@/lib/icons";
import {FormMonthPicker} from "@/components/ui/form-month-picker";
import styles from "./attendance-subreport.module.css";

type Option={id:string;name:string};
export function MealReportControls({month,mode,selected,q,options,pageCount,ctab="",filter="",sorting,organization}:{organization?:{departmentId?:string;positionId?:string};sorting?:{sort:string;order:"asc"|"desc"};month:string;mode:string;selected:string;q:string;options:Option[];pageCount:number|null;ctab?:string;filter?:string}){
  const router=useRouter();
  const navigate=(nextMonth:string,nextTemplate:string)=>{
    const params=new URLSearchParams({month:nextMonth,mode,template:nextTemplate,q,...sorting,...organization,...(ctab?{ctab,filter}:{})});
    router.push(`/user/attendance/timesheet/meals?${params}`);
  };
  return <div className={styles.mealControls}>
    <BoardTemplateMenu key={JSON.stringify([options,pageCount])} className={styles.templateMenu} icon={<Eye size={16} aria-hidden="true"/>}
      options={options} pageCount={pageCount} selected={selected} onSelect={id=>router.push(`/user/attendance/timesheet/meals?month=${month}&mode=shift&template=${encodeURIComponent(id)}`)}/>
    <FormMonthPicker compact label="Thời gian" currentYear={Number(month.slice(0,4))} value={`${month.slice(5)}/${month.slice(0,4)}`} onChange={value=>{if(/^(0[1-9]|1[0-2])\/(20\d{2}|2100)$/.test(value))navigate(`${value.slice(3)}-${value.slice(0,2)}`,selected);}}/>
  </div>;
}
