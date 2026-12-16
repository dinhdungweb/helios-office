"use client";
import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import {BookmarkSimple} from "@/lib/icons";
import styles from "./machine-tools.module.css";
export function MachineBookmarks(){
 const ref=useRef<HTMLDivElement>(null);
 const [open,set]=useState(false),[entries,load]=useState<{name:string;href:string}[]>([]),[error,warn]=useState(false);
 useEffect(()=>{
 if(!open)return;
 let live=true;
 const close=(e:Event)=>{if(!ref.current?.contains(e.target as Node))set(false)};
 const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"){set(false);ref.current?.querySelector("button")?.focus()}};
 document.addEventListener("pointerdown",close);document.addEventListener("keydown",escape);
 void fetch("/api/user-preferences/attendance.machine.shortcuts",{cache:"no-store"}).then(r=>{if(!r.ok)throw new Error();return r.json()}).then(data=>{if(live){warn(false);load(Array.isArray(data.value)?data.value.filter((v:{name:string;href:string})=>typeof v?.name==="string"&&typeof v.href==="string"&&(v.href.startsWith("/user/attendance/devices?")||v.href.startsWith("/user/attendance/timesheet/automatic?"))):[])}}).catch(()=>{if(live)warn(true)});
 return()=>{live=false;document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",escape)};
 },[open]);
 return <div className={styles.wrap} ref={ref}><button className="icon-button" type="button" aria-label="Bài đã lưu" aria-expanded={open} onClick={()=>set(!open)}><BookmarkSimple size={18} weight="duotone" aria-hidden="true"/></button>{open&&<div className={styles.menu} data-align="right"><strong>Lối tắt</strong>{error?<p role="alert">Không tải được lối tắt.</p>:entries.length?entries.map(e=><Link key={e.name} href={e.href as import("next").Route} onClick={()=>set(false)}>{e.name} · {e.href.startsWith("/user/attendance/timesheet/")?"Tự động chấm công":"Máy chấm công"}</Link>):<p>Chưa có lối tắt.</p>}</div>}</div>;
}