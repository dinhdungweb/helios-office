"use client";

import { FormSelect } from "@/components/ui/form-controls";
import { MagnifyingGlass, SlidersHorizontal } from "@/lib/icons";
import { useAttendanceToolsMenu } from "./attendance-tools-menu";
import css from "./attendance-list-layout.module.css";

export function TemplateListSearch({q, hidden, subjectMode}:{q:string;hidden:Record<string,string>;subjectMode:string}) {
  const {ref}=useAttendanceToolsMenu();
  return <form className="user-top-search" action="/user/attendance/timesheet/boards" role="search" aria-label="Tìm mẫu bảng công">
    <MagnifyingGlass size={17} aria-hidden="true"/><input name="q" type="search" aria-label="Tìm mẫu bảng công" placeholder="Tìm kiếm" defaultValue={q}/>
    {Object.entries(hidden).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>)}
    <details ref={ref} className={css.headerFilter}><summary aria-label="Tìm kiếm nâng cao mẫu bảng công"><SlidersHorizontal size={18}/>{subjectMode&&<span aria-label="Đang lọc">•</span>}</summary>
      <div className={css.headerPanel}><strong>Tìm kiếm nâng cao</strong><label>Loại đối tượng<FormSelect name="subjectMode" ariaLabel="Lọc loại đối tượng" menuLabel="Loại đối tượng" placeholder="Tất cả" defaultValue={subjectMode} options={[{value:"",label:"Tất cả"},{value:"list",label:"Danh sách"},{value:"criteria",label:"Đối tượng"}]}/></label><div className={css.headerPanelFooter}><button className="primary-button" type="submit">TÌM KIẾM</button></div></div>
    </details>
  </form>;
}
