import Link from "next/link";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import styles from "@/components/attendance/attendance-subreport.module.css";
import { resolveAttendanceMonth } from "@/lib/attendance-api";
import { getTimesheetData } from "@/lib/timesheet-api";

export default async function AttendanceBoardsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const month = resolveAttendanceMonth((await searchParams).month);
  const data = await getTimesheetData({ month });
  return <UserFrame activeModule="attendance" sidebarItem="timesheet" title="Bảng chấm công">
    <main className={styles.page}>
      <form className={styles.toolbar}><label>Tháng<input name="month" type="month" defaultValue={month} required /></label><button className="secondary-button">Xem</button></form>
      {data.source !== "api" ? <StateBlock tone="error" title={data.error} /> : <>
        <p className={styles.notice}>Danh mục bảng công theo phòng ban trong phạm vi được phép xem. Các bảng cùng sử dụng kỳ công tháng hiện tại.</p>
        <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Tên bảng chấm công</th><th>Phòng ban</th><th>Thời gian</th><th>Trạng thái kỳ</th></tr></thead>
          <tbody>{[{ id: "", name: "Toàn bộ phạm vi" }, ...(data.sheet.departments ?? [])].map(department => <tr key={department.id}>
            <td><Link href={`/user/attendance/timesheet?month=${month}${department.id ? `&department=${encodeURIComponent(department.id)}` : ""}`}>Bảng chấm công {department.name}</Link></td>
            <td>{department.name}</td><td>{data.sheet.from} – {data.sheet.to}</td><td>{data.sheet.period.status === "locked" ? "Đã chốt" : "Đang mở"}</td>
          </tr>)}</tbody></table></div>
        <p className={styles.notice}>Mẫu bảng tùy chỉnh và chu kỳ riêng chưa được cấu hình.</p>
      </>}
    </main>
  </UserFrame>;
}
