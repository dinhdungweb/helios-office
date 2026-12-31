"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { Route } from "next";
import Link from "next/link";
import { PlanningPeriod } from "./shift-planning-period";
import { ShiftShortcuts } from "./shift-search";
import machine from "@/components/attendance/attendance-machines.module.css";
import { SCHEDULE_SHORTCUTS } from "@/lib/shift-search-fields";
import { matchesSchedule, parseScheduleFilter } from "@/lib/shift-schedule-filter";
import { PlanningMenu } from "./shift-planning-menu";
import { ScheduleDayPopover } from "./shift-schedule-day-popover";
import { Eye, Export, GearSix } from "@/lib/icons";
import ui from "@/components/attendance/timesheet.module.css";
import styles from "./shift-schedule.module.css";
import planning from "./shift-planning.module.css";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ListPagination } from "@/components/ui/list-pagination";
import { StateBlock } from "@/components/ui/primitives";
import { addCalendarDays, type ScheduleCell, type ScheduleData, type ScheduleShift } from "@/lib/shift-format";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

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

// Trial shades Sunday a little darker than Saturday.
function weekendClass(date: string) {
  const { weekday } = dayLabel(date);
  return weekday === "T7" ? " is-weekend" : weekday === "CN" ? ` is-weekend ${styles.sunday}` : "";
}

function ShiftBadge({ cell, shift }: { cell: ScheduleCell; shift: ScheduleShift | undefined }) {
  if (cell.holiday) return <span className={cell.holiday.mark === "L" ? styles.code : styles.off}>{cell.holiday.mark}</span>;
  if (cell.plan?.kind === "auto") return <span className={styles.off}>TĐ</span>;
  if (!cell.shiftId || !shift) return <span className={styles.off}>{cell.plan?.kind === "cancel" ? "NTh" : "N"}</span>;
  return <span className={styles.code} style={{ "--shift-color": shift.color ?? "var(--color-text-primary)" } as CSSProperties}>{shift.code}</span>;
}

type BoardProps = { data: ScheduleData; departmentId: string; view: "week" | "month"; q: string; canManage: boolean; templateId?: string; templates: { id: string; name: string }[]; filter: string; search: ReactNode; today: string };

// AT-07/31: the grid is a read view like Trial; assignment starts at the topbar + menu.
export function ShiftScheduleBoard({ data, departmentId, view, q, canManage, templateId, templates, filter, search, today }: BoardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [opened, setOpened] = useState<{ employeeId: string; date: string; x: number; y: number } | null>(null);

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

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
  const conditions = parseScheduleFilter(filter);
  const employees = grid.employees.filter((employee) => (!departmentId || employee.department.id === departmentId) && `${employee.fullName} ${employee.code}`.toLocaleLowerCase("vi").includes(q.trim().toLocaleLowerCase("vi"))
    && matchesSchedule({
      code: employee.code, fullName: employee.fullName, departmentId: employee.department.id, positionId: employee.position?.id, jobTitleId: employee.jobTitle?.id, templateId: employee.templateIds,
      shiftId: employee.days.flatMap((cell) => cell.holiday ? [] : cell.shiftIds ?? (cell.shiftId ? [cell.shiftId] : []))
    }, conditions, today));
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
    `?${new URLSearchParams({ from, view: target, ...(template ? { template } : {}), ...(department ? { department } : {}), ...(q ? { q } : {}), ...(filter ? { filter } : {}) })}`;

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
  // Trial downloads the file at once, with everyone matching the search rather than the current page.
  const doExport = async () => {
    setExporting(true); setExportError("");
    try {
      const { downloadScheduleWorkbook } = await import("@/lib/shift-schedule-workbook");
      await downloadScheduleWorkbook(grid, employees);
    } catch {
      setExportError("Chưa xuất được tệp. Vui lòng thử lại.");
    } finally { setExporting(false); }
  };

  return (
    <section className={`${planning.workspace} ${styles.board}`} aria-labelledby="shift-schedule-title">
      <div className={planning.toolbar}>
        <div className={planning.toolbarTitle}>
          <h2 className={planning.periodTitle} id="shift-schedule-title">Bảng phân công lao động từ {dateText(grid.from)} đến {dateText(grid.to)}</h2>
          {grid.progress !== undefined && <p>Tiến trình tính công: {grid.progress}%</p>}
          {departmentId && <p>{departments.find((department) => department.id === departmentId)?.name}</p>}
        </div>
        <ToolbarMenu className={planning.actions} role="group" aria-label="Thao tác phân ca">
          <PlanningMenu className={styles.viewPicker} label="Xem theo" icon={<Eye size={15} aria-hidden="true" />}>
            <Link href={href(grid.from, view, "", "") as Route} aria-current={!templateId && !departmentId ? "page" : undefined}>Toàn công ty</Link>
            {templates.map(({ id, name }) => <Link key={id} href={href(grid.from, view, id, "") as Route} aria-current={templateId === id && !departmentId ? "page" : undefined}>{name}</Link>)}
            <Link href={href(grid.from, view === "week" ? "month" : "week") as Route}>{view === "week" ? "Xem theo tháng" : "Xem theo tuần"}</Link>
            {departments.map((department) => <Link key={department.id} href={href(grid.from, view, templateId, department.id) as Route} aria-current={departmentId === department.id ? "page" : undefined}>{department.name}</Link>)}
          </PlanningMenu>
          <PlanningPeriod key={grid.from} month={grid.from.slice(0, 7)} onChange={(month) => router.push(href(`${month}-01`, "month") as Route)} />
          <ShiftShortcuts scope={SCHEDULE_SHORTCUTS} path="/user/attendance/shift-schedule" />
          <button className={ui.action} type="button" title="Xuất file bảng phân công" disabled={exporting} onClick={doExport}><Export size={15} />{exporting ? "Đang xuất..." : "Export"}</button>
          {exportError && <span role="alert">{exportError}</span>}
          {canManage && <Link className={ui.action} href="/user/attendance/settings/shifts"><GearSix size={15} />Cài đặt</Link>}
        </ToolbarMenu>
      </div>
      <div className={machine.mobileSearch}>{search}</div>
      <div className={`${planning.pageNav} ${planning.recordTools} ${styles.recordBar}`}><span>Hiển thị {employees.length ? `${firstRow + 1} - ${firstRow + pageEmployees.length}` : "0"} / {employees.length} bản ghi</span>{pageCount > 1 && <ListPagination ariaLabel="Chọn trang phân ca" currentPage={page} pageCount={pageCount} onPageChange={goToPage} />}</div>
      <div className={`${planning.tableArea} ${styles.tableArea}`}>
        <div key={page} className={`timesheet-table-shell ${planning.tableWrap} ${styles.tableWrap}`} tabIndex={0} aria-label="Lịch phân ca có thể cuộn ngang">
          <table className={`timesheet-table ${styles.table}`}>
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
              {dates.map((date) => <th key={date} className={`timesheet-day-head${weekendClass(date)}`} aria-hidden="true">{dayLabel(date).weekday}</th>)}
              <th colSpan={3} scope="colgroup" title="Đơn vị ngày phép, chỉ tính giao dịch đã ghi nhận">Nghỉ phép</th>
              <th colSpan={4} scope="colgroup" title="Đơn vị ngày bù, cột Số giờ thêm tính bằng giờ">Nghỉ bù</th>
              <th colSpan={2} scope="colgroup" title="Công và giờ dự kiến theo lịch ca">Công tổng</th>
              <th rowSpan={2} scope="col" title="Công chuẩn theo kỳ và đối tượng áp dụng">Công chuẩn</th>
            </tr><tr>
              {dates.map((date) => <th key={date} className={`timesheet-day-head${weekendClass(date)}`} scope="col" aria-label={dateText(date)} title={holidays.get(date)?.name}>{date.slice(8)}</th>)}
              {summaryColumns.map(({ key, group, label }) => <th key={key} scope="col" aria-label={`${group} · ${label}`}>{label}</th>)}
            </tr>
          </thead><tbody>{pageEmployees.map((employee, index) => <tr key={employee.id}>
            <td className="timesheet-sticky timesheet-col-index">{index + 1}</td><td className="timesheet-sticky timesheet-col-code" title={employee.code}>{employee.code}</td>
            <th className="timesheet-sticky timesheet-col-name" scope="row" title={employee.fullName}>{employee.fullName}</th>
            <td className="timesheet-sticky timesheet-col-department" title={employee.department.name}>{employee.department.name}</td><td className="timesheet-col-position" title={employee.position?.name}>{employee.position?.name ?? "—"}</td>
            {employee.days.map((cell) => { const shift = cell.holiday ? undefined : cellShift(cell); const active = employed(employee, cell.date); return <td key={cell.date} className={`timesheet-cell${weekendClass(cell.date)}${active && cell.holiday?.mark === "L" ? ` ${styles.holiday}` : ""}`}>
              {active ? <button type="button" aria-label={`${employee.fullName}, ngày ${dateText(cell.date)}: ${cell.holiday ? `Không có ca làm việc, ${cell.holiday.name}` : cell.plan?.kind === "auto" ? "Tự động lấy ca" : shift?.code ?? (cell.plan?.kind === "cancel" ? "Nghỉ thường/Hủy ca" : "Nghỉ")}`} title={cell.holiday?.name ?? `${cell.plan?.kind === "auto" ? "Tự động lấy ca" : shift?.name ?? (cell.plan?.kind === "cancel" ? "Nghỉ thường/Hủy ca" : "Ngày nghỉ")} · ${SOURCE_LABELS[cell.source]}`} onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect(); setOpened({ employeeId: employee.id, date: cell.date, x: rect.left, y: rect.bottom + 4 });
              }}><ShiftBadge cell={cell} shift={shift} /></button> : <span />}
            </td>; })}
            {summaryColumns.map(({ key, group, label, value }) => <td key={key} className="timesheet-total"
              title={group === "Nghỉ bù" && !employee.summary?.compensatory ? "Chưa cấu hình loại nghỉ bù" : `${group} · ${label}`}>{value(employee) ?? "—"}</td>)}
            <td className="timesheet-total" title={employee.summary?.standardIssue ?? "Công chuẩn theo kỳ và đối tượng áp dụng"}>{employee.summary?.standardUnits ?? "—"}</td>
          </tr>)}{!employees.length ? <tr><td className="timesheet-empty" colSpan={dates.length + 15}>Không có nhân sự phù hợp.</td></tr> : null}</tbody></table>
        </div>
      </div>
      {opened && openEmployee && openCell ? <ScheduleDayPopover anchor={opened} employee={openEmployee} cell={openCell} shift={openCell.holiday ? undefined : cellShift(openCell)} shifts={openCell.holiday ? [] : shiftsForCell(openCell)} canManage={false} onClose={() => setOpened(null)} onEdit={() => {}} /> : null}
    </section>
  );
}
