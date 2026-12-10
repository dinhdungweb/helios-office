"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {useAttendanceToolsMenu} from "./attendance-tools-menu";
import {CaretLeft,CaretRight,Export,FileImport,GearSix,SlidersHorizontal} from "@/lib/icons";
import { useRouter } from "next/navigation";
import { Button, ModalDialog } from "@/components/ui/primitives";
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
  const {ref:importMenu,onAction:importAction}=useAttendanceToolsMenu();
  const [deleteIds, setDeleteIds] = useState<string[]>([]);
  const deletion = useRef<HTMLDialogElement>(null);
  const openedFromShortcut=useRef(false);
  const [rowMenu,setRowMenu]=useState<{row:AutomaticRule;x:number;y:number}|null>(null);
  const rowMenuRef=useRef<HTMLDivElement>(null);
  const filterRef=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{const close=(event:PointerEvent)=>{if(filterRef.current&&!filterRef.current.contains(event.target as Node))filterRef.current.open=false;};document.addEventListener("pointerdown",close);return()=>document.removeEventListener("pointerdown",close);},[]);
  useEffect(()=>{
    if(!rowMenu)return;
    const dismiss=(event:PointerEvent)=>{if(!rowMenuRef.current?.contains(event.target as Node))setRowMenu(null);};
    const key=(event:KeyboardEvent)=>{if(event.key==="Escape")setRowMenu(null);};
    document.addEventListener("pointerdown",dismiss);document.addEventListener("keydown",key);
    return()=>{document.removeEventListener("pointerdown",dismiss);document.removeEventListener("keydown",key);};
  },[rowMenu]);
  const showRowMenu=(row:AutomaticRule,x:number,y:number)=>setRowMenu({row,x:Math.max(8,Math.min(x,window.innerWidth-224)),y:Math.max(8,Math.min(y,window.innerHeight-110))});
  useEffect(()=>{if(!query.initialCreate)openedFromShortcut.current=false;if(query.initialCreate&&canManage&&!openedFromShortcut.current){openedFromShortcut.current=true;editor.current?.showModal();}},[query.initialCreate,canManage]);
  const open = (row?: AutomaticRule) => {
    setRowMenu(null);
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
  const askDelete = (ids: string[]) => { setRowMenu(null);setMessage(""); setDeleteIds(ids); deletion.current?.showModal(); };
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
    <div className={styles.workspaceBar} aria-hidden="true"/>
    <div className={styles.toolbar}>
      <div className={styles.toolbarLeft}>
        <details ref={filterRef} name="automatic-tools" className={styles.filters} onKeyDown={event=>{if(event.key==="Escape"){event.preventDefault();event.currentTarget.open=false;event.currentTarget.querySelector("summary")?.focus();}}}><summary aria-label="Bộ lọc tự động chấm công"><SlidersHorizontal size={18} aria-hidden="true"/></summary><form className={styles.filterPopover}><input type="hidden" name="q" value={query.q??""}/><div className={styles.filterField}><span>Từ ngày</span><FormDatePicker floating name="from" defaultValue={query.from??""} ariaLabel="Từ ngày" placeholder="Từ ngày"/></div><div className={styles.filterField}><span>Đến ngày</span><FormDatePicker floating name="to" defaultValue={query.to??""} ariaLabel="Đến ngày" placeholder="Đến ngày"/></div>{canManage&&<><div className={styles.filterField}><span>Phòng ban</span><FormSelect floating name="departmentId" ariaLabel="Phòng ban lọc tự động" menuLabel="Phòng ban" placeholder="Tất cả" defaultValue={query.departmentId??""} options={[{value:"",label:"Tất cả"},...departments.map(d=>({value:d.id,label:d.name}))]}/></div><div className={styles.filterField}><span>Chức danh</span><FormSelect floating name="jobTitleId" ariaLabel="Chức danh lọc tự động" menuLabel="Chức danh" placeholder="Tất cả" defaultValue={query.jobTitleId??""} options={[{value:"",label:"Tất cả"},...jobTitles.map(d=>({value:d.id,label:d.name}))]}/></div></>}<div className={styles.filterField}><span>Kết hợp</span><FormSelect floating name="match" ariaLabel="Kết hợp bộ lọc" menuLabel="Kết hợp" placeholder="Và" defaultValue={query.match??"and"} options={[{value:"and",label:"Và"},{value:"or",label:"Hoặc"}]}/></div><div className={styles.filterActions}><button className="primary-button">ÁP DỤNG</button><Link className="secondary-button" href="/user/attendance/timesheet/automatic">Bỏ lọc</Link></div></form></details>
        <span>{selected.length?`Đã chọn ${selected.length} bản ghi`:`Hiển thị ${data.total?(data.page-1)*data.limit+1:0} – ${Math.min(data.page*data.limit,data.total)} / ${data.total} bản ghi`}</span>
        <div className={styles.pageSelect}><FormSelect floating ariaLabel="Trang danh sách tự động" menuLabel="Trang" placeholder="Trang" value={String(data.page)} options={Array.from({length:data.pageCount},(_,i)=>({value:String(i+1),label:`Trang ${i+1} / ${data.pageCount}`}))} onValueChange={page=>router.push(href(Number(page)))}/></div>
        {data.page>1?<Link href={href(data.page-1)} aria-label="Trang trước"><CaretLeft size={16}/></Link>:<span aria-hidden="true"><CaretLeft size={16}/></span>}{data.page<data.pageCount?<Link href={href(data.page+1)} aria-label="Trang sau"><CaretRight size={16}/></Link>:<span aria-hidden="true"><CaretRight size={16}/></span>}
      </div>
      <div className={styles.actions}>
        {canManage&&selected.length>0&&<Button variant="text" onClick={()=>askDelete(selected)}>Xóa ({selected.length})</Button>}
        <Button variant="text" className={sub.toolButton} onClick={()=>void exportRows()}><Export size={16} aria-hidden="true"/>{selected.length?"Export đã chọn":"Export"}</Button>
        {canManage&&<><details ref={importMenu} name="automatic-tools" className={styles.importMenu} onClick={importAction}><summary><FileImport size={16} aria-hidden="true"/>Import</summary><div><button type="button" onClick={()=>importInput.current?.click()}>Chọn file Excel</button><button type="button" onClick={()=>void exportRows(true)}>Tải file mẫu</button></div></details><input ref={importInput} type="file" accept=".xlsx" hidden onChange={event=>{const file=event.target.files?.[0];event.target.value="";if(file)void importWorkbook(file);}}/></>}
        <Link className={sub.toolButton} href="/user/attendance/settings/shifts"><GearSix size={16} aria-hidden="true"/>Cài đặt</Link>
      </div>
    </div>
    {importError&&<p className={styles.error} role="alert">{importError}</p>}
    <div className={`${sub.tableWrap} ${styles.listWrap}`}><table className={`${sub.table} ${styles.listTable}`}><thead><tr><th><input type="checkbox" aria-label="Chọn tất cả bản ghi trên trang" checked={data.items.length > 0 && selected.length === data.items.length} onChange={e => setSelected(e.target.checked ? data.items.map(row => row.id) : [])} /></th><th>Mã NV</th><th>Họ và tên</th><th>Bắt đầu</th><th>Kết thúc</th><th>Phòng ban</th><th>Vị trí</th><th>Chức danh</th>{canManage && <th aria-label="Thao tác"/>}</tr></thead>
      <tbody>{data.items.map(row => <tr key={row.id} onContextMenu={event=>{if(!canManage)return;event.preventDefault();showRowMenu(row,event.clientX,event.clientY);}}><td><input type="checkbox" aria-label={`Chọn ${row.employee.code} ${date(row.startDate)}`} checked={selected.includes(row.id)} onChange={e => setSelected(s => e.target.checked ? [...s,row.id] : s.filter(id => id !== row.id))} /></td><td>{row.employee.code}</td><td>{row.employee.fullName}</td><td>{date(row.startDate)}</td><td>{date(row.endDate)}</td><td>{row.employee.department.name}</td><td>{row.employee.position?.name ?? "—"}</td><td>{row.employee.jobTitle?.name ?? "—"}</td>{canManage && <td><Button variant="text" aria-label={`Thao tác ${row.employee.code}`} aria-haspopup="menu" onClick={event=>{const rect=event.currentTarget.getBoundingClientRect();showRowMenu(row,rect.right-216,rect.bottom);}}>•••</Button></td>}</tr>)}{!data.items.length&&<tr><td colSpan={canManage?9:8} className={styles.emptyList}>Chưa có nhân sự được tự động chấm công</td></tr>}</tbody></table></div>
    {rowMenu&&<div ref={rowMenuRef} className={styles.contextMenu} role="menu" aria-label={`Thao tác ${rowMenu.row.employee.code}`} style={{left:rowMenu.x,top:rowMenu.y}}><button role="menuitem" onClick={()=>open(rowMenu.row)}>Sửa</button><button role="menuitem" onClick={()=>askDelete([rowMenu.row.id])}>Xóa</button></div>}
    <ModalDialog ref={editor} onKeyDownCapture={event=>{if(event.key!=="Escape")return;const trigger=editor.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]');if(trigger){event.preventDefault();event.stopPropagation();trigger.click();}}} title="Cập nhật tự động chấm công" onCloseRequest={() => !pending && editor.current?.close()} onClose={()=>{setEditing(null);setDraft([empty(counter.current++)]);setMessage("");if(query.initialCreate)router.replace(href(data.page));}} className={`${styles.dialog} ${editing?styles.editDialog:""}`}>
      <form onSubmit={e => { e.preventDefault(); save(); }}>
        {editing?<div className={`${styles.editor} ${styles.editFields}`}>
          <div className={styles.identity}><div className={styles.field}><span>Mã NV</span><input disabled aria-label="Mã NV" value={editing.employee.code}/></div><div className={styles.field}><span>Họ và tên</span><input disabled aria-label="Họ và tên" value={editing.employee.fullName}/></div></div>
          <div className={styles.datePair}><div className={styles.field}><span>Ngày bắt đầu</span><FormDatePicker floating ariaLabel="Ngày bắt đầu" value={draft[0]?.startDate??""} onValueChange={startDate=>change(draft[0].key,{startDate})} placeholder="dd/mm/yyyy" disabled={pending}/>{draft[0]?.startDate&&<Button className={styles.clearDate} variant="text" aria-label="Bỏ ngày bắt đầu" disabled={pending} onClick={()=>change(draft[0].key,{startDate:""})}>×</Button>}</div>
          <div className={styles.field}><span>Ngày kết thúc</span><FormDatePicker floating ariaLabel="Ngày kết thúc" value={draft[0]?.endDate??""} min={draft[0]?.startDate||undefined} onValueChange={endDate=>change(draft[0].key,{endDate})} placeholder="dd/mm/yyyy" disabled={pending}/>{draft[0]?.endDate&&<Button className={styles.clearDate} variant="text" aria-label="Bỏ ngày kết thúc" disabled={pending} onClick={()=>change(draft[0].key,{endDate:""})}>×</Button>}</div></div>
        </div>:<div className={styles.editor}><table className={styles.editTable}><thead><tr><th>Mã NV</th><th>Nhân sự *</th><th>Bắt đầu</th><th>Kết thúc</th><th>Phòng ban</th><th>Vị trí</th><th>Chức danh</th>{!editing && <th />}</tr></thead><tbody>{draft.map(row => {
          const person = people.find(person => person.id === row.employeeId);
          return <tr key={row.key}><td><input disabled aria-label="Mã NV" value={person?.code??""} placeholder="Mã NV"/></td><td>{<FormSelect floating ariaLabel="Chọn nhân sự" menuLabel="Chọn nhân sự" placeholder="Chọn nhân sự" value={row.employeeId} options={people.map(p => ({ value: p.id, label: `${p.code} · ${p.fullName}` }))} onValueChange={employeeId => change(row.key, { employeeId })} disabled={pending} />}</td>
            <td><FormDatePicker floating ariaLabel="Bắt đầu" value={row.startDate} onValueChange={startDate => change(row.key,{ startDate })} placeholder="dd/mm/yyyy" disabled={pending} />{row.startDate && <Button variant="text" disabled={pending} onClick={() => change(row.key,{startDate:""})}>Bỏ ngày</Button>}</td>
            <td><FormDatePicker floating ariaLabel="Kết thúc" value={row.endDate} onValueChange={endDate => change(row.key,{ endDate })} min={row.startDate || undefined} placeholder="dd/mm/yyyy" disabled={pending} />{row.endDate && <Button variant="text" disabled={pending} onClick={() => change(row.key,{endDate:""})}>Bỏ ngày</Button>}</td>
            <td><input disabled aria-label="Phòng ban" value={person?.department.name??""} placeholder="Phòng ban"/></td><td><input disabled aria-label="Vị trí" value={person?.position?.name??""} placeholder="Vị trí"/></td><td><input disabled aria-label="Chức danh" value={person?.jobTitle?.name??""} placeholder="Chức danh"/></td>{!editing && <td><Button variant="text" disabled={pending || draft.length===1} onClick={() => setDraft(rows => rows.filter(r => r.key !== row.key))} aria-label="Xóa dòng">×</Button></td>}</tr>;
        })}</tbody></table>{!editing && <Button variant="text" disabled={pending || draft.length >= 100} onClick={() => setDraft(rows => [...rows,empty(counter.current++)])}>+ Thêm dòng</Button>}</div>}
        {!editing&&<p className={styles.hint}>Bỏ trống ngày bắt đầu hoặc kết thúc để áp dụng theo thời gian làm việc của nhân sự. Chỉ tính tự động cho ca được phân công sau khi ca kết thúc.</p>}
        {message && <p className={styles.error} role="alert">{message}</p>}
        <footer className={styles.footer}><Button onClick={() => editor.current?.close()} disabled={pending}>HỦY BỎ</Button><Button variant="primary" type="submit" isLoading={pending}>CẬP NHẬT</Button></footer>
      </form>
    </ModalDialog>
    <ModalDialog ref={deletion} title="Xóa tự động chấm công" onCloseRequest={() => !pending && deletion.current?.close()}><div className={styles.confirm}>Xóa {deleteIds.length} cấu hình? Công chưa chốt sẽ được tính lại theo ca và dữ liệu chấm thực tế.</div>{message && <p role="alert" className={styles.error}>{message}</p>}<footer className={styles.footer}><Button disabled={pending} onClick={() => deletion.current?.close()}>HỦY BỎ</Button><Button variant="primary" isLoading={pending} onClick={remove}>XÓA</Button></footer></ModalDialog>
  </main>;
}
