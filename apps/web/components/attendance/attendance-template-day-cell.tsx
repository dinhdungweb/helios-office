"use client";
import {createPortal} from "react-dom";
import {useCallback,useRef,useState} from "react";
import type {TemplateReport} from "@/lib/attendance-template-types";
import {templateCellDisplay} from "@/lib/attendance-template-cell-display";
import {AttendanceDayDrawer} from "./attendance-day-drawer";
import css from "./attendance-subreport.module.css";
type Cell=TemplateReport["items"][number]["cells"][number];
export function AttendanceTemplateDayCell({cell,today,employee,locked,columns}:{cell:Cell|undefined;today:string;employee:TemplateReport["items"][number]["employee"];locked:boolean;columns:NonNullable<TemplateReport["formulaColumns"]>}){
 const origin=useRef<HTMLButtonElement>(null),[open,setOpen]=useState<{x:number;y:number}|null>(null);
 const close=useCallback(()=>{setOpen(null);origin.current?.focus();},[]);
 const content=templateCellDisplay(cell,today);
 const figure=<>{content.text}{content.symbols.map(symbol=><sup key={symbol}>{symbol}</sup>)}</>;
 return <><span className={css.templateDay} data-tone={content.tone}>{cell?.result?.id?<button type="button" ref={origin} aria-label={`${employee.fullName}, ${cell.date.split("-").reverse().join("/")}: ${content.text}${content.symbols.join(" ")}, xem dữ liệu chấm công`} onClick={event=>{const rect=event.currentTarget.getBoundingClientRect();setOpen({x:rect.left,y:rect.bottom});}}>{figure}</button>:figure}{cell?.result&&columns.map(column=><small className={css.formulaValue} key={column.scope+column.key} title={column.description}>{column.label}: {cell.formulaValues?.[column.scope+"!"+column.key]??"—"}</small>)}</span>{open&&cell?.result?.id&&createPortal(<AttendanceDayDrawer reportCell={cell} dayId={cell.result.id} calculatedAt={cell.result.calculatedAt} penalties={cell.penalties} penaltyMinutes={cell.result} anchor={open} positionName={employee.position?.name} canEdit={false} locked={locked} onClose={close} onChanged={()=>{}} leaveBreakdown={{leave:cell.leave}}/>,document.body)}</>;
}
