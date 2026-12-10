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

// AT-16: the company board's fixed calculation, shown like 1Office's "Công thức chấm công".
// Keywords are the template engine's (attendance-template-formulas.ts), so a custom board can start from them.
const formulaRows: Array<[table: string, name: string, keyword: string, formula: string, personal: boolean, board: boolean, display: string]> = [
  ["Ca", "Công ca", "CAL_WORKDAY", "WORKDAY", true, false, "Công"],
  ["Ca", "Giờ làm của ca", "CAL_WORKHOUR", "WORKHOUR", true, false, "Giờ làm"],
  ["Ca", "Phút đi muộn", "LATE_MINUTE", "Theo giờ vào ca và quy định đi muộn", true, true, "Đi muộn"],
  ["Ca", "Phút về sớm", "SOON_MINUTE", "Theo giờ ra ca và quy định về sớm", true, true, "Về sớm"],
  ["Ca", "Công nghỉ hưởng lương", "PAID_LEAVE_UNITS", "Đơn nghỉ đã duyệt có hưởng lương", true, true, "Nghỉ"],
  ["Làm thêm", "Giờ làm thêm", "CAL_WORKHOUR", "OVERTIME_MINUTES / 60", true, true, "Làm thêm"],
  ["Ngày", "Công ngày", "CAL_WORKDAY", "SUM(SHIFTS!CAL_WORKDAY)", true, false, "Công ngày"],
  ["Tháng", "Công chuẩn", "STANDARD_WORKDAY", "Theo lịch ca hoặc quy tắc công chuẩn", false, true, "Công chuẩn"],
  ["Tháng", "Công tổng", "CAL_WORKDAY", "SUM(DATES!CAL_WORKDAY) + SUM(DATES!PAID_LEAVE_UNITS)", false, true, "Công tổng"]
];

export function TimesheetDetails({ sheet, departmentName }: { sheet: Timesheet; departmentName: string }) {
  const date = (value: string) => value.split("-").reverse().join("/");
  return <section className={styles.details} aria-label="Chi tiết bảng chấm công">
    <h2>Thông tin chung</h2>
    <dl className={styles.facts}>
      <div><dt>Tên bảng chấm công</dt><dd className={styles.boardName}>Bảng chấm công {departmentName}</dd></div>
      <div><dt>Loại đối tượng</dt><dd>Nhân sự trong phạm vi được xem</dd></div>
      <div><dt>Chu kỳ công ngày</dt><dd>1 → Cuối tháng (hàng tháng)</dd></div>
      <div><dt>Thời gian</dt><dd>{date(sheet.from)} – {date(sheet.to)}</dd></div>
      <div><dt>Phòng ban</dt><dd>{departmentName}</dd></div>
      <div><dt>Trạng thái</dt><dd><span className={`timesheet-period${sheet.period.status === "locked" ? " is-locked" : ""}`}>{sheet.period.status === "locked" ? "Đã chốt" : "Đang mở"}</span></dd></div>
      <div><dt>Xác nhận công</dt><dd>{sheet.period.confirmationOpen ? "Đang mở xác nhận" : "Đã đóng xác nhận"} · {sheet.confirmations.confirmed}/{sheet.confirmations.people} người đã xác nhận</dd></div>
      <div><dt>Ghi chú kỳ công</dt><dd>{sheet.period.note || "—"}</dd></div>
    </dl>
    <h2>Công thức chấm công</h2>
    <div className={styles.detailTable} tabIndex={0} aria-label="Công thức chấm công có thể cuộn ngang">
      <table><thead><tr><th>Bảng</th><th>Thay đổi</th><th>Tên cột/ô</th><th>Từ khóa</th><th>Công thức/giá trị</th><th>Kết quả</th><th>Bảng công cá nhân</th><th>Bảng công</th><th>Tên hiển thị</th></tr></thead>
        <tbody>{formulaRows.map(([table, name, keyword, formula, personal, board, display]) => <tr key={`${table}-${name}`}>
          <td>{table}</td><td>Không</td><td>{name}</td><td><code>{keyword}</code></td><td>{formula}</td><td>Số</td>
          <td className={styles.flag}>{personal ? "✓" : "--"}</td><td className={styles.flag}>{board ? "✓" : "--"}</td><td>{display}</td>
        </tr>)}</tbody></table>
    </div>
  </section>;
}
