"use client";
import type {Route} from "next";
import Link from "next/link";
import {useId} from "react";
import {UploadSimple} from "@/lib/icons";
import type {CategoryItem,CategoryKind} from "@/lib/personnel-category-types";
import {CATEGORIES,importPath} from "./personnel-category-config";
import css from "./shift-import.module.css";

// HR-24/HR-40: the two entries of Trial's Import menu on each Cài đặt hồ sơ catalog.
export function PersonnelCategoryImportMenu({kind,className}:{kind:CategoryKind;className?:string}){
 const id=useId();
 return <>
  <button className={className} type="button" popoverTarget={id} onClick={event=>{
   const box=event.currentTarget.getBoundingClientRect(),menu=document.getElementById(id);
   if(menu){menu.style.top=box.bottom+"px";menu.style.right=Math.max(8,innerWidth-box.right)+"px";}
  }}><UploadSimple size={15}/>Import</button>
  <div className={css.menu} id={id} popover="auto">
   <Link href={importPath(kind) as Route}>{CATEGORIES[kind].importLabel}</Link>
   <Link href={`${importPath(kind)}?history=1` as Route}>{CATEGORIES[kind].historyLabel}</Link>
  </div>
 </>;
}

export async function exportCategory(kind:CategoryKind,items:CategoryItem[]){
 const config=CATEGORIES[kind],ExcelJS=await import("exceljs");
 const book=new ExcelJS.Workbook(),sheet=book.addWorksheet("Sheet1");
 sheet.columns=config.exportColumns.map(({header,width})=>({header,width}));
 for(const item of items)sheet.addRow(config.exportColumns.map(column=>column.value(item)));
 config.exportColumns.forEach((column,index)=>{if(column.numFmt)sheet.getColumn(index+1).numFmt=column.numFmt;});
 // Same workbook style as the shift export.
 const edge={style:"thin" as const};
 sheet.eachRow((row,index)=>row.eachCell({includeEmpty:true},cell=>{
  cell.font={name:"Arial",size:11,bold:index===1};
  cell.border={top:edge,bottom:edge,left:edge,right:edge};
  cell.alignment={horizontal:index===1?"center":"left",vertical:"middle",wrapText:true};
 }));
 const url=URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
 const link=document.createElement("a");link.href=url;link.download=config.exportFile;link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
