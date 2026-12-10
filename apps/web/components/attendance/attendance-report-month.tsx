"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {FormMonthPicker} from "@/components/ui/form-month-picker";
export function AttendanceReportMonth({month}:{month:string}){
 const [value,setValue]=useState(month.slice(5)+"/"+month.slice(0,4));
 const iso=/^(0[1-9]|1[0-2])\/(20\d{2}|2100)$/.test(value)?value.slice(3)+"-"+value.slice(0,2):"";
 return <div><input type="hidden" name="month" value={iso}/><FormMonthPicker label="Thời gian" currentYear={Number(month.slice(0,4))} value={value} onChange={setValue}/></div>;
}

export function TemplateReportPeriod({month,template,q,detail}:{month:string;template:string;q:string;detail:boolean}){
 const router=useRouter();
 return <FormMonthPicker compact label="Tháng" currentYear={Number(month.slice(0,4))} value={`${month.slice(5)}/${month.slice(0,4)}`} onChange={value=>{if(!/^(0[1-9]|1[0-2])\/(20\d{2}|2100)$/.test(value))return;const params=new URLSearchParams({template,month:`${value.slice(3)}-${value.slice(0,2)}`,q,...(detail?{tab:"detail"}:{})});router.push(`/user/attendance/timesheet/boards?${params}`);}}/>;
}
