"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { TemplatePicker } from "@/components/attendance/template-picker";
import { PayrollRowMenu, usePayrollRowMenu } from "@/components/payroll/payroll-row-menu";
import { FormCheckbox } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import { PencilSimple, Plus, Tag, Trash } from "@/lib/icons";
import { createRequestCatalogAction, deleteRequestCatalogAction, getRequestCatalogAction, getRequestLabelsAction, setRequestLabelsAction, updateRequestCatalogAction } from "@/lib/request-actions";
import type { RequestCatalogItem, RequestLabel, RequestListItem } from "@/lib/request-format";
import { requestLabelIds, requestUrl, type RequestParams } from "@/lib/request-workspace";
import { EmployeeLabelChip, EmployeeLabelEditor } from "./employee-labels";
import labelCss from "./employee-labels.module.css";
import css from "./employment-reasons.module.css";

type LabelItem = RequestCatalogItem & { color: string };
const save = async (draft: { name: string; color: string }, item?: LabelItem) => {
  const body = { ...draft, active: true };
  if (item) {
    const result = await updateRequestCatalogAction("label", item.id, item.version, body);
    return result.ok ? { ok: true as const, data: result.data as LabelItem } : result;
  }
  const result = await createRequestCatalogAction("label", [body]);
  return result.ok ? { ok: true as const, data: result.data[0] as LabelItem } : result;
};

// LV-40: Cài đặt chung → Cài đặt nhãn. Saved one at a time, apart from the rest of the page.
export function RequestLabelSettings({ initial }: { initial: RequestCatalogItem[] }) {
  const [items, setItems] = useState(initial as LabelItem[]);
  const [editor, setEditor] = useState<LabelItem | null>();
  const [error, setError] = useState("");
  const [deleting, startDeleting] = useTransition();
  const menu = usePayrollRowMenu<LabelItem>();
  const remove = (item: LabelItem) => startDeleting(async () => {
    const result = await deleteRequestCatalogAction("label", item.id, item.version);
    const fresh = await getRequestCatalogAction("label");
    if (fresh.ok) setItems(fresh.data.items as LabelItem[]);
    setError(result.ok ? "" : result.error);
  });
  return <section className="system-settings-card" aria-labelledby="settings-labels" aria-busy={deleting}>
    <header><h2 id="settings-labels">Cài đặt nhãn</h2></header>
    <div className={css.labelHead}>Đơn từ<button type="button" className="icon-button" aria-label="Thêm nhãn đơn từ" onClick={() => setEditor(null)}><Plus size={16} /></button></div>
    <div className={labelCss.catalog}>
      {items.map((item) => <button key={item.id} type="button" aria-label={`Sửa nhãn ${item.name}`} disabled={deleting} onClick={() => setEditor(item)}
        onContextMenu={(event) => { menu.open(event, item, true); menu.anchor.current = event.currentTarget; }}><EmployeeLabelChip label={item} /></button>)}
    </div>
    {error && <p role="alert" className={css.error}>{error}</p>}
    <PayrollRowMenu controller={menu} label="Thao tác nhãn đơn từ">{menu.menu && <>
      <button type="button" onClick={() => { setEditor(menu.menu!.row); menu.close(); }}><PencilSimple size={16} />Sửa</button>
      <button type="button" onClick={() => { const item = menu.menu!.row; menu.close(); remove(item); }}><Trash size={16} />Xóa</button>
    </>}</PayrollRowMenu>
    {editor !== undefined && <EmployeeLabelEditor<LabelItem> item={editor ?? undefined} save={save} onClose={() => setEditor(undefined)} onSaved={(item) => {
      setItems((current) => current.some(({ id }) => id === item.id) ? current.map((row) => row.id === item.id ? item : row) : [item, ...current]);
      setEditor(undefined);
      setError("");
    }} />}
  </section>;
}

function LabelDialog({ row, onClose }: { row: RequestListItem; onClose: () => void }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<RequestLabel[] | null>(null);
  const [ids, setIds] = useState(() => (row.labels ?? []).map(({ id }) => id));
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    let active = true;
    void getRequestLabelsAction().then((result) => {
      if (!active) return;
      if (result.ok) setItems(result.data.items); else setError(result.error);
    });
    return () => { active = false; dialog?.close(); };
  }, []);
  const close = () => { if (!saving) onClose(); };
  return createPortal(<ModalDialog ref={ref} className={labelCss.dialog} title="Nhãn" onCloseRequest={close} onCancel={(event) => { event.preventDefault(); close(); }}>
    <form aria-label={`Nhãn của đơn ${row.code}`} onSubmit={(event) => {
      event.preventDefault();
      startSaving(async () => {
        const result = await setRequestLabelsAction(row.id, ids);
        if (!result.ok) return setError(result.error);
        onClose();
        router.refresh();
      });
    }}>
      <TemplatePicker multiple label="Chọn nhãn" placeholder={items ? "Chọn nhãn" : "Đang tải…"} disabled={!items || saving} value={ids} onChange={setIds}
        options={(items ?? []).filter(({ id, active }) => active || ids.includes(id)).map(({ id, name }) => ({ value: id, label: name }))} />
      {error && <p role="alert" className={labelCss.error}>{error}</p>}
      <div className="account-dialog-actions"><button type="button" className="secondary-button" disabled={saving} onClick={close}>HỦY BỎ</button><button className="primary-button" disabled={!items || saving}>{saving ? "ĐANG LƯU…" : "CẬP NHẬT"}</button></div>
    </form>
  </ModalDialog>, document.body);
}

// The labels under "Mã NV" of the request list.
export function RequestRowLabels({ row }: { row: RequestListItem }) {
  const [editing, setEditing] = useState(false);
  if (!row.labels?.length && !row.canLabel) return null;
  return <div className={labelCss.chips}>
    {row.labels?.map((label) => <EmployeeLabelChip key={label.id} label={label} />)}
    {row.canLabel && <button type="button" className={labelCss.addLabel} aria-label={`Nhãn đơn ${row.code}`} title="Nhãn" onClick={() => setEditing(true)}><Plus size={10} /></button>}
    {editing && <LabelDialog row={row} onClose={() => setEditing(false)} />}
  </div>;
}

export function RequestLabelFilter({ params, className }: { params: RequestParams; className?: string }) {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<RequestLabel[] | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [error, setError] = useState("");
  const current = requestLabelIds(params.labels);
  useEffect(() => {
    if (!open) return;
    let active = true;
    void getRequestLabelsAction().then((result) => {
      if (!active) return;
      if (result.ok) setItems(result.data.items); else setError(result.error);
    });
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      active = false;
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return <div ref={root} className={labelCss.filter}>
    <button ref={trigger} type="button" className={className} aria-expanded={open} aria-label="Lọc theo nhãn" onClick={() => { setIds(current); setAll(params.match === "all"); setError(""); setOpen(!open); }}>
      <Tag size={15} /> Nhãn{current.length ? ` (${current.length})` : ""}
    </button>
    {open && <div className={labelCss.filterMenu} role="group" aria-label="Lọc theo nhãn">
      {error ? <p role="alert" className={labelCss.error}>{error}</p> : items === null ? <p>Đang tải…</p> : <>
        <div className={labelCss.filterOptions}>{items.map(({ id, name }) => <FormCheckbox key={id} label={name} checked={ids.includes(id)}
          onChange={() => setIds((list) => list.includes(id) ? list.filter((item) => item !== id) : [...list, id])} />)}{!items.length && <p>Chưa có nhãn đơn từ.</p>}</div>
        <FormCheckbox label={'Lọc nhãn theo điều kiện "và"'} checked={all} onChange={() => setAll(!all)} />
        <button type="button" className="primary-button" onClick={() => {
          setOpen(false);
          router.push(requestUrl(params, { labels: ids.join(",") || undefined, match: all && ids.length ? "all" : undefined, page: undefined, request: undefined, tab: undefined }), { scroll: false });
        }}>LỌC THEO NHÃN ĐÃ CHỌN</button>
      </>}
    </div>}
  </div>;
}
