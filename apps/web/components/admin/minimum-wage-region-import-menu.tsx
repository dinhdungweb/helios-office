"use client";
import type {Route} from "next";
import Link from "next/link";
import {useId} from "react";
import {UploadSimple} from "@/lib/icons";
import css from "./shift-import.module.css";

export const regionImportPath="/admin/settings/minimum-wage-regions/import";

// HR-40: same two entries as Trial's Import menu on Lương tối thiểu vùng.
export function MinimumWageRegionImportMenu({className}:{className?:string}){
 const id=useId();
 return <>
  <button className={className} type="button" popoverTarget={id} onClick={event=>{
   const box=event.currentTarget.getBoundingClientRect(),menu=document.getElementById(id);
   if(menu){menu.style.top=box.bottom+"px";menu.style.right=Math.max(8,innerWidth-box.right)+"px";}
  }}><UploadSimple size={15}/>Import</button>
  <div className={css.menu} id={id} popover="auto">
   <Link href={regionImportPath as Route}>Import lương tối thiểu vùng</Link>
   <Link href={`${regionImportPath}?history=1` as Route}>Xem lịch sử import lương tối thiểu vùng</Link>
  </div>
 </>;
}

export async function exportMinimumWageRegions(items:{name:string;amount:string;active:boolean;creatorName?:string|null}[]){
 const ExcelJS=await import("exceljs");
 const book=new ExcelJS.Workbook(),sheet=book.addWorksheet("Sheet1");
 sheet.columns=[{header:"Người tạo",width:24},{header:"Tiêu đề",width:32},{header:"Số tiền",width:18},{header:"Trạng thái",width:18}];
 for(const item of items)sheet.addRow([item.creatorName??null,item.name,Number(item.amount),item.active?"Hoạt động":"Không hoạt động"]);
 sheet.getColumn(3).numFmt="#,##0.##";
 // Same workbook style as the shift export.
 const edge={style:"thin" as const};
 sheet.eachRow((row,index)=>row.eachCell({includeEmpty:true},cell=>{
  cell.font={name:"Arial",size:11,bold:index===1};
  cell.border={top:edge,bottom:edge,left:edge,right:edge};
  cell.alignment={horizontal:index===1?"center":"left",vertical:"middle",wrapText:true};
 }));
 const url=URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
 const link=document.createElement("a");link.href=url;link.download="Danh sách lương tối thiểu vùng.xlsx";link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
