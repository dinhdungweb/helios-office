"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, ModalDialog, StateBlock } from "@/components/ui/primitives";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { saveAutomaticAttendance, removeAutomaticAttendance } from "@/lib/automatic-attendance-actions";
import type { AutomaticInput, AutomaticList, AutomaticPerson, AutomaticQuery, AutomaticRule } from "@/lib/automatic-attendance-types";
import { parseAutomaticImport } from "@/lib/automatic-attendance-import";
import styles from "./automatic-attendance.module.css";
import sub from "./attendance-subreport.module.css";

type Draft = { key: number; employeeId: string; startDate: string; endDate: string };
const empty = (key: number): Draft => ({ key, employeeId: "", startDate: "", endDate: "" });
const date = (value?: string | null) => value ? value.slice(0, 10).split("-").reverse().join("/") : "—";
export function AutomaticAttendanceBoard({ data, people, canManage, query }: { data: AutomaticList; people: AutomaticPerson[]; canManage: boolean; query: AutomaticQuery }) {
  const router = useRouter();
  const editor = useRef<HTMLDialogElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState("");
  const [draft, setDraft] = useState<Draft[]>([empty(0)]);
  const counter = useRef(1);
  const [editing, setEditing] = useState<AutomaticRule | null>(null);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const [deleteIds, setDeleteIds] = useState<string[]>([]);
  const deletion = useRef<HTMLDialogElement>(null);
  const openedFromShortcut=useRef(false);
  useEffect(()=>{if(query.initialCreate&&canManage&&!openedFromShortcut.current){openedFromShortcut.current=true;editor.current?.showModal();}},[query.initialCreate,canManage]);
  const open = (row?: AutomaticRule) => {
    setMessage(""); setEditing(row ?? null);
    setDraft(row ? [{ key: 0, employeeId: row.employeeId, startDate: row.startDate?.slice(0,10) ?? "", endDate: row.endDate?.slice(0,10) ?? "" }] : [empty(counter.current++)]);
    editor.current?.showModal();
  };
  const change = (key: number, update: Partial<Draft>) => setDraft(rows => rows.map(row => row.key === key ? { ...row, ...update } : row));
  function save() {
    setMessage("");
    if (draft.some(row => !row.employeeId || (row.startDate && row.endDate && row.startDate > row.endDate))) { setMessage("Chọn nhân sự và khoảng ngày hợp lệ."); return; }
    const rows: AutomaticInput[] = draft.map(row => ({ employeeId: row.employeeId, startDate: row.startDate || null, endDate: row.endDate || null }));
    startTransition(async () => {
      const result = await saveAutomaticAttendance(rows, editing?.id);
      if (!result.ok) { setMessage(result.error); return; }
      editor.current?.close(); setSelected([]); router.refresh();
    });
  }
  const askDelete = (ids: string[]) => { setMessage(""); setDeleteIds(ids); deletion.current?.showModal(); };
  function remove() {
    startTransition(async () => {
      const result=await removeAutomaticAttendance(deleteIds);if(!result.ok){setMessage(result.error);router.refresh();return;}
      deletion.current?.close(); setSelected([]); router.refresh();
    });
  }
  async function importWorkbook(file: File) {
    setImportError("");
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("File tối đa 5 MB.");
      const ExcelJS = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const sheet = workbook.worksheets[0];
      if (!sheet || sheet.rowCount > 101) throw new Error("File phải có tối đa 100 dòng dữ liệu.");
      const values: unknown[][] = [];
      for (let index = 1; index <= sheet.rowCount; index++) {
        const row = sheet.getRow(index);
        values.push(Array.from({ length: row.cellCount }, (_, column) => row.getCell(column+1).value));
      }
      const imported = parseAutomaticImport(values, people);
      setEditing(null); setMessage("");
      setDraft(imported.map(row => ({ key: counter.current++, employeeId: row.employeeId, startDate: row.startDate ?? "", endDate: row.endDate ?? "" })));
      editor.current?.showModal();
    } catch (error) { setImportError(error instanceof Error ? error.message : "Không đọc được file."); }
  }
  async function exportRows(template = false) {
    const rows = data.items.filter(row => !selected.length || selected.includes(row.id));
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Tự động chấm công");
    sheet.addRow(["Mã NV", "Nhân sự", "Bắt đầu", "Kết thúc", "Phòng ban", "Vị trí", "Chức danh"]);
    if (!template) rows.forEach(row => sheet.addRow([row.employee.code, row.employee.fullName, date(row.startDate), date(row.endDate), row.employee.department.name, row.employee.position?.name ?? "", row.employee.jobTitle?.name ?? ""]));
    const bytes = await workbook.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a"); a.href = url; a.download = template ? "mau-tu-dong-cham-cong.xlsx" : "tu-dong-cham-cong.xlsx"; a.click(); URL.revokeObjectURL(url);
  }
  const departments=Array.from(new Map(people.map(person=>[person.department.id,person.department])).values());
  const jobTitles=Array.from(new Map(people.flatMap(person=>person.jobTitle?[[person.jobTitle.id,person.jobTitle] as const]:[])).values());
  const href = (page: number) => `/user/attendance/timesheet/automatic?q=${encodeURIComponent(query.q ?? "")}&from=${query.from ?? ""}&to=${query.to ?? ""}&departmentId=${encodeURIComponent(query.departmentId??"")}&jobTitleId=${encodeURIComponent(query.jobTitleId??"")}&match=${query.match??"and"}&page=${page}` as const;
  return <main className={sub.page}>
    <div className={styles.toolbar}>
      <details className={sub.filterPanel} open={Boolean(query.q||query.from||query.to||query.departmentId||query.jobTitleId)}><summary>Tìm kiếm và bộ lọc</summary><form className={sub.toolbar}><label>Tìm kiếm<input name="q" defaultValue={query.q} placeholder="Mã NV, họ tên" /></label><label>Từ ngày<FormDatePicker floating name="from" defaultValue={query.from ?? ""} ariaLabel="Từ ngày" placeholder="Từ ngày" /></label><label>Đến ngày<FormDatePicker floating name="to" defaultValue={query.to ?? ""} ariaLabel="Đến ngày" placeholder="Đến ngày" /></label>{canManage&&<><label>Phòng ban<select name="departmentId" defaultValue={query.departmentId??""}><option value="">Tất cả</option>{departments.map(d=><option value={d.id} key={d.id}>{d.name}</option>)}</select></label><label>Chức danh<select name="jobTitleId" defaultValue={query.jobTitleId??""}><option value="">Tất cả</option>{jobTitles.map(d=><option value={d.id} key={d.id}>{d.name}</option>)}</select></label></>}<label>Kết hợp<select name="match" defaultValue={query.match??"and"}><option value="and">Và</option><option value="or">Hoặc</option></select></label><button className="secondary-button">Tìm kiếm</button><Link className="secondary-button" href="/user/attendance/timesheet/automatic">Bỏ lọc</Link></form></details>
      <div className={styles.actions}>{canManage && <Button variant="primary" onClick={() => open()}>Tạo mới</Button>}{canManage && <><Button onClick={() => importInput.current?.click()}>Import</Button><Button variant="text" onClick={() => void exportRows(true)}>Tải mẫu</Button><input ref={importInput} type="file" accept=".xlsx" hidden onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void importWorkbook(file); }} /></>}{canManage && selected.length > 0 && <Button onClick={() => askDelete(selected)}>Xóa ({selected.length})</Button>}<Button onClick={() => void exportRows()}>{selected.length ? "Export đã chọn" : "Export trang"}</Button><Link className="secondary-button" href="/user/attendance/settings/shifts">Cài đặt</Link></div>
    </div>
    {importError && <p className={styles.error} role="alert">{importError}</p>}
    <div className={sub.pagination}><span>{selected.length ? `Đã chọn ${selected.length} bản ghi` : `Hiển thị ${data.total ? (data.page - 1) * data.limit + 1 : 0} – ${Math.min(data.page * data.limit, data.total)} / ${data.total} bản ghi`}</span>{data.page > 1 && <Link href={href(data.page - 1)}>Trang trước</Link>}<span>Trang {data.page}/{data.pageCount}</span>{data.page < data.pageCount && <Link href={href(data.page + 1)}>Trang sau</Link>}</div>
    <div className={sub.tableWrap}><table className={sub.table}><thead><tr><th><input type="checkbox" aria-label="Chọn tất cả bản ghi trên trang" checked={data.items.length > 0 && selected.length === data.items.length} onChange={e => setSelected(e.target.checked ? data.items.map(row => row.id) : [])} /></th><th>Mã NV</th><th>Họ và tên</th><th>Bắt đầu</th><th>Kết thúc</th><th>Phòng ban</th><th>Vị trí</th><th>Chức danh</th>{canManage && <th>Thao tác</th>}</tr></thead>
      <tbody>{data.items.map(row => <tr key={row.id}><td><input type="checkbox" aria-label={`Chọn ${row.employee.code} ${date(row.startDate)}`} checked={selected.includes(row.id)} onChange={e => setSelected(s => e.target.checked ? [...s,row.id] : s.filter(id => id !== row.id))} /></td><td>{row.employee.code}</td><td>{row.employee.fullName}</td><td>{date(row.startDate)}</td><td>{date(row.endDate)}</td><td>{row.employee.department.name}</td><td>{row.employee.position?.name ?? "—"}</td><td>{row.employee.jobTitle?.name ?? "—"}</td>{canManage && <td><Button variant="text" onClick={() => open(row)}>Sửa</Button><Button variant="text" onClick={() => askDelete([row.id])}>Xóa</Button></td>}</tr>)}</tbody></table></div>
    {!data.items.length && <StateBlock tone="empty" title="Chưa có nhân sự được tự động chấm công" />}
    <ModalDialog ref={editor} onKeyDownCapture={event=>{if(event.key!=="Escape")return;const trigger=editor.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]');if(trigger){event.preventDefault();event.stopPropagation();trigger.click();}}} title="Cập nhật tự động chấm công" onCloseRequest={() => !pending && editor.current?.close()} className={styles.dialog}>
      <form onSubmit={e => { e.preventDefault(); save(); }}>
        <div className={styles.editor}><table className={styles.editTable}><thead><tr><th>Mã NV</th><th>Nhân sự *</th><th>Bắt đầu</th><th>Kết thúc</th><th>Phòng ban</th><th>Vị trí</th><th>Chức danh</th>{!editing && <th />}</tr></thead><tbody>{draft.map(row => {
          const person = (editing?.employeeId === row.employeeId ? editing.employee : people.find(person => person.id === row.employeeId));
          return <tr key={row.key}><td>{person?.code ?? "—"}</td><td>{editing ? person?.fullName : <FormSelect floating ariaLabel="Chọn nhân sự" menuLabel="Chọn nhân sự" placeholder="Chọn nhân sự" value={row.employeeId} options={people.map(p => ({ value: p.id, label: `${p.code} · ${p.fullName}` }))} onValueChange={employeeId => change(row.key, { employeeId })} disabled={pending} />}</td>
            <td><FormDatePicker floating ariaLabel="Bắt đầu" value={row.startDate} onValueChange={startDate => change(row.key,{ startDate })} placeholder="dd/mm/yyyy" disabled={pending} />{row.startDate && <Button variant="text" disabled={pending} onClick={() => change(row.key,{startDate:""})}>Bỏ ngày</Button>}</td>
            <td><FormDatePicker floating ariaLabel="Kết thúc" value={row.endDate} onValueChange={endDate => change(row.key,{ endDate })} min={row.startDate || undefined} placeholder="dd/mm/yyyy" disabled={pending} />{row.endDate && <Button variant="text" disabled={pending} onClick={() => change(row.key,{endDate:""})}>Bỏ ngày</Button>}</td>
            <td>{person?.department.name ?? "—"}</td><td>{person?.position?.name ?? "—"}</td><td>{person?.jobTitle?.name ?? "—"}</td>{!editing && <td><Button variant="text" disabled={pending || draft.length===1} onClick={() => setDraft(rows => rows.filter(r => r.key !== row.key))} aria-label="Xóa dòng">×</Button></td>}</tr>;
        })}</tbody></table>{!editing && <Button variant="text" disabled={pending || draft.length >= 100} onClick={() => setDraft(rows => [...rows,empty(counter.current++)])}>+ Thêm dòng</Button>}</div>
        <p className={styles.hint}>Bỏ trống ngày bắt đầu hoặc kết thúc để áp dụng theo thời gian làm việc của nhân sự. Chỉ tính tự động cho ca được phân công sau khi ca kết thúc.</p>
        {message && <p className={styles.error} role="alert">{message}</p>}
        <footer className={styles.footer}><Button onClick={() => editor.current?.close()} disabled={pending}>HỦY BỎ</Button><Button variant="primary" type="submit" isLoading={pending}>CẬP NHẬT</Button></footer>
      </form>
    </ModalDialog>
    <ModalDialog ref={deletion} title="Xóa tự động chấm công" onCloseRequest={() => !pending && deletion.current?.close()}><div className={styles.confirm}>Xóa {deleteIds.length} cấu hình? Công chưa chốt sẽ được tính lại theo ca và dữ liệu chấm thực tế.</div>{message && <p role="alert" className={styles.error}>{message}</p>}<footer className={styles.footer}><Button disabled={pending} onClick={() => deletion.current?.close()}>HỦY BỎ</Button><Button variant="primary" isLoading={pending} onClick={remove}>XÓA</Button></footer></ModalDialog>
  </main>;
}
