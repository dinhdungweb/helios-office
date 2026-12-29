"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { Button, FormField, FormInput, FormTextarea, IconButton, ModalDialog, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { ArrowSquareOut, CaretLeft, Clock, Copy, DotsThree, FileImport, PencilSimple, Trash, X } from "@/lib/icons";
import { payrollProductsPath, type PayrollProduct, type PayrollProductInput, type PayrollProductsScreen, type ProductAudience, type ProductRate } from "@/lib/payroll-settings";
import type { PayrollActivityEntry } from "@/lib/payroll-template";
import { savePayrollProduct } from "@/lib/payroll-template-actions";
import { PayrollActivity, PayrollActivityDialog } from "./payroll-activity";
import { PayrollActiveStatus, PayrollCreator } from "./payroll-cells";
import { PayrollCycleCheckbox } from "./payroll-cycle-selection";
import { payrollRecordUrl, type ListColumn, type PayrollListUrl } from "./payroll-list-controls";
import { PayrollDetailSubmenu, PayrollStatusMenu, PayrollStatusSubmenu, usePayrollRecords } from "./payroll-records";
import { PayrollRowMenu, usePayrollRowMenu } from "./payroll-row-menu";
import detail from "./payroll-detail.module.css";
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

// Prices are exact decimal strings, so only the integer part is grouped, as on Trial (1,000).
const price = (value: string) => value.replace(/^\d+/, (digits) => digits.replace(/\B(?=(\d{3})+$)/g, ","));

function audienceNames(product: PayrollProduct, options: PayrollProductsScreen["audienceOptions"]) {
  const { audience } = product;
  if (!audience) return "Tất cả";
  return audienceGroups.flatMap(({ key }) => audience[key].map((id) => options[key].find((option) => option.id === id)?.name ?? id)).join(", ") || "Tất cả";
}

const ProductFormsContext = createContext<{ open: (source?: PayrollProduct, duplicate?: boolean) => void; openImport: () => void } | null>(null);

function useProductForms() {
  const forms = useContext(ProductFormsContext);
  if (!forms) throw new Error("PayrollProductForms is missing");
  return forms;
}

export function PayrollProductForms({ data, listUrl, creating = false, children }: {
  data: PayrollProductsScreen; listUrl: PayrollListUrl; creating?: boolean; children: ReactNode;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const importDialog = useRef<HTMLDialogElement>(null);
  const importForm = useRef<HTMLFormElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(blank);
  const [editing, setEditing] = useState<PayrollProduct | undefined>();
  const [error, setError] = useState("");
  const [audienceQuery, setAudienceQuery] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pending, run] = useTransition();

  // The page remounts this component when ?new=1 changes, so the form always starts blank.
  useEffect(() => { if (creating) dialog.current?.showModal(); }, [creating]);

  function closed() {
    if (creating) router.replace(listUrl, { scroll: false });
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

  function openImport() {
    setError("");
    setFeedback("");
    importForm.current?.reset();
    importDialog.current?.showModal();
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

  return <ProductFormsContext.Provider value={{ open, openImport }}>
    {children}
    {feedback && <div className={list.notice} role="status">{feedback}<button type="button" onClick={() => setFeedback("")}>Đóng</button></div>}
    <ModalDialog ref={dialog} className={styles.ruleDialog} title={editing ? "Sửa sản phẩm khoán" : "Thêm mới sản phẩm khoán"} onClose={closed}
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
  </ProductFormsContext.Provider>;
}

export function PayrollProductImport() {
  const { openImport } = useProductForms();
  return <button type="button" className={list.toolbarButton} onClick={openImport}><FileImport size={16} aria-hidden="true" /> Import</button>;
}

export function PayrollProductTable({ rows, columns, audienceOptions, listUrl, activeId }: {
  rows: PayrollProduct[]; columns: readonly ListColumn[]; audienceOptions: PayrollProductsScreen["audienceOptions"]; listUrl: PayrollListUrl; activeId?: string;
}) {
  const router = useRouter();
  const records = usePayrollRecords();
  const { open } = useProductForms();
  const rowMenu = usePayrollRowMenu<PayrollProduct>();
  const row = rowMenu.menu?.row;
  return <>
    <ResponsiveTable label="Danh sách sản phẩm khoán">
      <table className={`${list.table} ${list.templateTable} ${list.selectable}`}>
        <thead><tr>
          <th scope="col" className={list.selection}><PayrollCycleCheckbox label="Chọn tất cả sản phẩm khoán trên trang" /></th>
          {columns.map(({ id, label }) => <th key={id} data-column={id} scope="col">{label}</th>)}
          <th scope="col"><span className="sr-only">Thao tác</span></th>
        </tr></thead>
        <tbody>{rows.map((item) => {
          const cells: Record<string, ReactNode> = {
            creator: <PayrollCreator name={item.createdBy} />,
            photo: item.photoId ? <Image src={`/api/files/${encodeURIComponent(item.photoId)}`} width={34} height={34} alt="" unoptimized /> : "--",
            code: item.code, status: <PayrollActiveStatus active={item.active} />, unit: item.unit || "--",
            created: date.format(new Date(item.createdAt)), variant: item.variant || "--",
            departments: audienceNames(item, audienceOptions), description: item.description || "--"
          };
          const href = payrollRecordUrl(listUrl, item.id);
          return <tr key={item.id} data-current={item.id === activeId || undefined} onContextMenu={(event) => rowMenu.open(event, item, true)}
            onDoubleClick={(event) => { if (!(event.target as HTMLElement).closest("a, button, input")) router.push(href, { scroll: false }); }}>
            <td className={list.selection}><PayrollCycleCheckbox label={`Chọn ${item.name}`} ids={[item.id]} /></td>
            {columns.map(({ id }) => id === "name"
              ? <th key={id} scope="row" data-column={id}><Link className={list.rowLink} href={href} scroll={false}>{item.name}</Link></th>
              : <td key={id} data-column={id}>{cells[id]}</td>)}
            <td className={list.rowActions}><IconButton label={`Thao tác cho ${item.name}`} onClick={(event) => rowMenu.open(event, item, false)}>
              <DotsThree size={18} aria-hidden="true" /></IconButton></td>
          </tr>;
        })}</tbody>
      </table>
    </ResponsiveTable>
    {row && <PayrollRowMenu controller={rowMenu} label="Thao tác sản phẩm khoán">
      <PayrollStatusSubmenu current={row.active} onSelect={(active) => { rowMenu.close(); records.setStatus([row.id], active); }} />
      <button type="button" onClick={() => { rowMenu.close(); open(row); }}><PencilSimple size={16} aria-hidden="true" />Sửa</button>
      <button type="button" onClick={() => { rowMenu.close(); records.askDelete([row.id]); }}><Trash size={16} aria-hidden="true" />Xóa</button>
      <button type="button" onClick={() => { rowMenu.close(); open(row, true); }}><Copy size={16} aria-hidden="true" />Nhân bản</button>
      <PayrollDetailSubmenu href={`${payrollProductsPath}?id=${row.id}`} onDone={rowMenu.close} />
    </PayrollRowMenu>}
  </>;
}

export function PayrollProductDetail({ product, data, history, listUrl, mode }: {
  product: PayrollProduct; data: PayrollProductsScreen; history: PayrollActivityEntry[] | null; listUrl: PayrollListUrl; mode: "full" | "slide" | "split";
}) {
  const records = usePayrollRecords();
  const { open } = useProductForms();
  const dialog = useRef<HTMLDialogElement>(null);
  const Root = mode === "full" ? "main" : "section";
  const typeName = (id: string) => data.types.find((type) => type.id === id)?.name ?? "--";
  return <Root aria-label="Chi tiết sản phẩm khoán" className={mode === "full" ? undefined : `${detail.cycleDetail}${mode === "slide" ? ` ${detail.overlay}` : ""}`}>
    <div className={detail.detailBar}>
      {mode === "full" && <Link className={detail.iconAction} href={listUrl} aria-label="Danh sách sản phẩm khoán"><CaretLeft size={16} /></Link>}
      <Link className={detail.currentTab} href={payrollRecordUrl(listUrl, product.id)} scroll={false} aria-current="page">Chi tiết</Link>
      <div className={detail.detailActions}>
        <PayrollStatusMenu className={detail.cycleActions} panelClassName={`${detail.actionMenu} ${detail.actionGroup}`} current={product.active}
          disabled={records.pending} onSelect={(active) => records.setStatus([product.id], active)} />
        <button type="button" onClick={() => open(product)}><PencilSimple size={16} aria-hidden="true" /> Sửa</button>
        <button type="button" onClick={() => records.askDelete([product.id], undefined, listUrl)}><Trash size={16} aria-hidden="true" /> Xóa</button>
        <button type="button" onClick={() => open(product, true)}><Copy size={16} aria-hidden="true" /> Nhân bản</button>
        <button type="button" onClick={() => dialog.current?.showModal()}><Clock size={16} aria-hidden="true" /> Lịch sử</button>
        {mode !== "full" && <>
          <Link href={`${payrollProductsPath}?id=${product.id}`} title="Mở chi tiết toàn trang"><ArrowSquareOut size={16} aria-hidden="true" /> Chi tiết</Link>
          <Link className={detail.iconAction} href={listUrl} scroll={false} aria-label="Đóng chi tiết"><X size={19} /></Link>
        </>}
      </div>
    </div>
    <div className={detail.recordBody}><div className={detail.templateLayout}>
      <div className={detail.stack}>
        <details open className={detail.panel}>
          <summary><h2>Thông tin chung</h2></summary>
          <dl className={detail.definition}>
            <div><dt>Tên sản phẩm</dt><dd>{product.name}</dd></div>
            <div><dt>Mã sản phẩm</dt><dd>{product.code}</dd></div>
            <div><dt>Trạng thái</dt><dd><PayrollActiveStatus active={product.active} /></dd></div>
            <div><dt>Phòng ban áp dụng</dt><dd>{audienceNames(product, data.audienceOptions)}</dd></div>
            <div><dt>Đơn vị</dt><dd>{product.unit || "--"}</dd></div>
            <div><dt>Chủng loại/ phiên bản sản phẩm</dt><dd>{product.variant || "--"}</dd></div>
            {product.photoId && <div><dt>Hình ảnh</dt><dd><Image src={`/api/files/${encodeURIComponent(product.photoId)}`} width={96} height={96} alt="" unoptimized style={{ objectFit: "contain" }} /></dd></div>}
            <div className={detail.description}><dt>Mô tả</dt><dd>{product.description || "--"}</dd></div>
          </dl>
        </details>
        <details open className={detail.panel}>
          <summary><h2>Đơn giá</h2></summary>
          <ResponsiveTable label="Đơn giá">
            <table className={detail.grid}>
              <thead><tr><th scope="col">Loại sản phẩm</th>{rateColumns.map(({ key, label }) => <th key={key} scope="col">{label}</th>)}</tr></thead>
              <tbody>{product.rates.map((rate) => <tr key={rate.typeId}><th scope="row">{typeName(rate.typeId)}</th>
                {rateColumns.map(({ key }) => <td key={key}>{price(rate[key])}</td>)}</tr>)}</tbody>
            </table>
          </ResponsiveTable>
        </details>
      </div>
      <details open className={detail.panel}>
        <summary><h2>Lịch sử hoạt động</h2></summary>
        {history ? <PayrollActivity entries={history} /> : <p className={detail.activityEmpty} role="alert">Không tải được lịch sử hoạt động</p>}
      </details>
    </div></div>
    <PayrollActivityDialog ref={dialog} title={product.name} entries={history ?? []} />
  </Root>;
}
