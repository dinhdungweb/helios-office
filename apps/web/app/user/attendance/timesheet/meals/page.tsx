import Link from "next/link";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import styles from "@/components/attendance/attendance-subreport.module.css";
import { resolveAttendanceMonth } from "@/lib/attendance-api";
import { getTimesheetData } from "@/lib/timesheet-api";
import { mealPreview } from "@/lib/attendance-subreports";

export default async function MealAttendancePage({ searchParams }: { searchParams: Promise<{ month?: string; department?: string; minMinutes?: string; page?: string }> }) {
  const params = await searchParams;
  const month = resolveAttendanceMonth(params.month);
  const raw = Number(params.minMinutes);
  const threshold = Number.isInteger(raw) && raw >= 1 && raw <= 1440 ? raw : null;
  const page = Math.max(1, Math.floor(Number(params.page) || 1));
  const data = await getTimesheetData({ month, departmentId: params.department, page });
  const url = (p: number) => `/user/attendance/timesheet/meals?month=${month}&department=${encodeURIComponent(params.department ?? "")}&minMinutes=${threshold ?? ""}&page=${p}` as const;
  return <UserFrame activeModule="attendance" sidebarItem="timesheet" title="Bảng chấm công ăn">
    <main className={styles.page}>
      <form className={styles.toolbar}><label>Tháng<input name="month" type="month" defaultValue={month} required /></label>
        <label>Phòng ban<select name="department" defaultValue={params.department ?? ""}><option value="">Tất cả</option>{data.source === "api" && (data.sheet.departments ?? []).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label>Số phút làm tối thiểu / suất<input name="minMinutes" type="number" min={1} max={1440} defaultValue={threshold ?? ""} placeholder="Nhập ngưỡng" required /></label><button className="secondary-button">Xem báo cáo</button>
      </form>
      <p className={styles.notice}>Báo cáo đối chiếu giờ công đã tính, tối đa một suất mỗi ngày khi đủ ngưỡng do người xem nhập. Chưa phải chính sách trợ cấp chính thức, không cập nhật lương. Ngày chưa tính để trống.</p>
      {data.source !== "api" ? <StateBlock tone="error" title={data.error} /> : threshold === null ? <StateBlock tone="empty" title="Chọn ngưỡng thời gian để xem công ăn" /> : <>
        <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Mã NV</th><th>Họ tên</th><th>Phòng ban</th>{data.sheet.dates.map(day => <th className={styles.numeric} key={day.date}>{day.date.slice(8)}</th>)}<th>Tổng suất dự kiến</th></tr></thead>
          <tbody>{data.sheet.items.map(row => { const values = row.cells.map(cell => mealPreview(cell, data.sheet.today, threshold)); return <tr key={row.employee.id}><td>{row.employee.code}</td><td>{row.employee.fullName}</td><td>{row.employee.department.name}</td>{row.cells.map((cell, i) => <td className={styles.numeric} key={cell.date}>{values[i] ?? "–"}</td>)}<td className={styles.numeric}>{values.reduce<number>((sum, value) => sum + (value ?? 0), 0)}</td></tr>; })}</tbody></table></div>
        {!data.sheet.items.length && <StateBlock tone="empty" title="Không có nhân sự phù hợp" />}
        <div className={styles.pagination}>{page > 1 && <Link href={url(page - 1)}>Trang trước</Link>}<span>Trang {data.sheet.page}/{Math.max(1, data.sheet.pageCount)}</span>{page < data.sheet.pageCount && <Link href={url(page + 1)}>Trang sau</Link>}</div>
      </>}
    </main>
  </UserFrame>;
}
