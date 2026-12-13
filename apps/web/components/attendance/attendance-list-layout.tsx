"use client";

import { useState, useTransition } from "react";
import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import { FormSelect } from "@/components/ui/form-controls";
import { SlidersHorizontal } from "@/lib/icons";
import { useAttendanceToolsMenu } from "./attendance-tools-menu";
import css from "./attendance-list-layout.module.css";

export type ListColumn = { key: string; label: string; width: number; required?: boolean; sort?: string; defaultHidden?: boolean };

export function useAttendanceListLayout(columns: readonly ListColumn[], prefix = "") {
  const params = useSearchParams();
  const hidden = new Set(params.has(prefix+"hide") ? params.get(prefix+"hide")!.split(",") : columns.filter(({ defaultHidden }) => defaultHidden).map(({ key }) => key));
  const isHidden = (key: string) => columns.some(c => c.key === key && !c.required) && hidden.has(key);
  const minWidth = columns.filter(c => !isHidden(c.key)).reduce((sum,c)=>sum+c.width, 50);
  const query = (changes: Record<string,string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key,value] of Object.entries(changes)) { if(value) next.set(prefix+key,value); else next.delete(prefix+key); }
    return next.toString();
  };
  return { isHidden, minWidth, query, sort: columns.some(c=>c.sort&&c.sort===params.get(prefix+"sort")) ? params.get(prefix+"sort")! : "", order: params.get(prefix+"order") === "asc" ? "asc" as const : "desc" as const };
}

export function AttendanceListLayout({columns, path, fallbackSort, fallbackOrder="desc", reorder=false, savePreference, prefix=""}:{prefix?:string;columns:readonly ListColumn[];path:string;fallbackSort:string;fallbackOrder?:"asc"|"desc";reorder?:boolean;savePreference?:(query:string)=>Promise<boolean>}) {
  const router=useRouter();
  const view=useAttendanceListLayout(columns, prefix);
  const {ref}=useAttendanceToolsMenu();
  const params=useSearchParams();
  const preferred=(params.get(prefix+"columns") ?? "").split(",");
  const [saving, startSaving]=useTransition();
  const [saveMessage, setSaveMessage]=useState("");
  const ordered=reorder ? [...columns].sort((left,right)=>{
    const rank=(key:string)=>preferred.includes(key)?preferred.indexOf(key):preferred.length+columns.findIndex((column)=>column.key===key);
    return rank(left.key)-rank(right.key);
  }) : columns;
  const change=(changes:Record<string,string>)=>router.replace(`${path}?${view.query(changes)}` as Route);
  return <details ref={ref} className={css.menu}>
    <summary aria-label="Tùy chọn bảng" title="Sắp xếp và cột hiển thị"><SlidersHorizontal size={18} aria-hidden="true"/></summary>
    <div className={css.panel}>
      <strong>Sắp xếp danh sách</strong>
      <FormSelect ariaLabel="Sắp xếp theo" menuLabel="Sắp xếp theo" placeholder="Chọn cột" value={view.sort||fallbackSort} options={columns.filter(c=>c.sort).map(c=>({value:c.sort!,label:c.label}))} onValueChange={sort=>change({sort,order:view.sort?view.order:fallbackOrder,page:"1"})}/>
      <FormSelect ariaLabel="Thứ tự sắp xếp" menuLabel="Thứ tự" placeholder="Chọn thứ tự" value={view.sort?view.order:fallbackOrder} options={[{value:"asc",label:"Tăng dần"},{value:"desc",label:"Giảm dần"}]} onValueChange={order=>change({sort:view.sort||fallbackSort,order,page:"1"})}/>
      <strong>Cột hiển thị</strong>
      {ordered.map((column, index) => <div key={column.key} className={css.columnRow}>
        <label className={css.column}><input type="checkbox" checked={!view.isHidden(column.key)} disabled={column.required} onChange={event=>{
          const keys = columns.filter(other=>other.key===column.key?!event.target.checked:view.isHidden(other.key)).map(other=>other.key);
          change({hide:keys.join(",") || (columns.some(({ defaultHidden }) => defaultHidden) ? "none" : "")});
        }}/>{column.label}</label>
        {reorder && !view.isHidden(column.key) && !column.required && ([-1, 1] as const).map((step) => {
          const target = ordered.findIndex((other, position) => (
            step === 1 ? position > index : position < index && !ordered.slice(position + 1, index).some(({ key }) => !view.isHidden(key))
          ) && !view.isHidden(other.key) && !other.required);
          return <button key={step} type="button" className={css.move} disabled={target < 0}
            aria-label={`Đưa cột ${column.label} ${step < 0 ? "lên" : "xuống"}`} onClick={() => {
              const keys = ordered.map(({ key }) => key);
              [keys[index], keys[target]] = [keys[target], keys[index]];
              change({ columns: keys.join(",") });
            }}>{step < 0 ? "↑" : "↓"}</button>;
        })}
      </div>)}
      <button type="button" className={css.reset} onClick={()=>change({sort:"",order:"",hide:"",...(reorder?{columns:""}:{}),...(savePreference?{layout:"default"}:{}),page:"1"})}>Khôi phục mặc định</button>
      {savePreference && <button className={css.reset} type="button" disabled={saving} onClick={() => {
        setSaveMessage("");
        startSaving(async () => setSaveMessage(await savePreference(params.toString()) ? "Đã lưu tùy chọn." : "Chưa lưu được tùy chọn."));
      }}>Lưu tùy chọn</button>}
      {saveMessage && <small role="status">{saveMessage}</small>}
    </div>
  </details>;
}
