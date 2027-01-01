"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import type { Route } from "next";
import { ModalDialog } from "@/components/ui/primitives";
import { CaretDown, X } from "@/lib/icons";
import { normalizeContract } from "@/lib/contract-layout";
import { getContractExportFields, getRecentExports, startExportAction, type ContractExportField } from "@/lib/import-export-actions";
import { downloadContractFile } from "@/lib/download-contract-file";
import css from "./contract-export-menu.module.css";

const progressUrl = (job: string) => ("/apps/report-exports-exports/inbox?ids=" + encodeURIComponent(job)) as Route;
export type ExportSource = {
  type: string;
  label: string;
  historyLabel: string;
  historyHref: Route;
  progressHref: (job: string) => Route;
  preference: string;
  allParams: Record<string, string>;
  // Contracts always name their rows; other lists export everything when nothing is chosen.
  needsIds: boolean;
  loadFields: typeof getContractExportFields;
  fieldParam: (keys: string[]) => string;
};
const contractSource: ExportSource = {
  type: "contracts", label: "hợp đồng", historyLabel: "Lịch sử export Hợp đồng lao động",
  historyHref: "/apps/personnel-contract-contract/export-histories" as Route, progressHref: progressUrl,
  preference: "/api/user-preferences/contracts.export-fields", allParams: { allFields: "1" }, needsIds: true,
  loadFields: getContractExportFields, fieldParam: JSON.stringify
};
export type ExportSelection = { left: number; top: number; params: Record<string, string> };
// `fieldsOnly` opens "Chọn trường" at once instead of the menu.
type Props = { fieldsOnly?: boolean; selection: ExportSelection; close: () => void; onCreated?: (id: string) => void; source?: ExportSource };

export function ContractExportMenu({ fieldsOnly = false, selection, close, onCreated, source = contractSource }: Props) {
  const blocked = source.needsIds && !selection.params.ids;
  const [picking, pick] = useState(fieldsOnly);
  const [job, setJob] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function created(id: string) {
    setJob(id);
    onCreated?.(id);
  }
  async function exportAll() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await startExportAction(source.type, { ...selection.params, ...source.allParams });
      if (result.ok) created(result.data.id);
      else setError(result.error);
    } catch {
      setError("Không bắt đầu được việc xuất file.");
    } finally { setBusy(false); }
  }
  const menu = useRef<HTMLDivElement>(null);
  const cancel = useRef(close);
  useEffect(() => { cancel.current = close; }, [close]);
  useEffect(() => {
    if (picking || job || busy) return;
    const previous = document.activeElement;
    const root = menu.current!;
    const items = Array.from(root.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)'));
    items[0]?.focus();
    const outside = (e: PointerEvent) => { if (!root.contains(e.target as Node)) cancel.current(); };
    const dismiss = () => cancel.current();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Tab") {
        if (previous instanceof HTMLElement) previous.focus();
        dismiss();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const i = items.indexOf(document.activeElement as HTMLElement);
        items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", dismiss);
    };
  }, [picking, job, busy]);

  if (job) return <ExportProgressDialog href={source.progressHref(job)} close={close} />;
  if (picking) return <FieldDialog source={source} params={selection.params} close={close} onCreated={created} />;
  return createPortal(
    <div className={css.menu} role="menu" aria-label={"Export " + source.label} ref={menu} style={{
      left: Math.max(8, Math.min(selection.left, window.innerWidth - 249)),
      top: Math.max(8, Math.min(selection.top, window.innerHeight - 164))
    }}>
      <button role="menuitem" disabled={busy || blocked} onClick={() => void exportAll()}>{busy ? "Đang xuất..." : "Xuất tất cả"}</button>
      <button role="menuitem" disabled={busy || blocked} onClick={() => pick(true)}>Chọn trường để export</button>
      <Link role="menuitem" href={source.historyHref} onClick={close}>{source.historyLabel}</Link>
      {error && <span role="alert">{error}</span>}
    </div>, document.body
  );
}

export function ExportProgressDialog({ href, close, message = "Quá trình xuất dữ liệu đang thực hiện. Bạn sẽ nhận được thông báo khi hoàn thành." }: { href: Route; close: () => void; message?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return createPortal(
    <ModalDialog ref={dialog} title="Thông báo" className={css.message}
      onCloseRequest={close} onCancel={e => { e.preventDefault(); close(); }}>
      <p>{message}</p>
      <footer><Link className={css.primary} href={href}>XEM TIẾN TRÌNH</Link><button onClick={close}>THOÁT</button></footer>
    </ModalDialog>, document.body
  );
}

function FieldDialog({ source, params, close, onCreated }: { source: ExportSource; params: ExportSelection["params"]; close: () => void; onCreated: (id: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [fields, setFields] = useState<ContractExportField[]>([]);
  const [keys, choose] = useState<string[]>([]);
  const [query, search] = useState("");
  const [open, expand] = useState(false);
  const [index, highlight] = useState(0);
  const [error, warn] = useState("");
  const [busy, lock] = useState(false);
  const [space, setSpace] = useState({ above: false, height: 300 });
  const visible = fields.filter(field => normalizeContract(field.header).includes(normalizeContract(query)));
  const hide = () => { expand(false); search(""); highlight(0); };

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    let active = true;
    const saved = fetch(source.preference, { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null);
    void Promise.all([source.loadFields(), saved]).then(([result, pref]) => {
      if (!active) return;
      if (!result.ok) return warn(result.error);
      setFields(result.data);
      if (Array.isArray(pref?.value)) {
        const allowed = new Set(result.data.map(f => f.key));
        choose([...new Set<string>(pref.value)].filter(key => allowed.has(key)));
      }
    }).catch(() => { if (active) warn(`Không đọc được danh sách trường ${source.label}.`); });
    return () => { active = false; el.close(); };
  }, [source]);

  useEffect(() => {
    if (!open || !box.current) return;
    const field = box.current;
    const place = () => {
      const rect = field.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom - 13;
      const above = below < 155 && rect.top - 13 > below;
      setSpace({ above, height: Math.max(64, Math.min(400, above ? rect.top - 13 : below)) });
    };
    const observer = new ResizeObserver(place);
    observer.observe(field);
    window.addEventListener("resize", place);
    return () => { observer.disconnect(); window.removeEventListener("resize", place); };
  }, [open]);
  useEffect(() => {
    if (open) list.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [open, index, query]);

  function toggle(key: string) {
    choose(old => old.includes(key) ? old.filter(k => k !== key) : [...old, key]);
    warn("");
    if (query) { search(""); highlight(0); }
    input.current?.focus();
  }
  function move(key: string, destination: number) {
    const from = keys.indexOf(key);
    if (from < 0 || destination < 0 || destination >= keys.length) return;
    const next = [...keys];
    next.splice(from, 1);
    next.splice(destination, 0, key);
    choose(next);
  }
  async function submit() {
    if (busy) return;
    if (!keys.length) { warn("Vui lòng chọn ít nhất một trường."); input.current?.focus(); return; }
    lock(true);
    hide();
    warn("");
    try {
      const result = await startExportAction(source.type, { ...params, fields: source.fieldParam(keys) });
      if (!result.ok) return warn(result.error);
      void fetch(source.preference, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value: keys }), keepalive: true
      }).catch(() => undefined);
      onCreated(result.data.id);
    } catch {
      warn("Không bắt đầu được việc xuất file.");
    } finally { lock(false); }
  }
  const dismiss = () => { if (!busy) close(); };
  return createPortal(
    <ModalDialog ref={dialog} title="Xuất danh sách" className={css.dialog}
      onCloseRequest={dismiss} onCancel={e => { e.preventDefault(); if (open) hide(); else dismiss(); }}
      onPointerDown={e => { if (!box.current?.contains(e.target as Node)) hide(); }}>
        <div className={css.body}>
          <div ref={box} className={css.box} data-open={open} data-filled={!!keys.length}
            onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) hide(); }}>
            <div className={css.field} onClick={() => { if (!busy) { expand(true); input.current?.focus(); } }}>
              <span className={css.label}>Chọn trường</span>
              <div className={css.tags}>
                {keys.map((key, i) => {
                  const field = fields.find(f => f.key === key);
                  const name = field?.header;
                  const hint = fields.some(f => f.key !== key && f.header === name) ? " (" + field?.kind + ")" : "";
                  return <button key={key} disabled={busy} className={css.tag} draggable title={"Xóa " + name + hint + " · Kéo hoặc dùng phím ← → để đổi thứ tự"}
                    onClick={e => { e.stopPropagation(); toggle(key); }}
                    onDragStart={e => e.dataTransfer.setData("text/plain", key)} onDragOver={e => e.preventDefault()}
                    onDrop={e => { e.preventDefault(); move(e.dataTransfer.getData("text/plain"), i); }}
                    onKeyDown={e => {
                      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                        e.preventDefault(); move(key, i + (e.key === "ArrowLeft" ? -1 : 1));
                      }
                    }}>{name}<X size={13}/></button>;
                })}
                <input ref={input} role="combobox" autoComplete="off" aria-label="Chọn trường" aria-expanded={open}
                  aria-controls="contract-fields" aria-activedescendant={open && visible[index] ? "field-" + visible[index].key : undefined}
                  value={query} disabled={busy || !fields.length} placeholder={open ? "Chọn nhiều" : ""}
                  onFocus={() => expand(true)} onChange={e => { search(e.target.value); highlight(0); expand(true); }}
                  onKeyDown={e => {
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                      e.preventDefault(); expand(true);
                      if (visible.length) highlight((index + (e.key === "ArrowDown" ? 1 : -1) + visible.length) % visible.length);
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      if (open && visible[index]) toggle(visible[index].key); else expand(true);
                    } else if (e.key === "Backspace" && !query) choose(keys.slice(0,-1));
                  }}/>
              </div>
              {keys.length ? <button aria-label="Xóa hết" title="Xóa hết" disabled={busy} className={css.clear}
                onClick={e => { e.stopPropagation(); choose([]); hide(); }}><X size={16}/></button> : <CaretDown size={14}/>}
            </div>
            {open && <div ref={list} className={css.options} id="contract-fields" role="listbox" aria-multiselectable="true"
              style={{ maxHeight: space.height, ...(space.above ? { bottom: "calc(100% + 8px)" } : { top: "calc(100% + 8px)" }) }}
              onMouseDown={e => e.preventDefault()}>
              {visible.map((f, i) => <button key={f.key} id={"field-" + f.key} role="option" aria-selected={keys.includes(f.key)}
                data-active={index === i} tabIndex={-1} onClick={() => toggle(f.key)}>
                {f.header}<i>{f.kind}</i></button>)}
              {!visible.length && <span>Không tìm thấy kết quả nào</span>}
            </div>}
          </div>
          {error ? <div role="alert">{error}</div> : !fields.length && <span role="status">Đang tải…</span>}
        </div>
        <footer><button disabled={busy} onClick={close}>HỦY BỎ</button>
          <button disabled={busy || !fields.length} className={css.primary} onClick={() => void submit()}>{busy ? "ĐANG XUẤT…" : "CẬP NHẬT"}</button>
        </footer>
    </ModalDialog>, document.body
  );
}

export function ContractExportNotice({ id, close }: { id: string; close: () => void }) {
  const [state, update] = useState("running");
  const [error, warn] = useState("");
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const result = await getRecentExports(1, "contracts", id);
        if (!active) return;
        const status = result.ok && result.data.items[0]?.status;
        if (!status) return warn("Không đọc được tiến trình export.");
        update(status);
        if (status === "running") timer = setTimeout(poll, 2500);
      } catch { if (active) warn("Không đọc được tiến trình export."); }
    }
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [id]);
  return <p role="status" className="export-status">
    {error || (state === "ready" ? "Đã tạo file Excel hợp đồng." : state === "failed" ? "Xuất file thất bại." : "Đang tạo file Excel...")}
    {state === "ready" && <button onClick={() => void downloadContractFile(id).then(warn).catch(() => warn("Không tải được file."))}>Tải xuống</button>}
    <Link href={progressUrl(id)}>Xem tiến trình</Link>
    <button onClick={close}>Đóng</button>
  </p>;
}
