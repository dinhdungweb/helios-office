"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {AttendanceListLayout,useAttendanceListLayout,type ListColumn} from "./attendance-list-layout";
import {useAttendanceToolsMenu} from "./attendance-tools-menu";
import {CaretLeft,CaretRight,Columns,Export,FileImport,GearSix,MagnifyingGlass,Plus,X} from "@/lib/icons";
import {AttendanceTabBar} from "./attendance-tab-bar";
import type {TabFilterConfig} from "./attendance-tab-form";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, ModalDialog } from "@/components/ui/primitives";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { saveAutomaticAttendance, removeAutomaticAttendance } from "@/lib/automatic-attendance-actions";
import type { AutomaticInput, AutomaticList, AutomaticPerson, AutomaticQuery, AutomaticRule } from "@/lib/automatic-attendance-types";
import { parseAutomaticImport } from "@/lib/automatic-attendance-import";
import styles from "./automatic-attendance.module.css";
import sub from "./attendance-subreport.module.css";

const LIST_COLUMNS:readonly ListColumn[]=[{key:"code",label:"Mã NV",width:244,required:true,sort:"code"},{key:"name",label:"Họ và tên",width:248,required:true,sort:"fullName"},{key:"start",label:"Bắt đầu",width:152,sort:"startDate"},{key:"end",label:"Kết thúc",width:156,sort:"endDate"},{key:"department",label:"Phòng ban",width:350,sort:"department"},{key:"position",label:"Vị trí",width:338,sort:"position"},{key:"title",label:"Chức danh",width:288,sort:"jobTitle"}];
type Draft = { key: number; employeeId: string; startDate: string; endDate: string };
const empty = (key: number): Draft => ({ key, employeeId: "", startDate: "", endDate: "" });
const date = (value?: string | null) => value ? value.slice(0, 10).split("-").reverse().join("/") : "—";
export function AutomaticAttendanceBoard({ data, people, canManage, query, filterConfig }: { data: AutomaticList; people: AutomaticPerson[]; canManage: boolean; query: AutomaticQuery; filterConfig?: TabFilterConfig }) {
  const router = useRouter();
  const view=useAttendanceListLayout(LIST_COLUMNS);
  // AT-57: 1Office "Chọn kiểu xem" — Mặc định (row opens the form), Trượt qua (detail slides over the list),
  // Chia đôi (list and detail side by side).
  const viewMode=((mode)=>mode==="slide"||mode==="split"?mode:"default")(useSearchParams().get("view"));
  const [detail,setDetail]=useState<AutomaticRule|null>(null);
  const {ref:viewMenuRef,onAction:viewMenuAction}=useAttendanceToolsMenu();
  const activeSort=view.sort||"department",activeOrder=view.sort?view.order:"asc";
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
  const href = (page: number) => `/user/attendance/timesheet/automatic?${view.query({new:"",page:String(page)})}` as const;
  const pad=(value:number)=>String(value).padStart(2,"0");
  // AT-57: the sorted column shows its direction (1Office "Phòng ban ↑"); a click sorts by it or flips it.
  const head=(key:string)=>{const column=LIST_COLUMNS.find(c=>c.key===key)!;const on=column.sort===activeSort;return <th hidden={view.isHidden(key)} aria-sort={on?(activeOrder==="asc"?"ascending":"descending"):undefined}>{column.sort?<button type="button" className={`${styles.sortHead}${on?` ${styles.sortActive}`:""}`} onClick={()=>router.push(`/user/attendance/timesheet/automatic?${view.query({sort:column.sort!,order:on&&activeOrder==="asc"?"desc":"asc",page:"1"})}`)}>{column.label}{on?<span aria-hidden="true">{activeOrder==="asc"?"↑":"↓"}</span>:null}</button>:column.label}</th>;};
  const pickRow=(row:AutomaticRule)=>{if(viewMode==="default"){if(canManage)open(row);return;}setDetail(row);};
  return <main className={sub.page}>
    <div className={styles.workspaceBar}><AttendanceTabBar storageKey="automatic" title="Tự động chấm công" barless tabs={[{key:"all",label:"Danh sách nhân sự được tự động chấm công",href:"/user/attendance/timesheet/automatic"}]} active={query.ctab||"all"} filterConfig={filterConfig}/></div>
    <div className={styles.toolbar}>
      <div className={styles.toolbarLeft}>
        <AttendanceListLayout columns={LIST_COLUMNS} path="/user/attendance/timesheet/automatic" fallbackSort="department" fallbackOrder="asc"/>
        <details ref={viewMenuRef} className={styles.viewMenu} onClick={viewMenuAction}><summary aria-label="Chọn kiểu xem" title="Chọn kiểu xem"><Columns size={16} aria-hidden="true"/></summary><div role="menu"><strong>Chọn kiểu xem</strong>{([["default","Mặc định"],["slide","Trượt qua"],["split","Chia đôi"]] as const).map(([mode,label])=><Link key={mode} role="menuitem" aria-current={viewMode===mode?"true":undefined} href={`/user/attendance/timesheet/automatic?${view.query({view:mode==="default"?"":mode})}`} scroll={false}>{label}</Link>)}</div></details>
        {data.total > 0 && <span>{selected.length?`Đã chọn ${selected.length} bản ghi`:`Hiển thị ${data.total?(data.page-1)*data.limit+1:0} – ${Math.min(data.page*data.limit,data.total)} / ${data.total} bản ghi`}</span>}
        {data.pageCount > 1 && <><div className={styles.pageSelect}><FormSelect floating ariaLabel="Trang danh sách tự động" menuLabel="Trang" placeholder="Trang" value={String(data.page)} options={Array.from({length:Math.max(1,data.pageCount)},(_,i)=>({value:String(i+1),label:`Trang: ${pad(i+1)} / ${pad(Math.max(1,data.pageCount))}`}))} onValueChange={page=>router.push(href(Number(page)))}/></div>
        {data.page>1?<Link href={href(data.page-1)} aria-label="Trang trước"><CaretLeft size={16}/></Link>:<span aria-hidden="true"><CaretLeft size={16}/></span>}{data.page<data.pageCount?<Link href={href(data.page+1)} aria-label="Trang sau"><CaretRight size={16}/></Link>:<span aria-hidden="true"><CaretRight size={16}/></span>}</>}
      </div>
      <div className={styles.actions}>
        {canManage&&selected.length>0&&<Button variant="text" onClick={()=>askDelete(selected)}>Xóa ({selected.length})</Button>}
        <Button variant="text" className={sub.toolButton} onClick={()=>void exportRows()}><Export size={16} aria-hidden="true"/>{selected.length?"Export đã chọn":"Export"}</Button>
        {canManage&&<><details ref={importMenu} name="automatic-tools" className={styles.importMenu} onClick={importAction}><summary><FileImport size={16} aria-hidden="true"/>Import</summary><div><button type="button" onClick={()=>importInput.current?.click()}>Chọn file Excel</button><button type="button" onClick={()=>void exportRows(true)}>Tải file mẫu</button></div></details><input ref={importInput} type="file" accept=".xlsx" hidden onChange={event=>{const file=event.target.files?.[0];event.target.value="";if(file)void importWorkbook(file);}}/></>}
        <Link className={sub.toolButton} href="/user/attendance/settings/timekeeping"><GearSix size={16} aria-hidden="true"/>Cài đặt</Link>
      </div>
    </div>
    {importError&&<p className={styles.error} role="alert">{importError}</p>}
    <div className={viewMode==="split"&&detail?styles.splitLayout:undefined}>{!data.items.length ? <div role="status" className={styles.noRecords}>Không tìm thấy kết quả nào</div> : <div className={`${sub.tableWrap} ${styles.listWrap}`}><table className={`${sub.table} ${styles.listTable}`} style={{minWidth:view.minWidth}}><thead><tr><th><input type="checkbox" aria-label="Chọn tất cả bản ghi trên trang" checked={data.items.length > 0 && selected.length === data.items.length} onChange={e => setSelected(e.target.checked ? data.items.map(row => row.id) : [])} /></th>{head("code")}{head("name")}{head("start")}{head("end")}{head("department")}{head("position")}{head("title")}{canManage && <th aria-label="Thao tác"/>}</tr></thead>
      <tbody>{data.items.map(row => <tr key={row.id} aria-selected={detail?.id===row.id||undefined} className={styles.pickRow} onClick={event=>{if((event.target as HTMLElement).closest("input,button,a"))return;pickRow(row);}} onContextMenu={event=>{if(!canManage)return;event.preventDefault();showRowMenu(row,event.clientX,event.clientY);}}><td><input type="checkbox" aria-label={`Chọn ${row.employee.code} ${date(row.startDate)}`} checked={selected.includes(row.id)} onChange={e => setSelected(s => e.target.checked ? [...s,row.id] : s.filter(id => id !== row.id))} /></td><td hidden={view.isHidden("code")} title={row.employee.code}>{row.employee.code}</td><td hidden={view.isHidden("name")} title={row.employee.fullName}>{row.employee.fullName}</td><td hidden={view.isHidden("start")} title={date(row.startDate)}>{date(row.startDate)}</td><td hidden={view.isHidden("end")} title={date(row.endDate)}>{date(row.endDate)}</td><td hidden={view.isHidden("department")} title={row.employee.department.name}>{row.employee.department.name}</td><td hidden={view.isHidden("position")} title={row.employee.position?.name ?? "—"}>{row.employee.position?.name ?? "—"}</td><td hidden={view.isHidden("title")} title={row.employee.jobTitle?.name ?? "—"}>{row.employee.jobTitle?.name ?? "—"}</td>{canManage && <td><Button variant="text" aria-label={`Thao tác ${row.employee.code}`} aria-haspopup="menu" onClick={event=>{const rect=event.currentTarget.getBoundingClientRect();showRowMenu(row,rect.right-216,rect.bottom);}}>•••</Button></td>}</tr>)}</tbody></table></div>}
    {detail&&viewMode!=="default"?<aside className={viewMode==="split"?styles.splitPanel:styles.slidePanel} aria-label="Chi tiết tự động chấm công">
      <header><strong>Chi tiết tự động chấm công</strong><button type="button" aria-label="Đóng chi tiết" onClick={()=>setDetail(null)}><X size={16}/></button></header>
      <dl>{([["Mã NV",detail.employee.code],["Họ và tên",detail.employee.fullName],["Bắt đầu",date(detail.startDate)],["Kết thúc",date(detail.endDate)],["Phòng ban",detail.employee.department.name],["Vị trí",detail.employee.position?.name??"--"],["Chức danh",detail.employee.jobTitle?.name??"--"]] as const).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {canManage?<footer><Button variant="text" onClick={()=>askDelete([detail.id])}>Xóa</Button><Button variant="primary" onClick={()=>open(detail)}>Sửa</Button></footer>:null}
    </aside>:null}</div>
    {rowMenu&&<div ref={rowMenuRef} className={styles.contextMenu} role="menu" aria-label={`Thao tác ${rowMenu.row.employee.code}`} style={{left:rowMenu.x,top:rowMenu.y}}><button role="menuitem" onClick={()=>open(rowMenu.row)}>Sửa</button><button role="menuitem" onClick={()=>askDelete([rowMenu.row.id])}>Xóa</button></div>}
    <ModalDialog ref={editor} onKeyDownCapture={event=>{if(event.key!=="Escape")return;const trigger=editor.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]');if(trigger){event.preventDefault();event.stopPropagation();trigger.click();}}} title="Cập nhật tự động chấm công" onCloseRequest={() => !pending && editor.current?.close()} onClose={()=>{setEditing(null);setDraft([empty(counter.current++)]);setMessage("");if(query.initialCreate)router.replace(href(data.page));}} className={`${styles.dialog} ${editing?styles.editDialog:styles.createDialog}`}>
      <form onSubmit={e => { e.preventDefault(); save(); }}>
        {editing?<div className={`${styles.editor} ${styles.editFields}`}>
          <div className={styles.identity}><div className={styles.field}><span>Mã NV</span><input disabled aria-label="Mã NV" value={editing.employee.code}/></div><div className={styles.field}><span>Họ và tên</span><input disabled aria-label="Họ và tên" value={editing.employee.fullName}/></div></div>
          <div className={styles.datePair}><div className={styles.field}><span>Ngày bắt đầu</span><FormDatePicker floating ariaLabel="Ngày bắt đầu" value={draft[0]?.startDate??""} onValueChange={startDate=>change(draft[0].key,{startDate})} placeholder="dd/mm/yyyy" disabled={pending}/>{draft[0]?.startDate&&<Button className={styles.clearDate} variant="text" aria-label="Bỏ ngày bắt đầu" disabled={pending} onClick={()=>change(draft[0].key,{startDate:""})}>×</Button>}</div>
          <div className={styles.field}><span>Ngày kết thúc</span><FormDatePicker floating ariaLabel="Ngày kết thúc" value={draft[0]?.endDate??""} min={draft[0]?.startDate||undefined} onValueChange={endDate=>change(draft[0].key,{endDate})} placeholder="dd/mm/yyyy" disabled={pending}/>{draft[0]?.endDate&&<Button className={styles.clearDate} variant="text" aria-label="Bỏ ngày kết thúc" disabled={pending} onClick={()=>change(draft[0].key,{endDate:""})}>×</Button>}</div></div>
        </div>:<div className={styles.editor}><table className={styles.editTable}><thead><tr><th>Mã NV</th><th>Nhân sự <sup>*</sup></th><th>Bắt đầu</th><th>Kết thúc</th><th>Phòng ban</th><th>Vị trí</th><th>Chức danh</th>{!editing && <th />}</tr></thead><tbody>{draft.map(row => {
          const person = people.find(person => person.id === row.employeeId);
          return <tr key={row.key}><td><input disabled aria-label="Mã NV" value={person?.code??""} placeholder="Mã NV"/></td><td className={styles.personPicker}>{<FormSelect floating ariaLabel="Chọn nhân sự" menuLabel="Chọn nhân sự" placeholder="Chọn nhân sự" value={row.employeeId} options={people.map(p => ({ value: p.id, label: `${p.code} · ${p.fullName}` }))} onValueChange={employeeId => change(row.key, { employeeId })} disabled={pending} />}<MagnifyingGlass size={18} aria-hidden="true"/></td>
            <td><FormDatePicker floating ariaLabel="Bắt đầu" value={row.startDate} onValueChange={startDate => change(row.key,{ startDate })} placeholder="dd/mm/yyyy" disabled={pending} />{row.startDate && <Button variant="text" disabled={pending} onClick={() => change(row.key,{startDate:""})}>Bỏ ngày</Button>}</td>
            <td><FormDatePicker floating ariaLabel="Kết thúc" value={row.endDate} onValueChange={endDate => change(row.key,{ endDate })} min={row.startDate || undefined} placeholder="dd/mm/yyyy" disabled={pending} />{row.endDate && <Button variant="text" disabled={pending} onClick={() => change(row.key,{endDate:""})}>Bỏ ngày</Button>}</td>
            <td><input disabled aria-label="Phòng ban" value={person?.department.name??""} placeholder="Phòng ban"/></td><td><input disabled aria-label="Vị trí" value={person?.position?.name??""} placeholder="Vị trí"/></td><td><input disabled aria-label="Chức danh" value={person?.jobTitle?.name??""} placeholder="Chức danh"/></td>{!editing && <td><Button variant="text" disabled={pending || draft.length===1} onClick={() => setDraft(rows => rows.filter(r => r.key !== row.key))} aria-label="Xóa dòng"><X size={16} aria-hidden="true"/></Button></td>}</tr>;
        })}</tbody></table>{!editing && <Button className={styles.addRow} aria-label="Thêm dòng" title="Thêm dòng" variant="text" disabled={pending || draft.length >= 100} onClick={() => setDraft(rows => [...rows,empty(counter.current++)])}><Plus size={14} aria-hidden="true"/></Button>}</div>}
        {!editing&&<p className={styles.hiddenHint}>Bỏ trống ngày bắt đầu hoặc kết thúc để áp dụng theo thời gian làm việc của nhân sự. Chỉ tính tự động cho ca được phân công sau khi ca kết thúc.</p>}
        {message && <p className={styles.error} role="alert">{message}</p>}
        <footer className={styles.footer}><Button onClick={() => editor.current?.close()} disabled={pending}>HỦY BỎ</Button><Button variant="primary" type="submit" isLoading={pending}>CẬP NHẬT</Button></footer>
      </form>
    </ModalDialog>
    <ModalDialog ref={deletion} title="Xóa tự động chấm công" onCloseRequest={() => !pending && deletion.current?.close()}><div className={styles.confirm}>Xóa {deleteIds.length} cấu hình? Công chưa chốt sẽ được tính lại theo ca và dữ liệu chấm thực tế.</div>{message && <p role="alert" className={styles.error}>{message}</p>}<footer className={styles.footer}><Button disabled={pending} onClick={() => deletion.current?.close()}>HỦY BỎ</Button><Button variant="primary" isLoading={pending} onClick={remove}>XÓA</Button></footer></ModalDialog>
  </main>;
}
