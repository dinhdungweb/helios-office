"use client";
import Link from "next/link";
import {FormDatePicker,FormSelect} from "@/components/ui/form-controls";
import {MagnifyingGlass,SlidersHorizontal} from "@/lib/icons";
import {useAttendanceConditions,type TabFilterConfig} from "./attendance-tab-form";
import type {AutomaticQuery} from "@/lib/automatic-attendance-types";
import {useAttendanceToolsMenu} from "./attendance-tools-menu";
import css from "./attendance-list-layout.module.css";

export function AutomaticAttendanceSearch({query,config,hide}:{query:AutomaticQuery;config:TabFilterConfig;hide?:string}){
  const {ref}=useAttendanceToolsMenu();
  const {filter,editor}=useAttendanceConditions({...config,fields:config.fields.map(field=>field.field==="positionIds"?{field:"positionName",label:"Vị trí",kind:"text" as const}:field)},query.criteria);
  const filtered=Boolean(query.criteria||query.from||query.to||query.departmentId||query.jobTitleId);
  const preserved={...(query.sort?{sort:query.sort,order:query.order??"asc"}:{}),...(hide?{hide}:{}),...(query.ctab?{ctab:query.ctab,filter:query.filter??""}:{})};
  return <form className="user-top-search" action="/user/attendance/timesheet/automatic" role="search" aria-label="Tìm nhân sự tự động chấm công">
    <MagnifyingGlass size={17} aria-hidden="true"/><input type="search" name="q" defaultValue={query.q??""} aria-label="Tìm nhân sự tự động chấm công" placeholder="Tìm kiếm"/>
    {Object.entries(preserved).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>)}
    {filter.length>0&&<input type="hidden" name="criteria" value={JSON.stringify(filter)}/>}
    <details ref={ref} className={css.headerFilter}><summary aria-label="Tìm kiếm nâng cao tự động chấm công"><SlidersHorizontal size={18}/>{filtered&&<span aria-label="Đang lọc">•</span>}</summary><div className={css.headerPanel}>
      <strong>Tìm kiếm</strong>
      <div className={css.automaticConditions}>{editor}</div>
      {(query.from||query.to||query.departmentId||query.jobTitleId)&&<>
      <div className={css.filterPair}><div><label>Từ ngày</label><FormDatePicker name="from" defaultValue={query.from??""} ariaLabel="Từ ngày" placeholder="dd/mm/yyyy" floating/></div><div><label>Đến ngày</label><FormDatePicker name="to" defaultValue={query.to??""} ariaLabel="Đến ngày" placeholder="dd/mm/yyyy" floating/></div></div>
      <input type="hidden" name="departmentId" value={query.departmentId??""}/><input type="hidden" name="jobTitleId" value={query.jobTitleId??""}/>
      <label>Kết hợp<FormSelect name="match" ariaLabel="Kết hợp bộ lọc" menuLabel="Kết hợp" placeholder="Và" defaultValue={query.match??"and"} options={[{value:"and",label:"Và"},{value:"or",label:"Hoặc"}]}/></label>
      </>}
      <div className={css.headerPanelFooter}><Link className="secondary-button" href={`/user/attendance/timesheet/automatic?${new URLSearchParams(preserved)}`}>Bỏ lọc</Link><button type="submit" className="primary-button">TÌM KIẾM</button></div>
    </div></details>
  </form>;
}
