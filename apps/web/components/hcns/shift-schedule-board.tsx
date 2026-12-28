"use client";

import { useMemo, useState, type CSSProperties } from "react";
import type { Route } from "next";
import Link from "next/link";
import { PlanningPeriod } from "./shift-planning-period";
import { ScheduleSearch } from "./shift-schedule-controls";
import { PlanningMenu } from "./shift-planning-menu";
import { ScheduleDayPopover } from "./shift-schedule-day-popover";
import { Eye, Export, GearSix } from "@/lib/icons";
import { exportCsv } from "@/lib/csv-export";
import ui from "@/components/attendance/timesheet.module.css";
import styles from "./shift-schedule.module.css";
import planning from "./shift-planning.module.css";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ListPagination } from "@/components/ui/list-pagination";
import { StateBlock } from "@/components/ui/primitives";
import { addCalendarDays, type ScheduleCell, type ScheduleData, type ScheduleShift, type ShiftPatternData } from "@/lib/shift-format";

// Trial shows 50 people per page and restarts TT on each one.
const PAGE_SIZE = 50;
const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const SOURCE_LABELS: Record<ScheduleCell["source"], string> = {
  assignment: "Xếp riêng",
  department: "Mặc định phòng ban",
  company: "Mặc định công ty",
  none: "Ngày nghỉ"
};

function dayLabel(date: string) {
  const [, month, day] = date.split("-");
  return { weekday: WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()], short: `${day}/${month}` };
}

function ShiftBadge({ cell, shift }: { cell: ScheduleCell; shift: ScheduleShift | undefined }) {
  if (cell.plan?.kind === "auto") return <span className={styles.off}>TĐ</span>;
  if (!cell.shiftId || !shift) return <span className={styles.off}>{cell.plan?.kind === "cancel" ? "NTh" : "N"}</span>;
  return <span className={styles.code} style={{ "--shift-color": shift.color ?? "var(--color-text-primary)" } as CSSProperties}>{shift.code}</span>;
}

type BoardProps = { data: ScheduleData; departmentId: string; patterns: ShiftPatternData; view: "week" | "month"; q: string; canManage: boolean; templateId?: string; templates: { id: string; name: string }[] };

// AT-07/31: the grid is a read view like Trial; assignment starts at the topbar + menu.
export function ShiftScheduleBoard({ data, departmentId, view, q, canManage, templateId, templates }: BoardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [opened, setOpened] = useState<{ employeeId: string; date: string; x: number; y: number } | null>(null);

  const grid = data.source === "api" ? data.grid : null;
  const departments = useMemo(() => {
    const map = new Map<string, string>();
    grid?.employees.forEach((employee) => map.set(employee.department.id, employee.department.name));
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [grid]);

  if (data.source === "unavailable" || !grid) {
    return (
      <StateBlock tone="error" title="Chưa tải được lịch ca">
        {data.source === "unavailable" ? data.error : ""}{templateId && <div><Link href="/user/attendance/shift-schedule">Về bảng phân ca toàn công ty</Link></div>}
      </StateBlock>
    );
  }

  const shiftsById = new Map(grid.shifts.map((shift) => [shift.id, shift]));
  const shiftsForCell = (cell: ScheduleCell) => (cell.shiftIds ?? (cell.shiftId ? [cell.shiftId] : [])).flatMap(id => { const shift = shiftsById.get(id); return shift ? [shift] : []; });
  const cellShift = (cell: ScheduleCell): ScheduleShift | undefined => {
    const shifts = shiftsForCell(cell); return shifts.length ? { ...shifts[0], code: shifts.map(s => s.code).join(" + "), name: shifts.map(s => s.name).join(" + "), workUnits: shifts.reduce((n,s) => n + (s.workUnits ?? 0),0), requiredMinutes: shifts.reduce((n,s) => n + (s.requiredMinutes ?? 0),0) } : undefined;
  };
  const holidays = new Map(grid.holidays.map((holiday) => [holiday.date, holiday]));
  const employees = grid.employees.filter((employee) => (!departmentId || employee.department.id === departmentId) && `${employee.fullName} ${employee.code}`.toLocaleLowerCase("vi").includes(q.trim().toLocaleLowerCase("vi")));
  const pageCount = Math.max(1, Math.ceil(employees.length / PAGE_SIZE));
  const page = Math.min(Math.max(Math.trunc(Number(searchParams.get("page"))) || 1, 1), pageCount);
  const firstRow = (page - 1) * PAGE_SIZE;
  const pageEmployees = employees.slice(firstRow, firstRow + PAGE_SIZE);
  // Everyone is already loaded, so only the address changes: no refetch, and Back still works.
  const goToPage = (target: number) => {
    const next = new URLSearchParams(searchParams);
    if (target > 1) next.set("page", String(target)); else next.delete("page");
    setOpened(null);
    window.history.pushState(null, "", next.size ? `${pathname}?${next}` : pathname);
  };
  const dates = Array.from({ length: Math.round((Date.parse(grid.to) - Date.parse(grid.from)) / 86400000) + 1 }, (_, index) => addCalendarDays(grid.from, index));
  const employed = (employee: typeof employees[number], date: string) => (!employee.startDate || date >= employee.startDate) && (!employee.endDate || date <= employee.endDate);
  const href = (from: string, target: "week" | "month" = view, template = templateId, department = departmentId) =>
    `?${new URLSearchParams({ from, view: target, ...(template ? { template } : {}), ...(department ? { department } : {}), ...(q ? { q } : {}) })}`;

  const openEmployee = opened ? grid.employees.find((employee) => employee.id === opened.employeeId) : undefined;
  const openCell = openEmployee?.days.find((cell) => cell.date === opened?.date);
  const dateText = (date: string) => date.split("-").reverse().join("/");
  const summaryColumns = [
    { key: "annualOpening", group: "Nghỉ phép", label: "Đầu kỳ", value: (employee: typeof employees[number]) => employee.summary?.annual.opening },
    { key: "annualUsed", group: "Nghỉ phép", label: "Đã dùng", value: (employee: typeof employees[number]) => employee.summary?.annual.used },
    { key: "annualClosing", group: "Nghỉ phép", label: "Cuối kỳ", value: (employee: typeof employees[number]) => employee.summary?.annual.closing },
    { key: "compOpening", group: "Nghỉ bù", label: "Đầu kỳ", value: (employee: typeof employees[number]) => employee.summary?.compensatory?.opening },
    { key: "compUsed", group: "Nghỉ bù", label: "Đã dùng", value: (employee: typeof employees[number]) => employee.summary?.compensatory?.used },
    { key: "compHours", group: "Nghỉ bù", label: "Số giờ thêm", value: (employee: typeof employees[number]) => employee.summary?.compensatory?.addedHours },
    { key: "compClosing", group: "Nghỉ bù", label: "Cuối kỳ", value: (employee: typeof employees[number]) => employee.summary?.compensatory?.closing },
    { key: "workUnits", group: "Công tổng", label: "Số công", value: (employee: typeof employees[number]) => employee.summary?.workUnits },
    { key: "totalHours", group: "Công tổng", label: "Tổng giờ", value: (employee: typeof employees[number]) => employee.summary?.totalHours }
  ];
  const doExport = () => exportCsv({ filename: `phan-ca-${grid.from}-${grid.to}.csv`, rows: employees, columns: [
    { header: "Mã NV", value: (employee) => employee.code }, { header: "Họ và tên", value: (employee) => employee.fullName },
    { header: "Phòng ban", value: (employee) => employee.department.name }, { header: "Vị trí", value: (employee) => employee.position?.name },
    ...dates.map((date) => ({ header: dateText(date), value: (employee: typeof employees[number]) => { const cell = employee.days.find((day) => day.date === date); return !cell || !employed(employee, date) ? "" : cell.plan?.kind === "auto" ? "TĐ" : cell.shiftId ? cellShift(cell)?.code ?? "" : cell.plan?.kind === "cancel" ? "NTh" : "N"; } })),
    ...summaryColumns.map(({ group, label, value }) => ({ header: `${group} · ${label}`, value })),
    { header: "Công chuẩn", value: (employee) => employee.summary?.standardUnits }
  ] });

  return (
    <section className={`${planning.workspace} ${styles.board}`} aria-labelledby="shift-schedule-title">
      <div className={planning.toolbar}>
        <div className={planning.toolbarTitle}>
          <h2 className={planning.periodTitle} id="shift-schedule-title">Lịch phân ca từ {dateText(grid.from)} đến {dateText(grid.to)}</h2>
          {departmentId && <p>{departments.find((department) => department.id === departmentId)?.name}</p>}
        </div>
        <div className={planning.actions} role="group" aria-label="Thao tác phân ca">
          <PlanningMenu className={styles.viewPicker} label="Xem theo" icon={<Eye size={15} aria-hidden="true" />}>
            <Link href={href(grid.from, view, "", "") as Route} aria-current={!templateId && !departmentId ? "page" : undefined}>Toàn công ty</Link>
            {templates.map(({ id, name }) => <Link key={id} href={href(grid.from, view, id, "") as Route} aria-current={templateId === id && !departmentId ? "page" : undefined}>{name}</Link>)}
            <Link href={href(grid.from, view === "week" ? "month" : "week") as Route}>{view === "week" ? "Xem theo tháng" : "Xem theo tuần"}</Link>
            {departments.map((department) => <Link key={department.id} href={href(grid.from, view, templateId, department.id) as Route} aria-current={departmentId === department.id ? "page" : undefined}>{department.name}</Link>)}
          </PlanningMenu>
          <PlanningPeriod key={grid.from} month={grid.from.slice(0, 7)} onChange={(month) => router.push(href(`${month}-01`, "month") as Route)} />
          <button className={ui.action} type="button" onClick={doExport}><Export size={15} />Xuất dữ liệu</button>
          {canManage && <Link className={ui.action} href="/user/attendance/settings/shifts"><GearSix size={15} />Cài đặt</Link>}
        </div>
        <div className={ui.mobileSearch}><ScheduleSearch from={grid.from} view={view} templateId={templateId} department={departmentId} q={q} departments={departments} /></div>
      </div>
      <div className={`${planning.pageNav} ${planning.recordTools} ${styles.recordBar}`}><span>Hiển thị {employees.length ? `${firstRow + 1} - ${firstRow + pageEmployees.length}` : "0"} / {employees.length} bản ghi</span>{pageCount > 1 && <ListPagination ariaLabel="Chọn trang phân ca" currentPage={page} pageCount={pageCount} onPageChange={goToPage} />}</div>
      <div className={`${planning.tableArea} ${styles.tableArea}`}>
        <div key={page} className={`timesheet-table-shell ${planning.tableWrap} ${styles.tableWrap}`} tabIndex={0} aria-label="Lịch phân ca có thể cuộn ngang">
          <table className={`timesheet-table ${styles.table}`} style={{ "--schedule-days": dates.length } as CSSProperties}>
            <colgroup>
              <col className={styles.indexColumn} />
              <col className={styles.codeColumn} />
              <col className={styles.nameColumn} />
              <col className={styles.departmentColumn} />
              <col className={styles.positionColumn} />
              {dates.map((date) => <col key={date} className={styles.dateColumn} />)}
              {summaryColumns.map(({ key }) => <col key={key} className={styles.totalColumn} />)}
              <col className={styles.totalColumn} />
            </colgroup>
            <thead>
            <tr>
              <th className="timesheet-sticky timesheet-col-index" rowSpan={2} scope="col">TT</th><th className="timesheet-sticky timesheet-col-code" rowSpan={2} scope="col">Mã NV</th><th className="timesheet-sticky timesheet-col-name" rowSpan={2} scope="col">Họ và tên</th><th className="timesheet-sticky timesheet-col-department" rowSpan={2} scope="col">Phòng ban</th><th className="timesheet-col-position" rowSpan={2} scope="col">Vị trí</th>
              {dates.map((date) => <th key={date} className={`timesheet-day-head${["T7", "CN"].includes(dayLabel(date).weekday) ? " is-weekend" : ""}`} aria-hidden="true">{dayLabel(date).weekday}</th>)}
              <th colSpan={3} scope="colgroup" title="Đơn vị ngày phép, chỉ tính giao dịch đã ghi nhận">Nghỉ phép</th>
              <th colSpan={4} scope="colgroup" title="Đơn vị ngày bù, cột Số giờ thêm tính bằng giờ">Nghỉ bù</th>
              <th colSpan={2} scope="colgroup" title="Công và giờ dự kiến theo lịch ca">Công tổng</th>
              <th rowSpan={2} scope="col" title="Công chuẩn theo kỳ và đối tượng áp dụng">Công chuẩn</th>
            </tr><tr>
              {dates.map((date) => <th key={date} className={`timesheet-day-head${["T7", "CN"].includes(dayLabel(date).weekday) ? " is-weekend" : ""}`} scope="col" aria-label={dateText(date)} title={holidays.get(date)?.name}>{date.slice(8)}</th>)}
              {summaryColumns.map(({ key, group, label }) => <th key={key} scope="col" aria-label={`${group} · ${label}`}>{label}</th>)}
            </tr>
          </thead><tbody>{pageEmployees.map((employee, index) => <tr key={employee.id}>
            <td className="timesheet-sticky timesheet-col-index">{index + 1}</td><td className="timesheet-sticky timesheet-col-code" title={employee.code}>{employee.code}</td>
            <th className="timesheet-sticky timesheet-col-name" scope="row" title={employee.fullName}>{employee.fullName}</th>
            <td className="timesheet-sticky timesheet-col-department" title={employee.department.name}>{employee.department.name}</td><td className="timesheet-col-position" title={employee.position?.name}>{employee.position?.name ?? "—"}</td>
            {employee.days.map((cell) => { const shift = cellShift(cell); const active = employed(employee, cell.date); return <td key={cell.date} className={`timesheet-cell${["T7", "CN"].includes(dayLabel(cell.date).weekday) ? " is-weekend" : ""}${holidays.get(cell.date) && holidays.get(cell.date)?.type !== "compensatory_workday" ? " is-holiday" : ""}`}>
              {active ? <button type="button" aria-label={`${employee.fullName}, ngày ${dateText(cell.date)}: ${cell.plan?.kind === "auto" ? "Tự động lấy ca" : shift?.code ?? (cell.plan?.kind === "cancel" ? "Nghỉ thường/Hủy ca" : "Nghỉ")}`} title={`${cell.plan?.kind === "auto" ? "Tự động lấy ca" : shift?.name ?? (cell.plan?.kind === "cancel" ? "Nghỉ thường/Hủy ca" : "Ngày nghỉ")} · ${SOURCE_LABELS[cell.source]}`} onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect(); setOpened({ employeeId: employee.id, date: cell.date, x: rect.left, y: rect.bottom + 4 });
              }}><ShiftBadge cell={cell} shift={shift} /></button> : <span />}
            </td>; })}
            {summaryColumns.map(({ key, group, label, value }) => <td key={key} className="timesheet-total"
              title={group === "Nghỉ bù" && !employee.summary?.compensatory ? "Chưa cấu hình loại nghỉ bù" : `${group} · ${label}`}>{value(employee) ?? "—"}</td>)}
            <td className="timesheet-total" title={employee.summary?.standardIssue ?? "Công chuẩn theo kỳ và đối tượng áp dụng"}>{employee.summary?.standardUnits ?? "—"}</td>
          </tr>)}{!employees.length ? <tr><td className="timesheet-empty" colSpan={dates.length + 15}>Không có nhân sự phù hợp.</td></tr> : null}</tbody></table>
        </div>
      </div>
      {opened && openEmployee && openCell ? <ScheduleDayPopover anchor={opened} employee={openEmployee} cell={openCell} shift={cellShift(openCell)} shifts={shiftsForCell(openCell)} canManage={false} onClose={() => setOpened(null)} onEdit={() => {}} /> : null}
    </section>
  );
}
