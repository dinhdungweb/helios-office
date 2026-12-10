"use client";

import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import { FormSelect } from "@/components/ui/form-controls";
import { SlidersHorizontal } from "@/lib/icons";
import { useAttendanceToolsMenu } from "./attendance-tools-menu";
import css from "./attendance-list-layout.module.css";

export type ListColumn = { key: string; label: string; width: number; required?: boolean; sort?: string };

export function useAttendanceListLayout(columns: readonly ListColumn[]) {
  const params = useSearchParams();
  const hidden = new Set((params.get("hide") ?? "").split(","));
  const isHidden = (key: string) => columns.some(c => c.key === key && !c.required) && hidden.has(key);
  const minWidth = columns.filter(c => !isHidden(c.key)).reduce((sum,c)=>sum+c.width, 50);
  const query = (changes: Record<string,string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key,value] of Object.entries(changes)) { if(value) next.set(key,value); else next.delete(key); }
    return next.toString();
  };
  return { isHidden, minWidth, query, sort: columns.some(c=>c.sort&&c.sort===params.get("sort")) ? params.get("sort")! : "", order: params.get("order") === "asc" ? "asc" as const : "desc" as const };
}

export function AttendanceListLayout({columns, path, fallbackSort, fallbackOrder="desc"}:{columns:readonly ListColumn[];path:string;fallbackSort:string;fallbackOrder?:"asc"|"desc"}) {
  const router=useRouter();
  const view=useAttendanceListLayout(columns);
  const {ref}=useAttendanceToolsMenu();
  const change=(changes:Record<string,string>)=>router.replace(`${path}?${view.query(changes)}` as Route);
  return <details ref={ref} className={css.menu}>
    <summary aria-label="Tùy chọn bảng" title="Sắp xếp và cột hiển thị"><SlidersHorizontal size={18} aria-hidden="true"/></summary>
    <div className={css.panel}>
      <strong>Sắp xếp danh sách</strong>
      <FormSelect ariaLabel="Sắp xếp theo" menuLabel="Sắp xếp theo" placeholder="Chọn cột" value={view.sort||fallbackSort} options={columns.filter(c=>c.sort).map(c=>({value:c.sort!,label:c.label}))} onValueChange={sort=>change({sort,order:view.sort?view.order:fallbackOrder,page:"1"})}/>
      <FormSelect ariaLabel="Thứ tự sắp xếp" menuLabel="Thứ tự" placeholder="Chọn thứ tự" value={view.sort?view.order:fallbackOrder} options={[{value:"asc",label:"Tăng dần"},{value:"desc",label:"Giảm dần"}]} onValueChange={order=>change({sort:view.sort||fallbackSort,order,page:"1"})}/>
      <strong>Cột hiển thị</strong>
      {columns.map(c=><label key={c.key} className={css.column}><input type="checkbox" checked={!view.isHidden(c.key)} disabled={c.required} onChange={e=>change({hide:columns.filter(other=>other.key===c.key?!e.target.checked:view.isHidden(other.key)).map(other=>other.key).join(",")})}/>{c.label}</label>)}
      <button type="button" className={css.reset} onClick={()=>change({sort:"",order:"",hide:"",page:"1"})}>Khôi phục mặc định</button>
    </div>
  </details>;
}
