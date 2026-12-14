"use client";

import Link from "next/link";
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

// AT-16: the company board's fixed calculation, shown like 1Office's "Công thức chấm công": table with
// its key, "Công thức" (a system keyword), the formula starting with "=", Có/Không flags and a description.
// Keywords are the template engine's (attendance-template-formulas.ts), so a custom board can start from them.
type FormulaRow = { table: string; name: string; keyword: string; formula: string; personal: boolean; board: boolean; display: string; description: string };
const formulaRows: FormulaRow[] = [
  { table: "Ca (SHIFTS)", name: "Công làm việc", keyword: "CAL_WORKDAY", formula: "=WORKDAY", personal: true, board: false, display: "Công", description: "Công của ca theo giờ làm thực tế và cách tính công" },
  { table: "Ca (SHIFTS)", name: "Giờ làm việc thực tính", keyword: "CAL_WORKHOUR", formula: "=WORKHOUR", personal: true, board: false, display: "Giờ làm", description: "" },
  { table: "Làm thêm (OVERTIMES)", name: "Giờ làm thêm", keyword: "CAL_WORKHOUR", formula: "=OVERTIME_MINUTES/60", personal: true, board: true, display: "Làm thêm", description: "Giờ làm thêm theo đơn đã duyệt" },
  { table: "Ngày (DATES)", name: "Công làm việc", keyword: "CAL_WORKDAY", formula: "=SUM(SHIFTS!CAL_WORKDAY)", personal: true, board: false, display: "Công ngày", description: "" },
  { table: "Ngày (DATES)", name: "Giờ làm việc thực tính", keyword: "CAL_WORKHOUR", formula: "=SUM(SHIFTS!CAL_WORKHOUR)", personal: true, board: false, display: "", description: "" },
  { table: "Tháng (MONTH)", name: "Phút đi muộn", keyword: "LATE_MINUTE", formula: "=SUM(DATES!LATE_MINUTE)", personal: true, board: true, display: "Đi muộn", description: "Theo giờ vào ca và quy định đi muộn" },
  { table: "Tháng (MONTH)", name: "Phút về sớm", keyword: "SOON_MINUTE", formula: "=SUM(DATES!SOON_MINUTE)", personal: true, board: true, display: "Về sớm", description: "Theo giờ ra ca và quy định về sớm" },
  { table: "Tháng (MONTH)", name: "Công nghỉ hưởng lương", keyword: "PAID_LEAVE_UNITS", formula: "=SUM(DATES!PAID_LEAVE_UNITS)", personal: true, board: true, display: "Nghỉ", description: "Đơn nghỉ đã duyệt có hưởng lương" },
  { table: "Tháng (MONTH)", name: "Công chuẩn", keyword: "STANDARD_WORKDAY", formula: "=STANDARD_WORKDAY", personal: false, board: true, display: "Công chuẩn", description: "Theo lịch ca hoặc quy tắc công chuẩn" },
  { table: "Tháng (MONTH)", name: "Công làm việc", keyword: "CAL_WORKDAY", formula: "=SUM(DATES!CAL_WORKDAY)+SUM(DATES!PAID_LEAVE_UNITS)", personal: false, board: true, display: "Công tổng", description: "Công đi làm cộng công nghỉ hưởng lương" }
];

const SPLIT_LABELS: Record<string, string> = {
  none: "Không tách dòng",
  standard: "Theo công chuẩn",
  department_position: "Theo vị trí, phòng ban",
  position_salary: "Theo lương vị trí",
  salary: "Lương phụ cấp",
  contract: "Theo hợp đồng lao động",
  job_standard: "Thay đổi chức vụ và công chuẩn",
  level: "Theo cấp bậc",
  work_form: "Theo hình thức làm việc",
  shift_type: "Theo loại ca"
};

// 1Office "Chi tiết bảng chấm công": the same facts in the same places (two columns, then wide rows).
export function TimesheetDetails({ sheet, departmentName, canManageStandard = false }: { sheet: Timesheet; departmentName: string; canManageStandard?: boolean }) {
  const date = (value: string) => value.split("-").reverse().join("/");
  const split = (sheet.split ?? []).map((mode) => SPLIT_LABELS[mode]).filter(Boolean).join(", ");
  return <section className={styles.details} aria-label="Chi tiết bảng chấm công">
    <h2>Thông tin chung</h2>
    <dl className={styles.facts}>
      <div><dt>Tên bảng chấm công</dt><dd className={styles.boardName}>Bảng chấm công {departmentName}</dd></div>
      <div><dt>Loại đối tượng</dt><dd>Danh sách</dd></div>
      <div><dt>Chu kỳ công ngày</dt><dd>1 → Cuối tháng (hàng tháng)</dd></div>
      <div><dt>Thời gian áp dụng</dt><dd>{date(sheet.from)}</dd></div>
      <div><dt>Nhân sự có quyền xem <span className={styles.hintIcon} title="Bảng chấm công toàn công ty: ai có quyền xem chấm công đều xem được, theo phạm vi dữ liệu của mình.">ⓘ</span></dt><dd>--</dd></div>
      <div><dt>Hoạt động</dt><dd><span className={styles.activeBadge}>Hoạt động</span></dd></div>
      <div className={styles.factWide}><dt>Tách dòng chấm công của nhân sự</dt><dd>{split || "--"}</dd></div>
      <div className={styles.factWide}><dt>Mô tả</dt><dd>--</dd></div>
    </dl>
    <h2>Công thức chấm công</h2>
    <div className={styles.detailTable} tabIndex={0} aria-label="Công thức chấm công có thể cuộn ngang">
      <table><thead><tr><th>Bảng</th><th>Thay đổi</th><th>Tên cột/ô</th><th>Từ khóa</th><th>Công thức/giá trị</th><th>Kết quả</th><th>Bảng công cá nhân</th><th>Bảng công</th><th>Tên hiển thị ở bảng công</th><th>Mô tả</th></tr></thead>
        <tbody>{formulaRows.map((row) => <tr key={`${row.table}-${row.name}`}>
          <td>{row.table}</td><td>Công thức</td><td>{row.name}</td><td>{row.keyword}</td><td>{row.formula}</td><td>--</td>
          <td>{row.personal ? "Có" : "Không"}</td><td>{row.board ? "Có" : "Không"}</td><td>{row.display || "--"}</td><td>{row.description || "--"}</td>
        </tr>)}</tbody></table>
    </div>
    {/* AT-57: Công chuẩn sits on the board's detail, as on a template board, instead of a "Khác" menu. */}
    <h2 className={styles.detailSection}>Công chuẩn</h2>
    <p className={styles.detailNote}>Theo lịch ca hoặc quy tắc công chuẩn theo phòng ban, vị trí.{canManageStandard ? <> <Link href="/user/attendance/timesheet/standard-workdays">Cài đặt công chuẩn</Link></> : null}</p>
  </section>;
}
