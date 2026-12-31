"use client";
import { MachineActionConfiguration, MACHINE_ACTIONS, useMachineActions, type MachineAction } from "./attendance-machine-actions";
import { AttendanceDeviceSearch, AttendanceMachineViewMenu } from "./attendance-machine-search";
import Link from "next/link";
import type { Route } from "next";
import { Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FormCheckbox } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import {MachineDetails,MachinePreferences,MachineImportMenu,MachineExport,machineColumns as COLUMNS} from "./machine-tools";
import ui from "./machine-tools.module.css";
import { CaretLeft, CaretRight, GearSix, SlidersHorizontal, Trash } from "@/lib/icons";
import { deleteDeviceAction, reprocessDeviceAction } from "@/lib/attendance-device-actions";
import type { AttendanceDeviceRecord, DeviceBoardData } from "@/lib/attendance-device-api";
import { deviceDate, machineLabel, punchLabel, typeLabel } from "@/lib/attendance-device-format";
import { AttendanceDeviceEditorDialog } from "./attendance-device-editor";
import styles from "./attendance-machines.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

const DEFAULT_COLUMNS = ["creator", "name", "status", "location", "code", "address", "from", "allow", "created"];
const HANET_COLUMNS = ["creator", "status", "logs", "people", "location", "code", "connection", "sync", "from", "allow", "created"];
const columnStore = { subscribe: (notify: () => void) => { window.addEventListener("storage", notify); return () => window.removeEventListener("storage", notify); }, snapshot: (key:string) => {try{return localStorage.getItem(key)??localStorage.getItem("helios:machine-columns")}catch{return null}}, server: () => null };
const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();
const match = (device: AttendanceDeviceRecord, q: string) => fold([machineLabel(device), typeLabel(device.machineType), device.deviceId, device.locationName, device.storeCode, device.ipAddress].join(" ")).includes(fold(q));

export { AttendanceDeviceSearch } from "./attendance-machine-search";
function MachineDialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null); useEffect(() => { ref.current?.showModal(); }, []);
  return <ModalDialog ref={ref} title={title} className={styles.editorDialog} onCancel={onClose} onCloseRequest={onClose}>{children}</ModalDialog>;
}
// Trial links replace the previous property filter. The same value toggles it off.
const syncLabel = (device: AttendanceDeviceRecord) => device.lastSyncAt ? "Đã đồng bộ" : "Đang đồng bộ";
function devicePropertyFilter(key: string, d: AttendanceDeviceRecord) {
  switch (key) {
    case "connection": return { field: "connection", op: "in", value: [d.lastSyncAt ? "synced" : "syncing"] };
    case "status": return { field: "status", op: "in", value: [d.status] };
    case "creator": return d.createdById && { field: "createdById", op: "in", value: [d.createdById] };
    case "allow": return d.allowedPunches && { field: "allowedPunches", op: "in", value: [d.allowedPunches] };
    case "from": return d.syncFromDate && { field: "syncFromDate", op: "eq", value: d.syncFromDate.slice(0, 10) };
    case "created": return { field: "createdAt", op: "eq", value: deviceDate(d.createdAt).split("/").reverse().join("-") };
  }
}

export function AttendanceMachineList({ data, access }: { data: Extract<DeviceBoardData, { source: "api" }>; access: { devices: boolean; errors: boolean; logs: boolean } }) {
  const router = useRouter(); const params = useSearchParams();
  const kind = ["hanet", "other"].includes(params.get("kind") ?? "") ? params.get("kind")! : "all";
  const q = params.get("q") ?? ""; const status = params.get("status") ?? "";
  const [selected, setSelected] = useState<string[]>([]); const [editing, setEditing] = useState<AttendanceDeviceRecord | null>(()=>data.devices.find(d=>d.id===params.get("edit"))??null); const [detail, setDetail] = useState<AttendanceDeviceRecord | null>(null); const [deleting, setDeleting] = useState<AttendanceDeviceRecord[] | null>(null);
  const [context, setContext] = useState<{ device: AttendanceDeviceRecord; x: number; y: number } | null>(null); const menu = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState(""); const [error, setError] = useState(params.has("edit")&&!editing?"Không tìm thấy máy chấm công.":""); const [busy, setBusy] = useState(false);
  const sort = COLUMNS.find(c => c.key === params.get("sort"))?.key ?? "created"; const direction = params.get("order") === "desc" ? "desc" : "asc";
  const [columns,setColumns]=useState<string[]|null>(null);
  const storageKey="helios:machine-columns:"+kind;
  const defaults=kind==="hanet"?HANET_COLUMNS:DEFAULT_COLUMNS;
  const saveColumns=(keys:string[])=>{setColumns(keys);try{localStorage.setItem(storageKey,JSON.stringify(keys))}catch{setError("Không thể lưu tùy chọn trên trình duyệt.")}};
  const changeSort=(key:string)=>navigate({sort:key,order:sort===key&&direction==="asc"?"desc":"asc"});
  const closeEdit=()=>{setEditing(null);if(params.has("edit"))router.replace("/user/attendance/devices")};

  const actions = useMachineActions(); const [customizing,setCustomizing]=useState(false);
  const navigate = useCallback((changes: Record<string, string | null>) => { const next = new URLSearchParams(params.toString()); for (const [key, value] of Object.entries(changes)) { if (value) next.set(key, value); else next.delete(key); } if (!("page" in changes)) next.delete("page"); router.push(`/user/attendance/devices?${next}` as Route, { scroll: false }); }, [params, router]);
  const savedColumns = useSyncExternalStore(columnStore.subscribe, ()=>columnStore.snapshot(storageKey), columnStore.server);
  const storedColumns = (() => { try { const saved: unknown = JSON.parse(savedColumns ?? "null"); return Array.isArray(saved) && saved.length && saved.every(key => typeof key === "string" && COLUMNS.some(c => c.key === key)) ? saved as string[] : null; } catch { return null; } })();
  useEffect(() => { if (!context) return; const previous = document.activeElement as HTMLElement | null; menu.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus(); const outside = (e: PointerEvent) => { if (!menu.current?.contains(e.target as Node)) setContext(null); }; const key = (e: KeyboardEvent) => { if (e.key === "Escape" || e.key === "Tab") setContext(null); if (["ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); const buttons = [...(menu.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])]; const index = buttons.indexOf(document.activeElement as HTMLButtonElement); buttons[(index + (e.key === "ArrowDown" ? 1 : buttons.length - 1)) % buttons.length]?.focus(); } }; document.addEventListener("pointerdown", outside); document.addEventListener("keydown", key); return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", key); if (previous?.isConnected && document.activeElement === document.body) previous.focus(); }; }, [context]);
  const done = (text: string) => { setNotice(text); setError(""); setSelected([]); router.refresh(); };
  const location = (d: AttendanceDeviceRecord) => [d.storeCode, d.locationName || d.workplace?.name].filter(Boolean).join(" - ") || "--";
  const group=COLUMNS.find(c=>c.key===params.get("group"));
  const sortValue = (d:AttendanceDeviceRecord,key=sort) => ({name:machineLabel(d),code:d.deviceId,created:d.createdAt,status:d.status,from:d.syncFromDate??"",location:location(d),address:d.ipAddress??"",place:d.locationName??d.workplace?.name??"",people:d.employeeCount??0,employees:d.employeeNames??"",logs:d.logCount,sync:d.lastSyncAt??"",allow:punchLabel(d.allowedPunches),creator:d.createdByName??"",machineType:typeLabel(d.machineType),connection:syncLabel(d)}[key]??d.createdAt);
  const matching=data.devices.filter(d=>(!status||d.status===status)&&match(d,q));
  const compare = (a: AttendanceDeviceRecord, b: AttendanceDeviceRecord) =>
    (group ? String(sortValue(a, group.key)).localeCompare(String(sortValue(b, group.key)), "vi") : 0) ||
    String(sortValue(a)).localeCompare(String(sortValue(b)), "vi", { numeric: true }) * (direction === "desc" ? -1 : 1);
  const filtered = matching.filter(d => (kind === "all" || (kind === "hanet" ? d.machineType === "hanet" : d.machineType !== "hanet"))).sort(compare);
  const pageCount = Math.max(1, Math.ceil(filtered.length / 50)); const page = Math.min(Math.max(1, Number(params.get("page")) || 1), pageCount); const visible = filtered.slice((page - 1) * 50, page * 50);
  const shortcutColumns=[...new Set(params.get("fields")?.split(","))].filter(k=>COLUMNS.some(c=>c.key===k));
  const currentColumns = (columns ?? (shortcutColumns.length?shortcutColumns:undefined) ?? storedColumns ?? (kind === "hanet" ? HANET_COLUMNS : DEFAULT_COLUMNS)).flatMap(key => { const c = COLUMNS.find(c => c.key === key); return c ? [c] : []; });
  const selectedIds = new Set(selected);
  const exporting = selected.length ? data.devices.filter(d => selectedIds.has(d.id)).sort(compare) : filtered;
  const exportParams: Record<string, string> = selected.length || exporting.length <= 500
    ? { ids: JSON.stringify(exporting.map(d => d.id)) }
    : { kind, q, status, filter: params.get("filter") ?? "", sort, order: direction, ...(group ? { group: group.key } : {}) };

  const openContext = (d: AttendanceDeviceRecord, x: number, y: number) => setContext({ device: d, x: Math.max(4,Math.min(x, window.innerWidth - 250)), y: Math.max(12, Math.min(y, window.innerHeight - 260)) });
  const replay = async (device: AttendanceDeviceRecord) => {
    const today = new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Ho_Chi_Minh",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    const minimum = new Date(Date.parse(`${today}T00:00:00Z`) - 365 * 86400000).toISOString().slice(0,10);
    const configured = device.syncFromDate?.slice(0,10) ?? minimum;
    if (configured > today) { setError("Chưa đến ngày đồng bộ của máy."); return; }
    const from = configured < minimum ? minimum : configured;
    setBusy(true); const result = await reprocessDeviceAction(device.id,from,today); setBusy(false);
    if (!result.ok) setError(result.error); else done(result.data.job ? "Đã đẩy lại chấm công." : "Không có dữ liệu chấm công trong khoảng tải của máy.");
  };
  const remove = async () => { if (!deleting) return; setBusy(true); const failures: string[] = []; let count = 0; for (const d of deleting) { const result = await deleteDeviceAction(d.id); if (result.ok) count++; else failures.push(`${d.deviceId}: ${result.error}`); } setBusy(false); setDeleting(null); done(`Đã xóa ${count} máy.`); if (failures.length) setError(failures.join(" ")); };
  const cell = (key: string, d: AttendanceDeviceRecord) => {
    switch (key) {
      case "creator": return <span className={styles.avatar} title={d.createdByName ?? "Chưa có thông tin người tạo"}>{d.createdByName?.trim().split(/\s+/).at(-1)?.slice(0, 1) ?? "—"}</span>;
      case "machineType":return typeLabel(d.machineType);
      case "employees":return d.employeeNames||"--";
      case "place":return d.locationName||d.workplace?.name||"--";
      case "name":return <button className={styles.textLink} type="button" onClick={()=>setDetail(d)}>{machineLabel(d)}</button>;
      case "status": return <span className={`${styles.badge} ${d.status === "active" ? styles.active : ""}`}>{d.status === "active" ? "Hoạt động" : "Tạm dừng"}</span>;
      case "location": return location(d);
      case "code": return d.deviceId;
      case "address": return d.ipAddress || "--";
      case "from": return d.syncFromDate ? deviceDate(d.syncFromDate) : "--";
      case "allow": return punchLabel(d.allowedPunches);
      case "created":return deviceDate(d.createdAt);
      case "connection": return syncLabel(d);
      case "sync": return d.lastSyncAt ? deviceDate(d.lastSyncAt, true) : "--";
      case "people": return d.employeeCount || "--";
      case "logs": return !d.logCount ? "--" : access.logs ? <button className={styles.textLink} type="button" onClick={() => navigate({ view: "logs", deviceId: d.deviceId, q: null, status: null })}>{d.logCount}</button> : d.logCount || "--";
      default: return "—";
    }
  };

  const propertyCell = (column: { key: string; label: string }, device: AttendanceDeviceRecord) => {
    const content = cell(column.key, device);
    const condition = devicePropertyFilter(column.key, device);
    if (!condition) return content;
    const next = new URLSearchParams(params.toString());
    const filter = JSON.stringify([[condition]]);
    const clear = next.get("filter") === filter;
    if (clear) next.delete("filter");
    else next.set("filter", filter);
    next.delete("status");
    next.delete("page");
    const label = column.key === "creator" ? device.createdByName : column.key === "status"
      ? device.status === "active" ? "Hoạt động" : "Tạm dừng" : content;
    return <Link className={styles.propertyLink} prefetch={false} scroll={false}
      aria-label={`${clear ? "Bỏ lọc" : "Lọc theo"} ${column.label} ${label ?? ""}`}
      href={`/user/attendance/devices?${next}` as Route}>{content}</Link>;
  };

  return <section className={styles.board} aria-label="Danh sách máy chấm công">
    {selected.length ? <div className={styles.selection}><button type="button" className="secondary-button" disabled={busy} onClick={() => setDeleting(data.devices.filter(d => selected.includes(d.id)))}><Trash size={16} /> Xóa</button><MachineExport params={exportParams} selection/></div> : <div className={styles.tabs} role="tablist" aria-label="Loại máy"><AttendanceMachineViewMenu />{[{ key: "all", label: "Tất cả", count: matching.length }, { key: "hanet", label: "Hanet", count: matching.filter(d => d.machineType === "hanet").length }, { key: "other", label: "Loại khác", count: matching.filter(d => d.machineType !== "hanet").length }].map(t => <button type="button" key={t.key} role="tab" aria-selected={kind === t.key} onClick={() => navigate({ kind: t.key === "all" ? null : t.key })}>{t.label} ({t.count})</button>)}</div>}
    <div className={styles.mobileSearch}><AttendanceDeviceSearch options={data.filterOptions} /></div>
    <div className={styles.toolbar}><MachinePreferences columns={currentColumns.map(c=>c.key)} defaults={defaults} save={saveColumns} sort={sort} direction={direction} change={changeSort}/><span>{selected.length ? <>Đã chọn <strong>{selected.length}</strong> bản ghi</> : `Hiển thị ${filtered.length ? (page - 1) * 50 + 1 : 0} - ${Math.min(filtered.length, page * 50)} / ${filtered.length} bản ghi`}</span><span className={styles.spacer} />{!selected.length ? <ToolbarMenu className={styles.toolbarActions}><MachineExport params={exportParams} selection={false}/><MachineImportMenu/><Link href="/user/attendance/settings/timekeeping"><GearSix size={15} /> Cài đặt</Link></ToolbarMenu> : null}</div>
    {notice ? <p className={styles.notice} role="status">{notice}</p> : null}{error ? <p className={`${styles.notice} ${styles.error}`} role="alert">{error}</p> : null}
    <div className={styles.tableArea}><div className={styles.tableShell} tabIndex={0} aria-label="Danh sách máy có thể cuộn ngang"><table className={styles.table} data-default-columns={currentColumns.map(c=>c.key).join() === defaults.join() ? kind : undefined}><thead><tr><th><FormCheckbox aria-label="Chọn tất cả máy trong trang" label={<span className="sr-only">Chọn tất cả</span>} checked={visible.length > 0 && visible.every(d => selected.includes(d.id))} onChange={e => setSelected(e.target.checked ? [...new Set([...selected, ...visible.map(d => d.id)])] : selected.filter(id => !visible.some(d => d.id === id)))} /></th>{currentColumns.map(c => <th key={c.key} scope="col" data-col={c.key} aria-sort={sort===c.key?(direction==="asc"?"ascending":"descending"):undefined}><button type="button" className={ui.header} onClick={()=>changeSort(c.key)}>{c.label}{params.has("sort")&&sort===c.key?(direction==="asc"?" ↑":" ↓"):null}</button></th>)}</tr></thead><tbody>{visible.map((d,i) => <Fragment key={d.id}>{group&&(!i||sortValue(d,group.key)!==sortValue(visible[i-1],group.key))&&<tr><th scope="rowgroup" colSpan={currentColumns.length+1}>{group.label} · {sortValue(d,group.key)||"—"}</th></tr>}<tr key={d.id} tabIndex={0} onKeyDown={e=>{if(e.key === "ContextMenu" || e.shiftKey && e.key === "F10"){e.preventDefault();const r=e.currentTarget.getBoundingClientRect();openContext(d,r.left+100,r.top+30);}}} onContextMenu={e => { e.preventDefault(); openContext(d, e.clientX, e.clientY); }}><td><FormCheckbox aria-label={`Chọn máy ${d.deviceId}`} label={<span className="sr-only">Chọn {d.deviceId}</span>} checked={selected.includes(d.id)} onChange={e => setSelected(e.target.checked ? [...selected, d.id] : selected.filter(id => id !== d.id))} /></td>{currentColumns.map(c => <td key={c.key} data-col={c.key}>{propertyCell(c, d)}</td>)}</tr></Fragment>)}{!visible.length ? <tr><td className={styles.empty} colSpan={currentColumns.length + 1}>Không có máy chấm công phù hợp.</td></tr> : null}</tbody></table></div></div>
    {pageCount > 1 ? <footer className={styles.pager}><span>Trang {page} / {pageCount}</span><button type="button" className="icon-button" aria-label="Trang máy trước" disabled={page === 1} onClick={() => navigate({ page: String(page - 1) })}><CaretLeft size={16} /></button><button type="button" className="icon-button" aria-label="Trang máy sau" disabled={page === pageCount} onClick={() => navigate({ page: String(page + 1) })}><CaretRight size={16} /></button></footer> : null}
    {context ? <div ref={menu} className={styles.context} style={{left:context.x,top:context.y}} role="menu" aria-label={`Thao tác máy ${context.device.deviceId}`}>{actions.groups.map((group,gi)=><div className={styles.contextGroup} key={gi}>{group.map(action=>{const {label,Icon}=MACHINE_ACTIONS[action];const disabled=action==="reprocess"&&(context.device.status!=="active"||busy)||action==="delete"&&context.device.logCount+context.device.errorCount>0;const run=(a:MachineAction)=>{if(a==="reprocess")void replay(context.device);else if(a==="edit")setEditing(context.device);else if(a==="delete")setDeleting([context.device]);else setDetail(context.device);setContext(null);};if(action==="detail")return <MachineDetails key={action} id={context.device.id} flip={context.x+480>window.innerWidth} up={context.y+310>window.innerHeight} edit={()=>run("edit")} notify={msg=>{setNotice(msg);setContext(null)}}><Icon size={16}/>{label}</MachineDetails>;return <button role="menuitem" type="button" key={action} disabled={disabled} onClick={()=>run(action)}><Icon size={16}/>{label}</button>;})}</div>)}<button role="menuitem" type="button" onClick={()=>{setContext(null);setCustomizing(true);}} className={styles.customizeAction}><SlidersHorizontal size={16}/>Tùy chỉnh</button></div> : null}
    {customizing ? <MachineActionConfiguration groups={actions.groups} onClose={()=>setCustomizing(false)} onDone={actions.setGroups}/> : null}
    {editing ? <AttendanceDeviceEditorDialog device={editing} workplaces={data.workplaces} onClose={closeEdit} onDone={() => { closeEdit(); done("Đã cập nhật máy chấm công."); }} /> : null}
    {deleting ? <MachineDialog title="Xóa máy chấm công" onClose={() => setDeleting(null)}><div className={styles.dialogBody}><p>Xóa {deleting.length} máy đã chọn?</p>{deleting.some(d => d.logCount + d.errorCount > 0) ? <p className={styles.error}>Có máy đã có dữ liệu. Hãy tạm dừng máy để giữ lịch sử; không thể xóa các máy này.</p> : null}<ul>{deleting.map(d => <li key={d.id}>{machineLabel(d)} ({d.deviceId})</li>)}</ul></div><footer className={styles.editorFooter}><button className="secondary-button" type="button" onClick={() => setDeleting(null)} disabled={busy}>HỦY BỎ</button><button className="primary-button" type="button" disabled={busy || deleting.some(d => d.logCount + d.errorCount > 0)} onClick={remove}>{busy ? "ĐANG XỬ LÝ..." : "XÓA"}</button></footer></MachineDialog> : null}
    {detail ? <MachineDialog title="Chi tiết máy chấm công" onClose={() => setDetail(null)}><div className={styles.dialogBody}><dl>{[["Tên máy", machineLabel(detail)], ["Loại máy", typeLabel(detail.machineType)], ["Mã máy", detail.deviceId], ["Trạng thái", detail.status === "active" ? "Hoạt động" : "Tạm dừng"], ["Mã địa điểm", location(detail)], ["IP/Domain", detail.ipAddress || "—"], ["Tải từ ngày", deviceDate(detail.syncFromDate)], ["Cho phép", punchLabel(detail.allowedPunches)], ["Người tạo", detail.createdByName || "—"], ["Ngày tạo", deviceDate(detail.createdAt)], ["Thời gian tải cuối", deviceDate(detail.lastSyncAt, true)], ["Số log", detail.logCount], ["Số nhân sự", detail.employeeCount ?? 0], ["Ghi chú", detail.note || "—"]].map(([label, value]) => <div style={{ display: "contents" }} key={String(label)}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{access.logs ? <Link href={(`/user/attendance/devices?view=logs&deviceId=${encodeURIComponent(detail.deviceId)}`) as Route}>Xem dữ liệu chấm công</Link> : null}{access.errors ? <Link href={(`/user/attendance/devices?view=errors&deviceId=${encodeURIComponent(detail.deviceId)}`) as Route}>Xem lỗi đồng bộ ({detail.errorCount})</Link> : null}</div><footer className={styles.editorFooter}><button className="secondary-button" type="button" onClick={() => setDetail(null)}>ĐÓNG</button><button className="primary-button" type="button" onClick={() => { setEditing(detail); setDetail(null); }}>SỬA</button></footer></MachineDialog> : null}
  </section>;
}
