"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSelect, FormCheckbox } from "@/components/ui/form-controls";
import { CaretDown, Plus, X } from "@/lib/icons";
import { saveCalendarAssignmentsAction } from "@/lib/shift-actions";
import { buildShiftPlan, planColumns, type ShiftPlanMode, type ShiftPlanRow } from "@/lib/shift-plan";
import type { ScheduleGrid } from "@/lib/shift-format";
import styles from "./shift-assignment-form.module.css";

function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return <div className={styles.field}><span>{label}{required ? <b> *</b> : null}</span>{children}</div>;
}

function MultiPicker({ label, options, value, onChange }: { label: string; options: Array<{ value: string; label: string }>; value: string[]; onChange: (values: string[]) => void }) {
  const id = useId(); const [search, setSearch] = useState("");
  return <details className={styles.multi} onKeyDown={(event) => { if (event.key === "Escape") { event.currentTarget.removeAttribute("open"); event.currentTarget.querySelector("summary")?.focus(); } }}>
    <summary aria-label={label} aria-controls={id}>{value.length ? options.filter((item) => value.includes(item.value)).map((item) => item.label).join(", ") : label}<CaretDown size={16} /></summary>
    <div id={id}><input aria-label={`Tìm ${label.toLowerCase()}`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm kiếm" />
      {options.filter((item) => item.label.toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi"))).map((item) => <FormCheckbox key={item.value} label={item.label} checked={value.includes(item.value)} onChange={() => onChange(value.includes(item.value) ? value.filter((v) => v !== item.value) : [...value, item.value])} />)}
      <button className="text-button" type="button" onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}>XONG</button>
    </div>
  </details>;
}

export function ShiftAssignmentForm({ grid, today }: { grid: ScheduleGrid; today: string }) {
  const router = useRouter(); const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(""); const [scope, setScope] = useState("groups"); const [category, setCategory] = useState("regular");
  const [mode, setMode] = useState<ShiftPlanMode>("weekly"); const [from, setFrom] = useState(today); const [to, setTo] = useState(""); const [cycle, setCycle] = useState(3);
  const [departmentIds, setDepartmentIds] = useState<string[]>([]); const [positionIds, setPositionIds] = useState<string[]>([]);
  const [groupSlots, setGroupSlots] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<ShiftPlanRow[]>([{ id: "initial", employeeIds: [], date: today, slots: {} }]);
  const [error, setError] = useState<string | null>(null);
  const departments = [...new Map(grid.employees.map((e) => [e.department.id, { value: e.department.id, label: e.department.name }])).values()];
  const positions = [...new Map(grid.employees.flatMap((e) => e.position ? [[e.position.id, { value: e.position.id, label: e.position.name }] as const] : [])).values()];
  const columns = planColumns(mode, from, to, cycle);
  const shiftOptions = [{ value: "", label: "Chọn ca" }, ...grid.shifts.filter((shift) => shift.status === "active").map((shift) => ({ value: shift.id, label: `${shift.code} — ${shift.name}` })), { value: "off", label: "Nghỉ" }];
  const editRow = (id: string, changes: Partial<ShiftPlanRow>) => setRows((current) => current.map((row) => row.id === id ? { ...row, ...changes } : row));
  const shiftPicker = (value: string, onChange: (value: string) => void, label: string) => <FormSelect ariaLabel={label} menuLabel="Chọn ca" placeholder="Chọn ca" value={value} onValueChange={onChange} options={shiftOptions} floating disabled={pending} />;
  const save = () => {
    setError(null);
    try {
      if (!title.trim()) throw new Error("Nhập tiêu đề phân ca.");
      const targets = grid.employees.filter((e) => (!departmentIds.length || departmentIds.includes(e.department.id)) && (!positionIds.length || (e.position && positionIds.includes(e.position.id))));
      if (scope === "groups" && !departmentIds.length && !positionIds.length) throw new Error("Chọn phòng ban hoặc vị trí áp dụng.");
      const entries = scope === "groups" ? [{ id: "groups", employeeIds: targets.map((e) => e.id), date: from, slots: groupSlots }] : rows;
      const cells = buildShiftPlan(mode, from, to, cycle, entries, grid.employees);
      startTransition(async () => {
        const result = await saveCalendarAssignmentsAction({ title: `${title.trim()} · ${category === "regular" ? "Hành chính" : "Ca kíp"}`, cells });
        if (!result.ok) { setError(result.error); return; }
        router.push(`/user/attendance/shift-schedule?from=${cells[0].date}&saved=${result.data.assigned}`); router.refresh();
      });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Kiểm tra thông tin phân ca."); }
  };
  return <main className={styles.page}><form className={styles.form} onSubmit={(event) => { event.preventDefault(); save(); }}>
    <details open className={styles.section}><summary><CaretDown size={14} />Thông tin chung</summary><div className={styles.narrow}>
      <Field label="Tiêu đề" required><input aria-label="Tiêu đề phân ca" maxLength={180} required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Tiêu đề" disabled={pending} /></Field>
      <Field label="Kiểu phân ca" required><FormSelect ariaLabel="Kiểu phân ca" menuLabel="Chọn kiểu phân ca" placeholder="Chọn kiểu phân ca" value={scope} onValueChange={setScope} disabled={pending} options={[{ value: "groups", label: "Phân ca cho phòng ban, vị trí" }, { value: "individual", label: "Phân ca cá nhân" }]} /></Field>
      <Field label="Loại ca" required><FormSelect ariaLabel="Loại ca" menuLabel="Chọn loại ca" placeholder="Chọn loại ca" value={category} onValueChange={setCategory} disabled={pending} options={[{ value: "regular", label: "Hành chính" }, { value: "rotating", label: "Ca kíp" }]} /></Field>
      <Field label="Phân công" required><FormSelect ariaLabel="Phân công" menuLabel="Chọn cách phân công" placeholder="Chọn phân công" value={mode} onValueChange={(value) => setMode(value as ShiftPlanMode)} disabled={pending} options={[{ value: "weekly", label: "Lặp theo tuần" }, { value: "fixed", label: "Theo ngày cố định" }, { value: "cycle", label: "Lặp theo chu kỳ ngày" }, { value: "range", label: "Theo khoảng ngày" }]} /></Field>
      {mode !== "fixed" ? <div className={styles.datePair}><Field label="Từ ngày"><FormDatePicker ariaLabel="Từ ngày" value={from} onValueChange={setFrom} placeholder="dd/mm/yyyy" disabled={pending} /></Field><Field label="Đến ngày"><FormDatePicker ariaLabel="Đến ngày" value={to} min={from} onValueChange={setTo} placeholder="dd/mm/yyyy" disabled={pending} /></Field></div> : null}
      {mode === "fixed" && scope === "groups" ? <Field label="Ngày" required><FormDatePicker ariaLabel="Ngày phân ca" value={from} onValueChange={setFrom} placeholder="dd/mm/yyyy" disabled={pending} /></Field> : null}
      {mode === "cycle" ? <label className={styles.cycle}>Phân công này sẽ lặp <input aria-label="Số ngày chu kỳ" type="number" min={1} max={31} value={cycle} onChange={(event) => setCycle(Math.min(31, Math.max(1, Number(event.target.value))))} disabled={pending} /> ngày 1 lần</label> : null}
    </div></details>
    <details open className={styles.section}><summary><CaretDown size={14} />Thông tin phân công</summary>
      {scope === "groups" ? <><div className={styles.narrow}><h3>Đối tượng áp dụng</h3><div className={styles.condition}><span>Phòng ban thuộc</span><MultiPicker label="Chọn phòng ban" options={departments} value={departmentIds} onChange={setDepartmentIds} /></div><div className={styles.condition}><span>Vị trí thuộc</span><MultiPicker label="Chọn vị trí" options={positions} value={positionIds} onChange={setPositionIds} /></div></div>
        <div className={styles.tableShell}><table className={styles.groupTable}><thead><tr><th>{mode === "weekly" ? "Thứ" : "Ngày"}</th><th>Ca</th></tr></thead><tbody>{columns.map((column) => <tr key={column.key}><td>{column.label}</td><td>{shiftPicker(groupSlots[column.key] ?? "", (value) => setGroupSlots((slots) => ({ ...slots, [column.key]: value })), `Ca ${column.label}`)}</td></tr>)}</tbody></table></div>
      </> : <><div className={styles.tableShell} tabIndex={0} aria-label="Bảng phân ca cá nhân có thể cuộn ngang"><table className={styles.peopleTable}><thead><tr><th></th><th>Mã NV</th><th>Nhân sự</th><th>Vị trí</th><th>Phòng ban</th>{mode === "fixed" ? <th>Ngày</th> : null}{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead><tbody>{rows.map((row, index) => {
        const employee = grid.employees.find((e) => e.id === row.employeeIds[0]);
        return <tr key={row.id}><td><button className="icon-button" type="button" aria-label={`Xóa dòng ${index + 1}`} disabled={pending || rows.length === 1} onClick={() => setRows((current) => current.filter((item) => item.id !== row.id))}><X size={15} /></button></td><td>{employee?.code ?? "—"}</td><td><FormSelect ariaLabel={`Nhân sự dòng ${index + 1}`} menuLabel="Chọn nhân sự" placeholder="Chọn nhân sự" value={row.employeeIds[0] ?? ""} onValueChange={(value) => editRow(row.id, { employeeIds: [value] })} floating disabled={pending} options={grid.employees.map((e) => ({ value: e.id, label: e.fullName, description: e.code }))} /></td><td>{employee?.position?.name ?? "—"}</td><td>{employee?.department.name ?? "—"}</td>{mode === "fixed" ? <td><FormDatePicker ariaLabel={`Ngày dòng ${index + 1}`} placeholder="dd/mm/yyyy" value={row.date} onValueChange={(date) => editRow(row.id, { date })} floating disabled={pending} /></td> : null}{columns.map((column) => <td key={column.key}>{shiftPicker(row.slots[column.key] ?? "", (value) => editRow(row.id, { slots: { ...row.slots, [column.key]: value } }), `Ca dòng ${index + 1}, ${column.label}`)}</td>)}</tr>;
      })}</tbody></table></div><button className={styles.addRow} type="button" aria-label="Thêm dòng phân ca" disabled={pending} onClick={() => setRows((current) => [...current, { id: crypto.randomUUID(), employeeIds: [], date: today, slots: {} }])}><Plus size={17} /></button></>}
      {mode === "weekly" ? <p className={styles.help}>Thứ 7 lẻ/chẵn tính theo lần xuất hiện trong tháng. Để trống ca để giữ lịch hiện tại.</p> : null}
    </details>
    {error ? <p role="alert" className={styles.error}>{error}</p> : null}
    <footer className={styles.footer}><button className="primary-button" type="submit" disabled={pending}>{pending ? "ĐANG XỬ LÝ..." : "CẬP NHẬT"}</button><Link className="secondary-button" href="/user/attendance/shift-schedule">HỦY BỎ</Link></footer>
  </form></main>;
}
