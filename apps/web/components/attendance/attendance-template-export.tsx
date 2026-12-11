"use client";
import {useState} from "react";
import {Export} from "@/lib/icons";
import {getAttendanceTemplateExport} from "@/lib/attendance-template-actions";
import {attendanceTemplateExport} from "@/lib/attendance-template-export";
import css from "./attendance-subreport.module.css";
export function AttendanceTemplateExport({id,month,q,filter=""}:{id:string;month:string;q:string;filter?:string}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function save(){
  setBusy(true);setError("");
  try{
   const result=await getAttendanceTemplateExport(id,month,q,filter);
   if(!result.ok){setError(result.error);return;}
   const {headers,rows}=attendanceTemplateExport(result.data);
   const ExcelJS=await import("exceljs"),workbook=new ExcelJS.Workbook(),sheet=workbook.addWorksheet("Bảng chấm công");
   sheet.addRow(headers);rows.forEach(row=>sheet.addRow(row));sheet.getRow(1).font={bold:true};
   const bytes=await workbook.xlsx.writeBuffer(),url=URL.createObjectURL(new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
   const anchor=document.createElement("a");anchor.href=url;anchor.download=`bang-cong-${month}.xlsx`;anchor.click();URL.revokeObjectURL(url);
  }catch{setError("Không xuất được bảng công. Vui lòng thử lại.");}finally{setBusy(false);}
 }
 return <><button type="button" className={css.toolButton} disabled={busy} onClick={()=>void save()}><Export size={16} aria-hidden/>{busy?"Đang xuất…":"Export"}</button>{error&&<span role="alert">{error}</span>}</>;
}
