"use client";
import Link from "next/link";
import {Eye} from "@/lib/icons";
import {useAttendanceToolsMenu} from "./attendance-tools-menu";
import styles from "./attendance-subreport.module.css";

export function TemplateReportSwitch({template,month,q,detail,options,templateSearch}:{template:string;month:string;q:string;detail:boolean;options:{id:string;name:string}[];templateSearch:string}) {
  const {ref,onAction}=useAttendanceToolsMenu();
  const preserved={month,q,...(detail?{tab:"detail"}:{})};
  return <details className={styles.templateMenu} ref={ref} onClick={event=>{if((event.target as Element).closest("a"))onAction(event);}}>
    <summary><Eye size={16} aria-hidden="true"/>Xem theo</summary>
    <div className={styles.templateOptions}>
      <form action="/user/attendance/timesheet/boards"><input type="hidden" name="template" value={template}/>{Object.entries(preserved).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>)}<input name="templateSearch" aria-label="Tìm mẫu bảng công" placeholder="Tìm mẫu bảng công" defaultValue={templateSearch}/><button type="submit">Tìm</button></form>
      <Link href={`/user/attendance/timesheet?${new URLSearchParams(preserved)}`}>Toàn bộ công ty</Link>
      {options.map(option=><Link key={option.id} aria-current={option.id===template?"page":undefined} href={`/user/attendance/timesheet/boards?${new URLSearchParams({...preserved,template:option.id})}`}>{option.name}</Link>)}
      <Link href="/user/attendance/timesheet/boards">Danh sách mẫu bảng công</Link>
    </div>
  </details>;
}
