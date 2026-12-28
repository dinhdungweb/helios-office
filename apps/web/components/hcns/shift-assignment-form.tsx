"use client";

import { useScrollToError } from "@/components/ui/use-scroll-to-error";
import { useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { CaretDown, Plus, X } from "@/lib/icons";
import { saveAssignmentPlanAction } from "@/lib/assignment-plan-actions";
import { planColumns, type ShiftPlanMode } from "@/lib/shift-plan";
import { minuteToTime, type ScheduleGrid } from "@/lib/shift-format";
import type { AssignmentConfig, AssignmentOptions, AssignmentRow, AssignmentSaved, PlanCondition } from "@/lib/assignment-plan";
import { AssignmentMultiSelect } from "./assignment-multi-select";
import { AssignmentConditions } from "./assignment-conditions";
import { AssignmentAttachments } from "./assignment-attachments";
import styles from "./shift-assignment-form.module.css";

function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return <div className={styles.field}><span>{label}{required ? <b> *</b> : null}</span>{children}</div>;
}

export function ShiftAssignmentForm({ grid, today, options, initial }: { grid: ScheduleGrid; today: string; options: AssignmentOptions; initial?: AssignmentSaved }) {
  const router = useRouter(); const [pending, startTransition] = useTransition(); const [uploading,setUploading] = useState(false);
  const saved = initial?.config;
  const [title, setTitle] = useState(initial?.title ?? ""); const [scope,setScope] = useState<AssignmentConfig["kind"]>(saved?.kind ?? "groups"); const [category,setCategory] = useState(saved?.category ?? "regular");
  const [mode,setMode] = useState<ShiftPlanMode>(saved?.mode ?? "weekly"); const [from,setFrom] = useState(saved?.from ?? today); const [to,setTo] = useState(saved?.to ?? ""); const [cycle,setCycle] = useState(saved?.cycle ?? 3);
  const [conditions,setConditions] = useState<PlanCondition[][]>(saved?.conditions.length ? saved.conditions : [[{ field:"departmentId",operator:"in",values:[] },{ field:"positionId",operator:"in",values:[] },{ field:"jobTitleId",operator:"in",values:[] }]]);
  const [groupSlots,setGroupSlots] = useState<Record<string,string[]>>(saved?.kind === "groups" ? saved.rows[0]?.slots ?? {} : {});
  const [rows,setRows] = useState<AssignmentRow[]>(saved?.kind !== "groups" && saved?.rows.length ? saved.rows : [{ id:"initial",employeeIds:[],date:today,slots:{},autoAttendance:false }]);
  const [files,setFiles] = useState(initial?.files ?? []); const [error,setError] = useState<string | null>(null);
  const errorRef = useScrollToError(error);
  const disabled = pending || uploading;
  const columns = planColumns(mode,from,to,cycle);
  const shiftOptions = [{ value:"off",label:"Nghỉ tuần" },{ value:"cancel",label:"Nghỉ thường/Hủy ca" },{ value:"auto",label:"Tự động lấy ca" },...grid.shifts.filter(s => s.status === "active").map(s => ({ value:s.id,label:s.code,description:`${s.name} (${minuteToTime(s.startMinute)} – ${minuteToTime(s.endMinute)})` }))];
  const editRow = (id: string, changes: Partial<AssignmentRow>) => setRows(current => current.map(row => row.id === id ? { ...row,...changes } : row));
  const shiftPicker = (value: string[], onChange: (value:string[]) => void, label:string) => <AssignmentMultiSelect label={label} value={value} options={shiftOptions} onChange={onChange} disabled={disabled} shifts />;
  const save = () => {
    setError(null);
    if (!title.trim()) { setError("Nhập tiêu đề phân ca."); return; }
    const fixedDates = rows.map(r => r.date).filter(Boolean).sort();
    const cleanSlots = (slots: Record<string,string[]>) => Object.fromEntries(Object.entries(slots).filter(([key,values]) => columns.some(column => column.key === key) && values.length));
    const config: AssignmentConfig = { kind:scope,category,mode,from:mode === "fixed" && scope === "individual" ? fixedDates[0] ?? from : from,to:mode === "fixed" && scope === "individual" ? fixedDates.at(-1) ?? from : to || null,cycle,
      conditions:scope === "individual" ? [] : conditions.map(group => group.filter(c => !["in","not_in","eq","neq","contains","before","after","between"].includes(c.operator) || c.values.some(Boolean))).filter(group => group.length),
      rows:scope === "groups" ? [{ id:"groups",employeeIds:[],date:from,slots:cleanSlots(groupSlots) }] : rows.map(row => ({ ...row, slots:cleanSlots(row.slots) })),
      fileIds:files.map(file => file.id) };
    startTransition(async () => {
      const result = await saveAssignmentPlanAction(title.trim(),config,initial?.id || undefined,initial?.updatedAt,initial?.id ? { openedFileIds:initial.config.fileIds } : {});
      if (!result.ok) { setError(result.error); return; }
      router.push(`/user/attendance/shift-schedule/plans/${result.data.id}`); router.refresh();
    });
  };
  return <main className={styles.page}><form className={styles.form} onSubmit={event => { event.preventDefault(); save(); }}>
    <details open className={styles.section}><summary><CaretDown size={14} />Thông tin chung</summary><div className={styles.narrow}>
      <Field label="Tiêu đề" required><input aria-label="Tiêu đề phân ca" maxLength={180} required value={title} onChange={e => setTitle(e.target.value)} placeholder="Tiêu đề" disabled={disabled} /></Field>
      <Field label="Kiểu phân ca" required><FormSelect ariaLabel="Kiểu phân ca" menuLabel="Chọn kiểu phân ca" placeholder="Chọn kiểu phân ca" value={scope} onValueChange={value => { setScope(value as AssignmentConfig["kind"]); if(value === "mobile") setMode("fixed"); }} disabled={disabled} options={[{ value:"groups",label:"Phân ca cho phòng ban, vị trí" },{ value:"individual",label:"Phân ca cá nhân" },{ value:"mobile",label:"Phân ca lưu động" }]} /></Field>
      <Field label="Loại ca" required><FormSelect ariaLabel="Loại ca" menuLabel="Chọn loại ca" placeholder="Chọn loại ca" value={category} onValueChange={value => setCategory(value as AssignmentConfig["category"])} disabled={disabled} options={[{ value:"regular",label:"Hành chính" },{ value:"rotating",label:"Ca kíp" }]} /></Field>
      <Field label="Phân công" required><FormSelect ariaLabel="Phân công" menuLabel="Chọn cách phân công" placeholder="Chọn phân công" value={mode} onValueChange={value => setMode(value as ShiftPlanMode)} disabled={disabled} options={[...(scope === "mobile" ? [] : [{ value:"weekly",label:"Lặp theo tuần" }]),{ value:"fixed",label:"Theo ngày cố định" },...(scope === "mobile" ? [] : [{ value:"cycle",label:"Lặp theo chu kỳ ngày" }]),{ value:"range",label:"Theo khoảng ngày" }]} /></Field>
      {mode !== "fixed" || scope === "mobile" ? <div className={styles.datePair}><Field label="Từ ngày" required={scope === "mobile"}><FormDatePicker ariaLabel="Từ ngày" value={from} onValueChange={setFrom} placeholder="dd/mm/yyyy" disabled={disabled} /></Field><Field label="Đến ngày" required={scope === "mobile" || mode === "range"}><FormDatePicker ariaLabel="Đến ngày" value={to} min={from} onValueChange={setTo} placeholder="dd/mm/yyyy" disabled={disabled} /></Field></div> : null}
      {mode === "fixed" && scope === "groups" ? <Field label="Ngày" required><FormDatePicker ariaLabel="Ngày phân ca" value={from} onValueChange={setFrom} placeholder="dd/mm/yyyy" disabled={disabled} /></Field> : null}
      {mode === "cycle" ? <label className={styles.cycle}>Phân công này sẽ lặp <input aria-label="Số ngày chu kỳ" type="number" min={1} max={31} value={cycle} onChange={e => setCycle(Math.min(31,Math.max(1,Number(e.target.value))))} disabled={disabled} /> ngày 1 lần</label> : null}
    </div></details>
    <details open className={styles.section}><summary><CaretDown size={14} />Thông tin phân công</summary>
      {scope !== "individual" ? <AssignmentConditions groups={conditions} onChange={setConditions} options={options} disabled={disabled} /> : null}
      {scope === "groups" ? <div className={styles.tableShell}><table className={styles.groupTable}><thead><tr><th>{mode === "weekly" ? "Thứ" : "Ngày"}</th><th>Ca</th></tr></thead><tbody>{columns.map(column => <tr key={column.key}><td>{column.label}</td><td>{shiftPicker(groupSlots[column.key] ?? [],value => setGroupSlots(slots => ({ ...slots,[column.key]:value })),`Ca ${column.label}`)}</td></tr>)}</tbody></table></div> : <><div className={styles.tableShell} tabIndex={0} aria-label={`Bảng phân ca ${scope === "mobile" ? "lưu động" : "cá nhân"} có thể cuộn ngang`}><table className={styles.peopleTable}><thead><tr><th></th><th>Mã NV</th><th>Nhân sự *</th>{scope !== "mobile" ? <th>Vị trí</th> : null}<th>Phòng ban</th>{scope === "mobile" ? <><th>Phòng ban tới hỗ trợ *</th><th>Vị trí *</th><th>Tự động chấm công</th></> : null}{mode === "fixed" ? <th>Ngày *</th> : null}{columns.map(column => <th key={column.key}>{column.label}{mode === "fixed" ? " *" : ""}</th>)}</tr></thead><tbody>{rows.map((row,index) => {
        const employee = options.employees.find(e => e.id === row.employeeIds[0]);
        return <tr key={row.id}><td><button className="icon-button" type="button" aria-label={`Xóa dòng ${index+1}`} disabled={disabled || rows.length === 1} onClick={() => setRows(current => current.filter(r => r.id !== row.id))}><X size={15} /></button></td><td>{employee?.code ?? "—"}</td><td><FormSelect ariaLabel={`Nhân sự dòng ${index+1}`} menuLabel="Chọn nhân sự" placeholder="Chọn nhân sự" value={row.employeeIds[0] ?? ""} onValueChange={value => editRow(row.id,{ employeeIds:[value] })} floating disabled={disabled} options={options.employees.map(e => ({ value:e.id,label:e.fullName,description:e.code }))} /></td>{scope !== "mobile" ? <td>{employee?.position?.name ?? "—"}</td> : null}<td>{employee?.department.name ?? "—"}</td>
          {scope === "mobile" ? <><td><FormSelect ariaLabel={`Phòng ban tới hỗ trợ dòng ${index+1}`} menuLabel="Chọn phòng ban" placeholder="Chọn một" value={row.departmentId ?? ""} onValueChange={departmentId => editRow(row.id,{departmentId})} options={options.departments.map(d => ({value:d.id,label:d.name}))} floating disabled={disabled} /></td><td><FormSelect ariaLabel={`Vị trí hỗ trợ dòng ${index+1}`} menuLabel="Chọn vị trí" placeholder="Chọn một" value={row.positionId ?? ""} onValueChange={positionId => editRow(row.id,{positionId})} options={options.positions.map(p => ({value:p.id,label:p.name}))} floating disabled={disabled} /></td><td><FormSelect ariaLabel={`Tự động chấm công dòng ${index+1}`} menuLabel="Tự động chấm công" placeholder="Chọn một" value={row.autoAttendance ? "yes" : "no"} onValueChange={v => editRow(row.id,{autoAttendance:v === "yes"})} options={[{value:"no",label:"Không"},{value:"yes",label:"Có"}]} floating disabled={disabled} /></td></> : null}
          {mode === "fixed" ? <td><FormDatePicker ariaLabel={`Ngày dòng ${index+1}`} placeholder="dd/mm/yyyy" value={row.date} onValueChange={date => editRow(row.id,{date})} floating disabled={disabled} /></td> : null}{columns.map(column => <td key={column.key}>{shiftPicker(row.slots[column.key] ?? [],value => editRow(row.id,{slots:{...row.slots,[column.key]:value}}),`Ca dòng ${index+1}, ${column.label}`)}</td>)}</tr>;
      })}</tbody></table></div><button className={styles.addRow} type="button" aria-label="Thêm dòng phân ca" disabled={disabled} onClick={() => setRows(current => [...current,{id:crypto.randomUUID(),employeeIds:[],date:from,slots:{},autoAttendance:false}])}><Plus size={17} /></button></>}
    </details>
    <AssignmentAttachments files={files} onChange={setFiles} disabled={pending} onBusy={setUploading} />
    {error ? <p ref={errorRef} role="alert" className={styles.error}>{error}</p> : null}
    <footer className={styles.footer}><button className="primary-button" type="submit" disabled={disabled}>{pending ? "ĐANG XỬ LÝ..." : "CẬP NHẬT"}</button><Link className="secondary-button" href="/user/attendance/shift-schedule/plans">HỦY BỎ</Link></footer>
  </form></main>;
}
