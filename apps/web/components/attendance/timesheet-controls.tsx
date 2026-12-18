"use client";

import { useState } from "react";
import { FormMonthPicker } from "@/components/ui/form-month-picker";
import { FormSelect } from "@/components/ui/form-controls";
import { MagnifyingGlass, SlidersHorizontal } from "@/lib/icons";
import styles from "./timesheet.module.css";

export function TimesheetSearch({ month, department, q, departments }: {
  month: string; department: string; q: string; departments: Array<{ id: string; name: string }>;
}) {
  const [selectedDepartment, setSelectedDepartment] = useState(department);
  return <form className={`user-top-search ${styles.search}`} action="/user/attendance/timesheet" role="search" aria-label="Tìm kiếm bảng chấm công" onKeyDown={(event) => { if (event.key === "Escape") { const menu = event.currentTarget.querySelector("details[open]"); menu?.removeAttribute("open"); menu?.querySelector<HTMLElement>("summary")?.focus(); } }}>
    <MagnifyingGlass size={17} aria-hidden="true" />
    <input aria-label="Tìm nhân sự" name="q" type="search" placeholder="Tìm kiếm" defaultValue={q} />
    <input name="month" type="hidden" value={month} />
    <input name="department" type="hidden" value={selectedDepartment} />
    <input name="view" type="hidden" value="period" />
    <details className={styles.filter}>
      <summary aria-label="Bộ lọc bảng chấm công"><SlidersHorizontal size={18} aria-hidden="true" /></summary>
      <div className={styles.filterMenu}>
        <label>Phòng ban</label>
        <FormSelect ariaLabel="Phòng ban" menuLabel="Chọn phòng ban" placeholder="Tất cả phòng ban" value={selectedDepartment} onValueChange={setSelectedDepartment}
          options={[{ value: "", label: "Tất cả phòng ban" }, ...departments.map((item) => ({ value: item.id, label: item.name }))]} />
        <button className="primary-button" type="submit">ÁP DỤNG</button>
      </div>
    </details>
  </form>;
}

export function TimesheetMonthControl({ month, disabled, onChange }: { month: string; disabled: boolean; onChange: (value: string) => void }) {
  const [value, setValue] = useState(`${month.slice(5)}/${month.slice(0, 4)}`);
  return <div className={styles.month}>
    <FormMonthPicker label="Tháng" currentYear={Number(month.slice(0, 4))} value={value} disabled={disabled} onChange={(next) => {
      setValue(next);
      if (/^(0[1-9]|1[0-2])\/(20\d{2}|2100)$/.test(next)) onChange(`${next.slice(3)}-${next.slice(0, 2)}`);
    }} />
  </div>;
}
