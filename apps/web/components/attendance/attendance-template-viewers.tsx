"use client";
import {useState} from "react";
import {Button} from "@/components/ui/primitives";
import {FormSelect} from "@/components/ui/form-controls";
import type {TemplatePerson,TemplateViewerRule} from "@/lib/attendance-template-types";
import css from "./attendance-template.module.css";
const modes=[{value:"all",label:"Tất cả"},{value:"company",label:"Công ty"},{value:"branch",label:"Chi nhánh"},{value:"department",label:"Phòng ban"}];
export function AttendanceTemplateViewers({people,value,onChange}:{people:TemplatePerson[];value:TemplateViewerRule[];onChange:(rows:TemplateViewerRule[])=>void}){
  const [search,setSearch]=useState("");
  const rows=value.length?value:[{employeeId:"",mode:"all" as const}];
  const edit=(index:number,change:Partial<TemplateViewerRule>)=>onChange(rows.map((row,i)=>i===index?{...row,...change}:row));
  return <div className={css.viewerRows}><label className={css.viewerSearch}><span>Tìm người xem</span><input type="search" aria-label="Tìm người xem theo mã hoặc tên" placeholder="Nhập mã hoặc tên nhân sự" value={search} onChange={event=>setSearch(event.target.value)}/></label><div className={css.viewerLabels}><span>Quyền xem bảng chấm công</span><span>Xem theo</span></div>{rows.map((row,index)=><div className={css.viewerRow} key={index}><FormSelect floating ariaLabel={`Người xem dòng ${index+1}`} menuLabel="Chọn người xem" placeholder="Chọn…" value={row.employeeId} options={people.filter(person=>person.id===row.employeeId||(!rows.some(r=>r.employeeId===person.id)&&`${person.code} ${person.fullName}`.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")))).map(person=>({value:person.id,label:`${person.code} · ${person.fullName}`}))} onValueChange={employeeId=>edit(index,{employeeId})}/><FormSelect floating ariaLabel={`Xem theo dòng ${index+1}`} menuLabel="Xem theo" placeholder="Chọn…" value={row.mode} options={modes} onValueChange={mode=>edit(index,{mode:mode as TemplateViewerRule["mode"]})}/><Button variant="text" aria-label={`Bỏ người xem dòng ${index+1}`} onClick={()=>onChange(rows.filter((_,i)=>i!==index))}>×</Button></div>)}<Button variant="text" aria-label="Thêm người xem" onClick={()=>onChange([...rows,{employeeId:"",mode:"all"}])}>＋</Button></div>;
}
