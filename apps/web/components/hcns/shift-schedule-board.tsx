"use client";

import { useMemo, useState, useTransition, type CSSProperties } from "react";
import type { Route } from "next";
import Link from "next/link";
import { FormSelect } from "@/components/ui/form-controls";
import { TimesheetMonthControl } from "@/components/attendance/timesheet-controls";
import { ScheduleSearch } from "./shift-schedule-controls";
import { ScheduleDayPopover } from "./shift-schedule-day-popover";
import { CaretLeft, CaretRight, Eye, Export, GearSix, PencilSimple, CaretDown } from "@/lib/icons";
import { exportCsv } from "@/lib/csv-export";
import ui from "@/components/attendance/timesheet.module.css";
import styles from "./shift-schedule.module.css";
import { useRouter } from "next/navigation";
import { StateBlock } from "@/components/ui/primitives";
import { ShiftBulkDialog } from "@/components/hcns/shift-bulk-dialog";
import { assignShiftsAction, clearAssignmentsAction, setDepartmentDefaultShiftAction, type ShiftActionResult } from "@/lib/shift-actions";
import { addCalendarDays, type ScheduleCell, type ScheduleData, type ScheduleShift, type ShiftPatternData } from "@/lib/shift-format";

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const SOURCE_LABELS: Record<ScheduleCell["source"], string> = {
  assignment: "Xếp riêng",
  department: "Mặc định phòng ban",
  company: "Mặc định công ty",
  none: "Ngày nghỉ"
};

const cellKey = (employeeId: string, date: string) => `${employeeId}|${date}`;

function dayLabel(date: string) {
  const [, month, day] = date.split("-");
  return { weekday: WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()], short: `${day}/${month}` };
}

function ShiftBadge({ cell, shift }: { cell: ScheduleCell; shift: ScheduleShift | undefined }) {
  if (!cell.shiftId || !shift) return <span className={styles.off}>N</span>;
  return <span className={styles.code} style={{ "--shift-color": shift.color ?? "var(--color-text-primary)" } as CSSProperties}>{shift.code}</span>;
}

type BoardProps = { data: ScheduleData; departmentId: string; patterns: ShiftPatternData; view: "week" | "month"; q: string; canManage: boolean };

// AT-07: shift schedule by week or month for the people in the viewer's scope. Assigned cells are
// solid; cells that come from a department or company default are faded. AT-08: bulk scheduling.
export function ShiftScheduleBoard({ data, departmentId, patterns, view, q, canManage }: BoardProps) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [selecting, setSelecting] = useState(false);
  const [opened, setOpened] = useState<{ employeeId: string; date: string; x: number; y: number } | null>(null);
  const [targetShift, setTargetShift] = useState("");
  const [bulkOpen, setBulkOpen] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [isPending, startTransition] = useTransition();

  const grid = data.source === "api" ? data.grid : null;
  const departments = useMemo(() => {
    const map = new Map<string, string>();
    grid?.employees.forEach((employee) => map.set(employee.department.id, employee.department.name));
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [grid]);

  if (data.source === "unavailable" || !grid) {
    return (
      <StateBlock tone="error" title="Chưa tải được lịch ca">
        {data.source === "unavailable" ? data.error : ""}
      </StateBlock>
    );
  }

  const shiftsById = new Map(grid.shifts.map((shift) => [shift.id, shift]));
  const activeShifts = grid.shifts.filter((shift) => shift.status === "active");
  const holidays = new Map(grid.holidays.map((holiday) => [holiday.date, holiday]));
  const employees = grid.employees.filter((employee) => (!departmentId || employee.department.id === departmentId) && `${employee.fullName} ${employee.code}`.toLocaleLowerCase("vi").includes(q.trim().toLocaleLowerCase("vi")));
  const dates = Array.from({ length: Math.round((Date.parse(grid.to) - Date.parse(grid.from)) / 86400000) + 1 }, (_, index) => addCalendarDays(grid.from, index));
  const employed = (employee: typeof employees[number], date: string) => (!employee.startDate || date >= employee.startDate) && (!employee.endDate || date <= employee.endDate);
  const href = (from: string, target: "week" | "month" = view) =>
    `?${new URLSearchParams({ from, view: target, ...(departmentId ? { department: departmentId } : {}), ...(q ? { q } : {}) })}`;
  const previous = view === "month" ? `${addCalendarDays(grid.from, -1).slice(0, 7)}-01` : addCalendarDays(grid.from, -7);
  const next = view === "month" ? addCalendarDays(grid.to, 1) : addCalendarDays(grid.from, 7);


  const toggle = (keys: string[]) =>
    setSelected((current) => {
      const next = new Set(current);
      const allSelected = keys.every((key) => next.has(key));
      keys.forEach((key) => (allSelected ? next.delete(key) : next.add(key)));
      return next;
    });

  const run = (action: () => Promise<ShiftActionResult>, success: string) =>
    startTransition(async () => {
      setMessage(null);
      const result = await action();
      if (result.ok) {
        setSelected(new Set());
        setMessage({ text: success, error: false });
        router.refresh();
      } else {
        setMessage({ text: result.error, error: true });
      }
    });

  // Selected cells grouped by date, so one request per date set covers everyone picked on it.
  const applySelection = (clear: boolean) => {
    const byEmployee = new Map<string, string[]>();
    selected.forEach((key) => {
      const [employeeId, date] = key.split("|");
      byEmployee.set(employeeId, [...(byEmployee.get(employeeId) ?? []), date]);
    });
    const groups = new Map<string, string[]>();
    byEmployee.forEach((employeeDates, employeeId) => {
      const signature = employeeDates.sort().join(",");
      groups.set(signature, [...(groups.get(signature) ?? []), employeeId]);
    });

    const shiftId = targetShift === "off" ? null : targetShift;
    run(async () => {
      for (const [signature, employeeIds] of groups) {
        const result = clear ? await clearAssignmentsAction(employeeIds, signature.split(",")) : await assignShiftsAction(employeeIds, signature.split(","), shiftId);
        if (!result.ok) return result;
      }
      return { ok: true };
    }, clear ? `Đã trả ${selected.size} ô về ca mặc định.` : `Đã xếp ca cho ${selected.size} ô.`);
  };

  const currentDepartment = departments.find((department) => department.id === departmentId);

  const openEmployee = opened ? grid.employees.find((employee) => employee.id === opened.employeeId) : undefined;
  const openCell = openEmployee?.days.find((cell) => cell.date === opened?.date);
  const dateText = (date: string) => date.split("-").reverse().join("/");
  const doExport = () => exportCsv({ filename: `phan-ca-${grid.from}-${grid.to}.csv`, rows: employees, columns: [
    { header: "Mã NV", value: (employee) => employee.code }, { header: "Họ và tên", value: (employee) => employee.fullName },
    { header: "Phòng ban", value: (employee) => employee.department.name }, { header: "Vị trí", value: (employee) => employee.position?.name },
    ...dates.map((date) => ({ header: dateText(date), value: (employee: typeof employees[number]) => { const cell = employee.days.find((day) => day.date === date); return !cell || !employed(employee, date) ? "" : cell.shiftId ? shiftsById.get(cell.shiftId)?.code ?? "" : "N"; } }))
  ] });

  return (
    <section className={`${ui.board} ${styles.board}`} aria-labelledby="shift-schedule-title">
      <div className={ui.toolbar}>
        <div className={styles.title}><h1 id="shift-schedule-title">Bảng phân công lao động từ {dateText(grid.from)} đến {dateText(grid.to)}</h1><small>{currentDepartment?.name ?? "Toàn công ty"}</small></div>
        <div className={ui.actions} role="group" aria-label="Thao tác phân ca">
          <details className={ui.viewMenu}><summary><Eye size={15} />Xem theo</summary><div><Link href={href(grid.from, "month") as Route} aria-current={view === "month" ? "page" : undefined}>Tháng</Link><Link href={href(grid.from, "week") as Route} aria-current={view === "week" ? "page" : undefined}>Tuần</Link></div></details>
          <Link className={ui.monthArrow} href={href(previous) as Route} aria-label={view === "month" ? "Tháng trước" : "Tuần trước"}><CaretLeft size={13} /></Link>
          <TimesheetMonthControl key={grid.from} month={grid.from.slice(0, 7)} disabled={isPending} onChange={(month) => router.push(href(`${month}-01`, "month") as Route)} />
          <Link className={ui.monthArrow} href={href(next) as Route} aria-label={view === "month" ? "Tháng sau" : "Tuần sau"}><CaretRight size={13} /></Link>
          <button className={ui.action} type="button" onClick={doExport}><Export size={15} />Export</button>
          <Link className={ui.action} href="/user/attendance/settings/shifts"><GearSix size={15} />Cài đặt</Link>
          {canManage ? <details className={ui.viewMenu}><summary><PencilSimple size={15} />Phân ca<CaretDown size={12} /></summary><div>
            <button type="button" onClick={(event) => { setSelecting(!selecting); setSelected(new Set()); event.currentTarget.closest("details")?.removeAttribute("open"); }}>{selecting ? "Kết thúc chọn ô" : "Chọn ô để xếp ca"}</button>
            <button type="button" onClick={(event) => { setBulkOpen(true); event.currentTarget.closest("details")?.removeAttribute("open"); }}>Xếp ca hàng loạt / theo lịch lặp</button>
          </div></details> : null}
        </div>
        <div className={ui.mobileSearch}><ScheduleSearch from={grid.from} view={view} department={departmentId} q={q} departments={departments} /></div>
      </div>
      <div className={ui.pagination}><span>Hiển thị {employees.length ? `1 - ${employees.length}` : "0"} / {employees.length} bản ghi</span>{selecting ? <strong className={styles.selectionHint}>Chọn ô, tên nhân sự hoặc tiêu đề ngày để phân ca</strong> : null}</div>
      {message ? <p className={`${styles.message}${message.error ? " is-error" : ""}`} role={message.error ? "alert" : "status"}>{message.text}</p> : null}
      {selecting && currentDepartment ? <div className={styles.defaultShift}><span>Ca mặc định của {currentDepartment.name}</span><FormSelect ariaLabel="Ca mặc định phòng ban" menuLabel="Đổi ca mặc định" placeholder="Chọn ca mặc định" value="" disabled={isPending} options={[{ value: "company", label: "Theo ca mặc định công ty" }, ...activeShifts.map((shift) => ({ value: shift.id, label: `${shift.code} — ${shift.name}` }))]} onValueChange={(value) => run(() => setDepartmentDefaultShiftAction(currentDepartment.id, value === "company" ? null : value), "Đã đổi ca mặc định của phòng ban.")} /></div> : null}
      <div className="timesheet-table-shell" tabIndex={0} aria-label="Lịch phân ca có thể cuộn ngang">
        <table className={`timesheet-table ${styles.table}`}><thead>
          <tr>
            <th className="timesheet-sticky timesheet-col-index" rowSpan={2} scope="col">TT</th><th className="timesheet-sticky timesheet-col-code" rowSpan={2} scope="col">Mã NV</th><th className="timesheet-sticky timesheet-col-name" rowSpan={2} scope="col">Họ và tên</th><th className="timesheet-sticky timesheet-col-department" rowSpan={2} scope="col">Phòng ban</th><th className="timesheet-col-position" rowSpan={2} scope="col">Vị trí</th>
            {dates.map((date) => <th key={date} className={`timesheet-day-head${["T7", "CN"].includes(dayLabel(date).weekday) ? " is-weekend" : ""}`} scope="col"><button className={styles.dayHeading} disabled={!selecting} type="button" onClick={() => toggle(employees.filter((employee) => employed(employee, date)).map((employee) => cellKey(employee.id, date)))} title={holidays.get(date)?.name}>{dayLabel(date).weekday}</button></th>)}
            <th colSpan={2} scope="colgroup" title="Công dự kiến theo lịch ca, không phải công chấm thực tế">Công tổng</th>
          </tr><tr>{dates.map((date) => <th key={date} className={`timesheet-day-head${["T7", "CN"].includes(dayLabel(date).weekday) ? " is-weekend" : ""}`} scope="col" title={holidays.get(date)?.name}>{date.slice(8)}</th>)}<th scope="col">Số công</th><th scope="col">Tổng giờ</th></tr>
        </thead><tbody>{employees.map((employee, index) => <tr key={employee.id}>
          <td className="timesheet-sticky timesheet-col-index">{index + 1}</td><td className="timesheet-sticky timesheet-col-code" title={employee.code}>{employee.code}</td>
          <th className="timesheet-sticky timesheet-col-name" scope="row" title={employee.fullName}>{selecting ? <button type="button" className={styles.personButton} onClick={() => toggle(employee.days.filter((cell) => employed(employee, cell.date)).map((cell) => cellKey(employee.id, cell.date)))}>{employee.fullName}</button> : employee.fullName}</th>
          <td className="timesheet-sticky timesheet-col-department" title={employee.department.name}>{employee.department.name}</td><td className="timesheet-col-position" title={employee.position?.name}>{employee.position?.name ?? "—"}</td>
          {employee.days.map((cell) => { const key = cellKey(employee.id, cell.date); const shift = cell.shiftId ? shiftsById.get(cell.shiftId) : undefined; const active = employed(employee, cell.date); return <td key={cell.date} className={`timesheet-cell${["T7", "CN"].includes(dayLabel(cell.date).weekday) ? " is-weekend" : ""}${holidays.get(cell.date) && holidays.get(cell.date)?.type !== "compensatory_workday" ? " is-holiday" : ""}${selected.has(key) ? ` ${styles.selected}` : ""}`}>
            {active ? <button type="button" aria-label={`${employee.fullName}, ngày ${dateText(cell.date)}: ${shift?.code ?? "Nghỉ"}`} aria-pressed={selecting ? selected.has(key) : undefined} title={`${shift?.name ?? "Ngày nghỉ"} · ${SOURCE_LABELS[cell.source]}`} onClick={(event) => {
              if (selecting || (canManage && (event.ctrlKey || event.metaKey))) { setSelecting(true); toggle([key]); return; }
              const rect = event.currentTarget.getBoundingClientRect(); setOpened({ employeeId: employee.id, date: cell.date, x: rect.left, y: rect.bottom + 4 });
            }}><ShiftBadge cell={cell} shift={shift} /></button> : <span />}
          </td>; })}
          <td className="timesheet-total" title="Số công dự kiến theo lịch ca">{employee.days.every((cell) => !employed(employee, cell.date) || !cell.shiftId || shiftsById.get(cell.shiftId)?.workUnits !== undefined) ? Number(employee.days.reduce((sum, cell) => sum + (employed(employee, cell.date) && cell.shiftId ? shiftsById.get(cell.shiftId)?.workUnits ?? 0 : 0), 0).toFixed(2)) : "—"}</td>
          <td className="timesheet-total" title="Số giờ dự kiến theo lịch ca, đã trừ nghỉ giữa ca">{employee.days.every((cell) => !employed(employee, cell.date) || !cell.shiftId || shiftsById.get(cell.shiftId)?.requiredMinutes !== undefined) ? Number((employee.days.reduce((sum, cell) => sum + (employed(employee, cell.date) && cell.shiftId ? shiftsById.get(cell.shiftId)?.requiredMinutes ?? 0 : 0), 0) / 60).toFixed(2)) : "—"}</td>
        </tr>)}{!employees.length ? <tr><td className="timesheet-empty" colSpan={dates.length + 7}>Không có nhân sự phù hợp.</td></tr> : null}</tbody></table>
      </div>
      {selecting ? <div className={styles.selectionBar} role="region" aria-label="Xếp ca cho ô đã chọn"><strong>Đã chọn {selected.size} ô</strong><FormSelect ariaLabel="Ca để xếp" menuLabel="Chọn ca làm việc" placeholder="Chọn ca" value={targetShift} onValueChange={setTargetShift} options={[...activeShifts.map((shift) => ({ value: shift.id, label: `${shift.code} — ${shift.name}` })), { value: "off", label: "Nghỉ" }]} /><button className="primary-button" disabled={!selected.size || !targetShift || isPending} type="button" onClick={() => applySelection(false)}>XẾP CA</button><button className="secondary-button" disabled={!selected.size || isPending} type="button" onClick={() => applySelection(true)}>VỀ MẶC ĐỊNH</button><button className="secondary-button" type="button" onClick={() => { setSelected(new Set()); setSelecting(false); }}>HỦY BỎ</button></div> : null}
      {bulkOpen && canManage ? <ShiftBulkDialog grid={grid} patterns={patterns.source === "api" ? patterns.patterns : []} preselectedEmployeeIds={[...new Set([...selected].map((key) => key.split("|")[0]))]} onClose={() => setBulkOpen(false)} onDone={(text) => { setSelected(new Set()); setMessage({ text, error: false }); }} /> : null}
      {opened && openEmployee && openCell ? <ScheduleDayPopover anchor={opened} employee={openEmployee} cell={openCell} shift={openCell.shiftId ? shiftsById.get(openCell.shiftId) : undefined} canManage={canManage} onClose={() => setOpened(null)} onEdit={() => { setSelected(new Set([cellKey(openEmployee.id, openCell.date)])); setSelecting(true); setOpened(null); }} /> : null}
    </section>
  );
}
