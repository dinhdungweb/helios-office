"use client";
import Link from "next/link";
import {useId} from "react";
import {UploadSimple} from "@/lib/icons";
import board from "./shift-settings-board.module.css";
import css from "./shift-import.module.css";

const path="/user/attendance/settings/shifts/import";
const historyHref="/user/attendance/settings/shifts/import?history=1";

export function ShiftImportMenu(){
  const id=useId();
  return <>
    <button className={board.tool} type="button" popoverTarget={id} onClick={e=>{
      const box=e.currentTarget.getBoundingClientRect(),menu=document.getElementById(id);
      if(menu){menu.style.top=box.bottom+"px";menu.style.right=Math.max(8,innerWidth-box.right)+"px";}
    }}><UploadSimple size={15}/>Import</button>
    <div className={css.menu} id={id} popover="auto">
      <Link href={path}>Import ca làm việc</Link>
      <Link href={historyHref}>Xem lịch sử import ca làm việc</Link>
    </div>
  </>;
}
