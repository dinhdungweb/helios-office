"use client";
import {Button} from "@/components/ui/primitives";
export function MealReportExport({rows,headers,fileName}:{rows:(string|number|null)[][];headers:string[];fileName:string}){
  async function save(){
    const ExcelJS=await import("exceljs");const workbook=new ExcelJS.Workbook();const sheet=workbook.addWorksheet("Công ăn");
    sheet.addRow(headers);rows.forEach(row=>sheet.addRow(row));sheet.getRow(1).font={bold:true};
    const bytes=await workbook.xlsx.writeBuffer();const url=URL.createObjectURL(new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));const a=document.createElement("a");a.href=url;a.download=fileName;a.click();URL.revokeObjectURL(url);
  }
  return <Button onClick={()=>void save()}>Export trang</Button>;
}
