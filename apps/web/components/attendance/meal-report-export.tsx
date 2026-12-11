"use client";
import {Export} from "@/lib/icons";
import styles from "./attendance-subreport.module.css";
import {Button} from "@/components/ui/primitives";
export function MealReportExport({rows,headers,fileName,compact=false,sheetName="Công ăn",label}:{compact?:boolean;rows:(string|number|null)[][];headers:string[];fileName:string;sheetName?:string;label?:string}){
  async function save(){
    const ExcelJS=await import("exceljs");const workbook=new ExcelJS.Workbook();const sheet=workbook.addWorksheet(sheetName);
    sheet.addRow(headers);rows.forEach(row=>sheet.addRow(row));sheet.getRow(1).font={bold:true};
    const bytes=await workbook.xlsx.writeBuffer();const url=URL.createObjectURL(new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));const a=document.createElement("a");a.href=url;a.download=fileName;a.click();URL.revokeObjectURL(url);
  }
  return <Button variant={compact?"text":"secondary"} className={compact?styles.toolButton:undefined} onClick={()=>void save()}>{compact?<><Export size={16} aria-hidden="true"/>{label??"Export"}</>:label??"Export trang"}</Button>;
}
