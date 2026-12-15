"use client";
import Link from "next/link";
import {FileImport} from "@/lib/icons";
import {useAttendanceToolsMenu} from "./attendance-tools-menu";
import {TIMESHEET_IMPORTS,type TimesheetImportType} from "./timesheet-imports";
import css from "./timesheet.module.css";
const types:TimesheetImportType[]=["attendance-punches","attendance-workdays","attendance-punch-logs","attendance-overtime-hours","attendance-day-fields"];
export function AttendanceTemplateImportMenu({id,month,canImport,locked}:{id:string;month:string;canImport:boolean;locked:boolean}){
 const {ref,onAction}=useAttendanceToolsMenu();
 if(!canImport)return null;
 if(locked)return <button type="button" className={css.action} disabled><FileImport size={15} aria-hidden/>Import</button>;
 return <details className={css.viewMenu} ref={ref} onClick={onAction}><summary><FileImport size={15} aria-hidden/>Import</summary><div>{types.map(type=><Link key={type} href={`/user/attendance/timesheet/import?type=${type}&month=${month}&template=${id}`}>{TIMESHEET_IMPORTS[type].title}</Link>)}<Link href={`/user/attendance/timesheet/import?type=overtime_opening&month=${month}&template=${id}`}>Import số dư giờ làm thêm lũy kế</Link></div></details>;
}
