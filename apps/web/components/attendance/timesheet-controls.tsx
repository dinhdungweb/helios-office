"use client";

import { useState } from "react";
import { FormMonthPicker } from "@/components/ui/form-month-picker";
import { FormSelect } from "@/components/ui/form-controls";
import { MagnifyingGlass, SlidersHorizontal } from "@/lib/icons";
import type { Timesheet } from "@/lib/timesheet-api";
import styles from "./timesheet.module.css";

export function TimesheetSearch({ month, department, q, tab, departments }: {
  month: string; department: string; q: string; tab?: string; departments: Array<{ id: string; name: string }>;
}) {
  const [selectedDepartment, setSelectedDepartment] = useState(department);
  return <form className={`user-top-search ${styles.search}`} action="/user/attendance/timesheet" role="search" aria-label="Tìm kiếm bảng chấm công" onKeyDown={(event) => { if (event.key === "Escape") { const menu = event.currentTarget.querySelector("details[open]"); menu?.removeAttribute("open"); menu?.querySelector<HTMLElement>("summary")?.focus(); } }}>
    <MagnifyingGlass size={17} aria-hidden="true" />
    <input aria-label="Tìm nhân sự" name="q" type="search" placeholder="Tìm kiếm" defaultValue={q} />
    <input name="month" type="hidden" value={month} />
    <input name="department" type="hidden" value={selectedDepartment} />
    {tab ? <input name="tab" type="hidden" value={tab} /> : null}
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

const columns = [
  ["Đi muộn", "Số lần, số phút đi muộn được ghi nhận"],
  ["Về sớm", "Số lần, số phút về sớm được ghi nhận"],
  ["Quên chấm", "Số ngày thiếu giờ vào hoặc giờ ra"],
  ["Vắng", "Số ngày được xác định vắng mặt"],
  ["Nghỉ", "Số ngày nghỉ đã duyệt theo từng loại nghỉ trong danh mục"],
  ["Nghỉ phép", "Quỹ đầu tháng, phép đã dùng trong tháng và quỹ cuối tháng theo sổ phép"],
  ["Công chính", "Tách công ca, công lễ, công nghỉ có lương và giờ làm đêm"],
  ["Làm thêm", "Giờ ngoài ca và giờ làm thêm đã được duyệt"],
  ["Công chuẩn", "Theo lịch ca hoặc quy tắc công chuẩn áp dụng cho nhân sự"],
  ["Công tổng", "Tổng giờ làm và tổng công được ghi nhận"]
];

export function TimesheetDetails({ sheet, departmentName }: { sheet: Timesheet; departmentName: string }) {
  const date = (value: string) => value.split("-").reverse().join("/");
  return <section className={styles.details} aria-label="Chi tiết bảng chấm công">
    <h2>Thông tin chung</h2>
    <dl className={styles.facts}>
      <div><dt>Tên bảng chấm công</dt><dd>Bảng chấm công {departmentName}</dd></div>
      <div><dt>Loại đối tượng</dt><dd>Nhân sự trong phạm vi được xem</dd></div>
      <div><dt>Chu kỳ công ngày</dt><dd>1 → Cuối tháng (hàng tháng)</dd></div>
      <div><dt>Thời gian</dt><dd>{date(sheet.from)} – {date(sheet.to)}</dd></div>
      <div><dt>Phòng ban</dt><dd>{departmentName}</dd></div>
      <div><dt>Trạng thái</dt><dd><span className={`timesheet-period${sheet.period.status === "locked" ? " is-locked" : ""}`}>{sheet.period.status === "locked" ? "Đã chốt" : "Đang mở"}</span></dd></div>
      <div><dt>Xác nhận công</dt><dd>{sheet.period.confirmationOpen ? "Đang mở xác nhận" : "Đã đóng xác nhận"} · {sheet.confirmations.confirmed}/{sheet.confirmations.people} người đã xác nhận</dd></div>
      <div><dt>Ghi chú kỳ công</dt><dd>{sheet.period.note || "—"}</dd></div>
    </dl>
    <h2>Các chỉ tiêu chấm công</h2>
    <div className={styles.detailTable} tabIndex={0} aria-label="Các chỉ tiêu có thể cuộn ngang">
      <table><thead><tr><th>Tên cột/ô</th><th>Nội dung</th></tr></thead>
        <tbody>{columns.map(([name, description]) => <tr key={name}><td>{name}</td><td>{description}</td></tr>)}</tbody></table>
    </div>
  </section>;
}
