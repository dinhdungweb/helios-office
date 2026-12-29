"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { Button, EmptyState, FormField, FormInput, FormTextarea, IconButton, ModalDialog, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { Copy, DotsThree, Export, FileImport, GearSix, PencilSimple, Trash, X } from "@/lib/icons";
import { payrollProductsPath, type PayrollProduct, type PayrollProductInput, type PayrollProductsScreen, type ProductAudience, type ProductRate } from "@/lib/payroll-settings";
import { deletePayrollProduct, savePayrollProduct } from "@/lib/payroll-template-actions";
import { PayrollRowMenu, usePayrollRowMenu } from "./payroll-row-menu";
import { PayrollActiveStatus, PayrollCreator } from "./payroll-template-table";
import list from "./payroll-list.module.css";
import styles from "./payroll-settings-catalog.module.css";

const emptyAudience = (): ProductAudience => ({ employeeIds: [], departmentIds: [], positionIds: [] });
const audienceGroups = [{ key: "employeeIds", label: "Nhân sự" }, { key: "departmentIds", label: "Đơn vị / phòng ban" },
  { key: "positionIds", label: "Vị trí" }] as const;
const blankRate = (): ProductRate => ({ typeId: "", weekday: "", weekend: "", holiday: "" });
const blank = (): PayrollProductInput => ({ name: "", unit: "", active: true, rates: [blankRate()], audience: emptyAudience() });
const rateColumns = [{ key: "weekday", label: "Giá ngày thường" }, { key: "weekend", label: "Giá ngày nghỉ tuần" },
  { key: "holiday", label: "Giá ngày nghỉ lễ" }] as const;
const date = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });

export function PayrollProducts({ data, canOpenSettings, query = "", creating = false }: {
  data: PayrollProductsScreen; canOpenSettings: boolean; query?: string; creating?: boolean;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const importDialog = useRef<HTMLDialogElement>(null);
  const importForm = useRef<HTMLFormElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(blank);
  const [editing, setEditing] = useState<PayrollProduct | undefined>();
  const [deleting, setDeleting] = useState<PayrollProduct | undefined>();
  const [error, setError] = useState("");
  const [audienceQuery, setAudienceQuery] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pending, run] = useTransition();
  const items = data.items.filter(({ code, name }) => `${code} ${name}`.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi")));

  const rowMenu = usePayrollRowMenu<PayrollProduct>();

  // The page remounts this component when ?new=1 changes, so the form always starts blank.
  useEffect(() => { if (creating) dialog.current?.showModal(); }, [creating]);

  function closed() {
    if (creating) router.replace(query ? `${payrollProductsPath}?${new URLSearchParams({ q: query })}` : payrollProductsPath, { scroll: false });
  }

  function open(source?: PayrollProduct, duplicate = false) {
    setError("");
    if (photoInput.current) photoInput.current.value = "";
    setAudienceQuery("");
    setEditing(duplicate ? undefined : source);
    setDraft(source ? { code: duplicate ? undefined : source.code, name: source.name, unit: source.unit,
      variant: source.variant ?? "", description: source.description ?? "", active: source.active, rates: source.rates, audience: source.audience ?? emptyAudience() } : blank());
    dialog.current?.showModal();
  }

  const audience = draft.audience ?? emptyAudience();
  const selectedCount = Object.values(audience).reduce((count, ids) => count + ids.length, 0);

  function toggleAudience(key: keyof ProductAudience, id: string, checked: boolean) {
    const ids = audience[key];
    if (checked && ids.length >= 500) return;
    setDraft({ ...draft, audience: { ...audience, [key]: checked ? [...ids, id] : ids.filter((value) => value !== id) } });
  }

  function updateRate(index: number, change: Partial<ProductRate>) {
    setDraft((current) => ({ ...current, rates: current.rates.map((rate, position) => position === index ? { ...rate, ...change } : rate) }));
  }

  return <main className={`${list.workspace} ${list.cycleList}`}>
    <div className={list.toolbar}>
      <span>Hiển thị {items.length ? `1 - ${items.length}` : 0} / {items.length} bản ghi</span>
      <div className={list.actions}>
        <a className={list.toolbarButton} href="/api/payroll/products/export"><Export size={16} /> Export</a>
        <button className={list.toolbarButton} onClick={() => { setError(""); setFeedback(""); importForm.current?.reset(); importDialog.current?.showModal(); }}><FileImport size={16} /> Import</button>
        {canOpenSettings && <Link className={list.toolbarButton} href="/apps/payroll/settings?section=product-types&back=/apps/payroll/products"><GearSix size={16} /> Cài đặt</Link>}
      </div>
    </div>
    {feedback && <p className={list.tableArea} role="status">{feedback}</p>}
    <div className={list.tableArea}>
      {items.length ? <ResponsiveTable label="Sản phẩm khoán">
        <table className={`${list.table} ${list.templateTable}`}>
          <thead><tr><th data-column="creator">Người tạo</th><th>Hình ảnh</th><th>Mã sản phẩm</th><th>Tên sản phẩm</th><th data-column="status">Trạng thái</th><th>Đơn vị</th><th>Ngày tạo</th><th><span className="sr-only">Thao tác</span></th></tr></thead>
          <tbody>{items.map((item) => <tr key={item.id} onContextMenu={(event) => rowMenu.open(event, item, true)} onDoubleClick={() => open(item)}>
            <td data-column="creator"><PayrollCreator name={item.createdBy} /></td><td>{item.photoId ? <Image src={`/api/files/${encodeURIComponent(item.photoId)}`} width={34} height={34} alt="" unoptimized /> : "--"}</td>
            <td>{item.code}</td><th scope="row"><button type="button" className={list.rowLink} onClick={() => open(item)}>{item.name}</button></th>
            <td data-column="status"><PayrollActiveStatus active={item.active} /></td><td>{item.unit || "--"}</td><td>{date.format(new Date(item.createdAt))}</td>
            <td className={list.rowActions}><IconButton label={`Thao tác cho ${item.name}`} onClick={(event) => rowMenu.open(event, item, false)}>
              <DotsThree size={18} aria-hidden="true" /></IconButton></td>
          </tr>)}</tbody>
        </table>
      </ResponsiveTable> : <EmptyState title={query ? "Không tìm thấy kết quả nào" : "Chưa có sản phẩm khoán"} />}
    </div>
    {rowMenu.menu && <PayrollRowMenu controller={rowMenu} label="Thao tác sản phẩm khoán">
      <button type="button" onClick={() => { const { row } = rowMenu.menu!; rowMenu.close(); open(row); }}><PencilSimple size={16} aria-hidden="true" />Sửa</button>
      <button type="button" onClick={() => { const { row } = rowMenu.menu!; rowMenu.close(); setDeleting(row); setError(""); deleteDialog.current?.showModal(); }}><Trash size={16} aria-hidden="true" />Xóa</button>
      <button type="button" onClick={() => { const { row } = rowMenu.menu!; rowMenu.close(); open(row, true); }}><Copy size={16} aria-hidden="true" />Nhân bản</button>
    </PayrollRowMenu>}

    <ModalDialog ref={dialog} className={styles.ruleDialog} title={editing ? "Sửa sản phẩm khoán" : "Tạo mới sản phẩm khoán"} onClose={closed}
      onCloseRequest={() => { if (!pending) dialog.current?.close(); }} onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <form className={`account-dialog-form ${styles.catalogForm}`} onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        setError("");
        if (draft.rates.some(({ typeId }) => !typeId)) { setError("Chọn loại đơn giá cho từng dòng."); return; }
        const photo = photoInput.current?.files?.[0];
        if (photo && (photo.size > 4 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(photo.type))) {
          setError("Chọn ảnh PNG, JPEG hoặc WebP tối đa 4 MB.");
          return;
        }
        run(async () => {
          const response = await savePayrollProduct({ ...draft, code: data.allowManualCode ? draft.code?.trim() || undefined : undefined }, editing?.id);
          if (!response.ok) { setError(response.error); return; }
          if (photo) {
            setEditing(response.data);
            const body = new FormData();
            body.set("file", photo);
            try {
              const uploaded = await fetch(`/api/payroll/products/${encodeURIComponent(response.data.id)}/image`, { method: "POST", body });
              if (!uploaded.ok) {
                setError("Thông tin sản phẩm đã lưu. Kiểm tra tệp ảnh rồi cập nhật lại.");
                return;
              }
              router.refresh();
            } catch {
              setError("Thông tin sản phẩm đã lưu. Tải lại ảnh khi kết nối ổn định.");
              return;
            }
          }
          dialog.current?.close();
        });
      }}>
        <h3>Thông tin chung</h3>
        <div className="account-dialog-grid">
          <FormField label="Mã sản phẩm"><FormInput maxLength={40} placeholder="Tự sinh khi lưu" readOnly={!data.allowManualCode} value={draft.code ?? ""}
            onChange={(event) => setDraft({ ...draft, code: event.target.value })} /></FormField>
          <FormField label="Tên sản phẩm"><FormInput required maxLength={160} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></FormField>
          <fieldset className={styles.audienceField}>
            <legend>Đối tượng áp dụng</legend>
            <details className={styles.ruleTemplates} key={editing?.id ?? "new"}>
              <summary>{selectedCount ? `Đã chọn ${selectedCount} đối tượng` : "Tất cả nhân sự"}</summary>
              <div>
                <FormInput aria-label="Tìm đối tượng áp dụng" placeholder="Tìm theo tên hoặc mã"
                  value={audienceQuery} onChange={(event) => setAudienceQuery(event.target.value)} />
                {selectedCount > 0 && <Button variant="text" onClick={() => setDraft({ ...draft, audience: emptyAudience() })}>Bỏ chọn tất cả</Button>}
                {audienceGroups.map(({ key, label }) => {
                  const matches = data.audienceOptions[key].filter(({ id, code, name }) =>
                    audience[key].includes(id) || `${code} ${name}`.toLocaleLowerCase("vi").includes(audienceQuery.trim().toLocaleLowerCase("vi")));
                  return matches.length > 0 && <fieldset key={key} className={styles.audienceOptions}>
                    <legend>{label}</legend>
                    {matches.map(({ id, code, name }) => <FormCheckbox key={id} label={`${name} · ${code}`}
                      checked={audience[key].includes(id)} onChange={(event) => toggleAudience(key, id, event.target.checked)} />)}
                  </fieldset>;
                })}
              </div>
            </details>
          </fieldset>
          <FormField label="Đơn vị"><FormInput required maxLength={40} value={draft.unit} onChange={(event) => setDraft({ ...draft, unit: event.target.value })} /></FormField>
          <FormField label="Chủng loại/phiên bản sản phẩm"><FormInput maxLength={120} value={draft.variant ?? ""} onChange={(event) => setDraft({ ...draft, variant: event.target.value })} /></FormField>
        </div>
        <FormCheckbox label="Hoạt động" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} />
        <fieldset><legend>Đơn giá</legend>
          {draft.rates.map((rate, index) => <div key={index} className={`account-dialog-grid ${styles.ruleGroup}`}>
            <FormSelect floating ariaLabel={`Loại đơn giá dòng ${index + 1}`} menuLabel="Loại sản phẩm" placeholder="Chọn loại sản phẩm" value={rate.typeId}
              options={data.types.filter(({ id, active }) => active && (id === rate.typeId || !draft.rates.some(({ typeId }) => id === typeId)))
                .map(({ id, name }) => ({ value: id, label: name }))} onValueChange={(typeId) => updateRate(index, { typeId })} />
            {rateColumns.map(({ key, label }) => <FormField label={label} key={key}><FormInput required inputMode="decimal" maxLength={19}
              value={rate[key]} onChange={(event) => updateRate(index, { [key]: event.target.value.replace(",", ".") })} /></FormField>)}
            {draft.rates.length > 1 && <Button aria-label={`Bỏ dòng đơn giá ${index + 1}`} onClick={() => setDraft({ ...draft, rates: draft.rates.filter((_, position) => position !== index) })}><X size={15} /></Button>}
          </div>)}
          <Button disabled={draft.rates.length >= Math.min(30, data.types.filter(({ active }) => active).length)} onClick={() => setDraft({ ...draft, rates: [...draft.rates, blankRate()] })}>Thêm đơn giá</Button>
          {!data.types.some(({ active }) => active) && <p>Thêm loại đơn giá trong Cài đặt trước khi lưu sản phẩm.</p>}
        </fieldset>
        <FormField label="Mô tả"><FormTextarea maxLength={1500} value={draft.description ?? ""} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></FormField>
        <FormField label="Hình ảnh"><FormInput ref={photoInput} type="file" accept="image/png,image/jpeg,image/webp" disabled={pending} /></FormField>
        {error && <p role="alert">{error}</p>}
        <ToolbarActions><Button disabled={pending} onClick={() => dialog.current?.close()}>Hủy bỏ</Button>
          <Button type="submit" variant="primary" isLoading={pending}>Cập nhật</Button></ToolbarActions>
      </form>
    </ModalDialog>
    <ModalDialog ref={importDialog} title="Import sản phẩm khoán" onCloseRequest={() => { if (!pending) importDialog.current?.close(); }} onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <form ref={importForm} className={`account-dialog-form ${styles.catalogForm}`} onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const data = new FormData(event.currentTarget);
        const file = data.get("file");
        setError("");
        if (!(file instanceof File) || !file.size || file.size > 4 * 1024 * 1024 || !file.name.toLowerCase().endsWith(".xlsx")) {
          setError("Chọn tệp Excel .xlsx tối đa 4 MB.");
          return;
        }
        run(async () => {
          try {
            const response = await fetch("/api/payroll/products/import", { method: "POST", body: data });
            const result = await response.json().catch(() => null) as { count?: number; message?: string | string[] } | null;
            if (!response.ok) {
              setError(Array.isArray(result?.message) ? result.message.join(". ") : result?.message ?? "Không nhập được tệp sản phẩm.");
              return;
            }
            setFeedback(`Đã tạo ${result?.count ?? 0} sản phẩm.`);
            importDialog.current?.close();
            router.refresh();
          } catch { setError("Không nhập được tệp sản phẩm."); }
        });
      }}>
        <a href="/api/payroll/products/export?template=1">Tải tệp mẫu</a>
        <FormField label="Tệp Excel"><FormInput type="file" name="file" accept=".xlsx" required disabled={pending} /></FormField>
        {error && <p role="alert">{error}</p>}
        <ToolbarActions><Button disabled={pending} onClick={() => importDialog.current?.close()}>Hủy bỏ</Button>
          <Button type="submit" variant="primary" isLoading={pending}>Import</Button></ToolbarActions>
      </form>
    </ModalDialog>
    <ModalDialog ref={deleteDialog} title="Xóa sản phẩm" onCloseRequest={() => { if (!pending) deleteDialog.current?.close(); }} onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <div className="account-dialog-form">
        <p>Xóa “{deleting?.name}” khỏi danh sách sản phẩm?</p>
        {error && <p role="alert">{error}</p>}
        <ToolbarActions><Button disabled={pending} onClick={() => deleteDialog.current?.close()}>Hủy bỏ</Button><Button variant="primary" isLoading={pending} onClick={() => {
          if (!deleting) return;
          run(async () => {
            const result = await deletePayrollProduct(deleting.id);
            if (result.ok) deleteDialog.current?.close(); else setError(result.error);
          });
        }}>Xóa</Button></ToolbarActions>
      </div>
    </ModalDialog>
  </main>;
}
