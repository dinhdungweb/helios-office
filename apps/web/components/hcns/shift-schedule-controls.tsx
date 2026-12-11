"use client";

import { useState } from "react";
import { FormSelect } from "@/components/ui/form-controls";
import { MagnifyingGlass, SlidersHorizontal } from "@/lib/icons";
import ui from "@/components/attendance/timesheet.module.css";

export function ScheduleSearch({ from, view, department, q, departments, templateId }: {
  from: string; view: "week" | "month"; department: string; q: string; templateId?: string; departments: Array<{ id: string; name: string }>;
}) {
  const [selectedDepartment, setSelectedDepartment] = useState(department);
  return <form className={`user-top-search ${ui.search}`} action="/user/attendance/shift-schedule" role="search" aria-label="Tìm kiếm phân ca" onKeyDown={(event) => {
    if (event.key === "Escape") { const menu = event.currentTarget.querySelector("details[open]"); menu?.removeAttribute("open"); menu?.querySelector<HTMLElement>("summary")?.focus(); }
  }}>
    <MagnifyingGlass size={17} aria-hidden="true" />
    <input aria-label="Tìm nhân sự phân ca" type="search" name="q" defaultValue={q} placeholder="Tìm kiếm" />
    {templateId && <input name="template" type="hidden" value={templateId} />}
    <input name="from" type="hidden" value={from} /><input name="view" type="hidden" value={view} /><input name="department" type="hidden" value={selectedDepartment} />
    <details className={ui.filter}><summary aria-label="Bộ lọc phân ca"><SlidersHorizontal size={18} aria-hidden="true" /></summary>
      <div className={ui.filterMenu}><label>Phòng ban</label><FormSelect ariaLabel="Phòng ban" menuLabel="Chọn phòng ban" placeholder="Tất cả phòng ban" value={selectedDepartment} onValueChange={setSelectedDepartment} options={[{ value: "", label: "Tất cả phòng ban" }, ...departments.map((item) => ({ value: item.id, label: item.name }))]} /><button type="submit" className="primary-button">ÁP DỤNG</button></div>
    </details>
  </form>;
}
