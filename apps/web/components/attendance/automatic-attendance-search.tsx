"use client";
import Link from "next/link";
import {FormDatePicker,FormSelect} from "@/components/ui/form-controls";
import {MagnifyingGlass,SlidersHorizontal} from "@/lib/icons";
import type {AutomaticPerson,AutomaticQuery} from "@/lib/automatic-attendance-types";
import {useAttendanceToolsMenu} from "./attendance-tools-menu";
import css from "./attendance-list-layout.module.css";

export function AutomaticAttendanceSearch({query,people,canManage,hide}:{query:AutomaticQuery;people:AutomaticPerson[];canManage:boolean;hide?:string}){
  const {ref}=useAttendanceToolsMenu();
  const departments=Array.from(new Map(people.map(p=>[p.department.id,p.department])).values());
  const jobTitles=Array.from(new Map(people.flatMap(p=>p.jobTitle?[[p.jobTitle.id,p.jobTitle] as const]:[])).values());
  const filtered=Boolean(query.from||query.to||query.departmentId||query.jobTitleId);
  const preserved={...(query.sort?{sort:query.sort,order:query.order??"asc"}:{}),...(hide?{hide}:{}),...(query.ctab?{ctab:query.ctab,filter:query.filter??""}:{})};
  return <form className="user-top-search" action="/user/attendance/timesheet/automatic" role="search" aria-label="Tìm nhân sự tự động chấm công">
    <MagnifyingGlass size={17} aria-hidden="true"/><input type="search" name="q" defaultValue={query.q??""} aria-label="Tìm nhân sự tự động chấm công" placeholder="Tìm kiếm"/>
    {Object.entries(preserved).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>)}
    <details ref={ref} className={css.headerFilter}><summary aria-label="Tìm kiếm nâng cao tự động chấm công"><SlidersHorizontal size={18}/>{filtered&&<span aria-label="Đang lọc">•</span>}</summary><div className={css.headerPanel}>
      <strong>Tìm kiếm nâng cao</strong>
      <div className={css.filterPair}><div><label>Từ ngày</label><FormDatePicker name="from" defaultValue={query.from??""} ariaLabel="Từ ngày" placeholder="dd/mm/yyyy" floating/></div><div><label>Đến ngày</label><FormDatePicker name="to" defaultValue={query.to??""} ariaLabel="Đến ngày" placeholder="dd/mm/yyyy" floating/></div></div>
      {canManage?<><label>Phòng ban<FormSelect name="departmentId" ariaLabel="Phòng ban lọc tự động" menuLabel="Phòng ban" placeholder="Tất cả" defaultValue={query.departmentId??""} options={[{value:"",label:"Tất cả"},...departments.map(d=>({value:d.id,label:d.name}))]}/></label><label>Chức danh<FormSelect name="jobTitleId" ariaLabel="Chức danh lọc tự động" menuLabel="Chức danh" placeholder="Tất cả" defaultValue={query.jobTitleId??""} options={[{value:"",label:"Tất cả"},...jobTitles.map(d=>({value:d.id,label:d.name}))]}/></label></>:<><input type="hidden" name="departmentId" value={query.departmentId??""}/><input type="hidden" name="jobTitleId" value={query.jobTitleId??""}/></>}
      <label>Kết hợp<FormSelect name="match" ariaLabel="Kết hợp bộ lọc" menuLabel="Kết hợp" placeholder="Và" defaultValue={query.match??"and"} options={[{value:"and",label:"Và"},{value:"or",label:"Hoặc"}]}/></label>
      <div className={css.headerPanelFooter}><Link className="secondary-button" href={`/user/attendance/timesheet/automatic?${new URLSearchParams(preserved)}`}>Bỏ lọc</Link><button type="submit" className="primary-button">TÌM KIẾM</button></div>
    </div></details>
  </form>;
}
