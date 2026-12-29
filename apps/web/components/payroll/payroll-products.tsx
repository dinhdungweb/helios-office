"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { Button, FormField, FormInput, IconButton, ModalDialog, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { DotsThree, FileImport } from "@/lib/icons";
import { groupPrice, payrollProductsPath, payrollRateColumns, type PayrollProduct, type PayrollProductsScreen } from "@/lib/payroll-settings";
import type { PayrollActivityEntry } from "@/lib/payroll-template";
import { PayrollActivity, PayrollActivityDialog } from "./payroll-activity";
import { PayrollActiveStatus, PayrollCreator } from "./payroll-cells";
import { PayrollCycleCheckbox } from "./payroll-cycle-selection";
import { PayrollDetailShell, type PayrollDetailPreferences } from "./payroll-detail-shell";
import { payrollRecordUrl, type ListColumn, type PayrollListUrl } from "./payroll-list-controls";
import { PayrollRecordRowMenu } from "./payroll-record-row-menu";
import { PayrollStatusChoices, usePayrollRecords } from "./payroll-records";
import { usePayrollRowMenu } from "./payroll-row-menu";
import detail from "./payroll-detail.module.css";
import list from "./payroll-list.module.css";
import styles from "./payroll-settings-catalog.module.css";

const date = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });

function audienceNames({ audience }: PayrollProduct, options: PayrollProductsScreen["audienceOptions"]) {
  return (["employeeIds", "departmentIds", "positionIds"] as const).flatMap((key) =>
    audience?.[key].map((id) => options[key].find((option) => option.id === id)?.name ?? id) ?? []);
}

export function PayrollProductImport() {
  const router = useRouter();
  const importDialog = useRef<HTMLDialogElement>(null);
  const importForm = useRef<HTMLFormElement>(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pending, run] = useTransition();
  return <>
    <button type="button" className={list.toolbarButton} onClick={() => {
      setError("");
      setFeedback("");
      importForm.current?.reset();
      importDialog.current?.showModal();
    }}><FileImport size={16} aria-hidden="true" /> Import</button>
    {feedback && <div className={list.notice} role="status">{feedback}<button type="button" onClick={() => setFeedback("")}>Đóng</button></div>}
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
  </>;
}

export function PayrollProductTable({ rows, columns, audienceOptions, listUrl, activeId, rowActions }: {
  rows: PayrollProduct[]; columns: readonly ListColumn[]; audienceOptions: PayrollProductsScreen["audienceOptions"]; listUrl: PayrollListUrl; activeId?: string; rowActions?: unknown;
}) {
  const router = useRouter();
  const rowMenu = usePayrollRowMenu<PayrollProduct>();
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
            departments: audienceNames(item, audienceOptions).join(", ") || "Tất cả", description: item.description || "--"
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
    <PayrollRecordRowMenu kind="products" controller={rowMenu} active={(row) => row.active} preference={rowActions} />
  </>;
}

export function PayrollProductDetail({ product, data, history, listUrl, mode, preferences }: {
  product: PayrollProduct; data: PayrollProductsScreen; history: PayrollActivityEntry[] | null; listUrl: PayrollListUrl; mode: "full" | "slide" | "split";
  preferences: PayrollDetailPreferences;
}) {
  const records = usePayrollRecords();
  const dialog = useRef<HTMLDialogElement>(null);
  const recordUrl = `${payrollProductsPath}?id=${product.id}` as const;
  const audience = audienceNames(product, data.audienceOptions);
  const typeName = (id: string) => data.types.find((type) => type.id === id)?.name ?? "--";
  const widgets = {
    info: { title: "Thông tin chung", content: (
      <details open className={detail.panel}>
        <summary><h2>Thông tin chung</h2></summary>
        <dl className={detail.definition}>
          <div><dt>Tên sản phẩm</dt><dd>{product.name}</dd></div>
          <div><dt>Mã sản phẩm</dt><dd>{product.code}</dd></div>
          <div><dt>Trạng thái</dt><dd><PayrollActiveStatus active={product.active} /></dd></div>
          <div><dt>Phòng ban áp dụng</dt><dd>{audience.length ? audience.map((name, index) => <span key={index} className={detail.audienceChip}>{name}</span>) : "Tất cả"}</dd></div>
          <div><dt>Đơn vị</dt><dd>{product.unit || "--"}</dd></div>
          <div><dt>Chủng loại/ phiên bản sản phẩm</dt><dd>{product.variant || "--"}</dd></div>
          {product.photoId && <div><dt>Hình ảnh</dt><dd><Image src={`/api/files/${encodeURIComponent(product.photoId)}`} width={96} height={96} alt="" unoptimized style={{ objectFit: "contain" }} /></dd></div>}
          <div className={detail.description}><dt>Mô tả</dt><dd>{product.description || "--"}</dd></div>
        </dl>
      </details>
    ) },
    rates: { title: "Đơn giá", content: (
      <details open className={detail.panel}>
        <summary><h2>Đơn giá</h2></summary>
        <ResponsiveTable label="Đơn giá">
          <table className={detail.grid}>
            <thead><tr><th scope="col">Loại sản phẩm</th>{payrollRateColumns.map(({ key, label }) => <th key={key} scope="col">{label}</th>)}</tr></thead>
            <tbody>{product.rates.map((rate) => <tr key={rate.typeId}><th scope="row">{typeName(rate.typeId)}</th>
              {payrollRateColumns.map(({ key }) => <td key={key}>{groupPrice(rate[key])}</td>)}</tr>)}</tbody>
          </table>
        </ResponsiveTable>
      </details>
    ) },
    history: { title: "Lịch sử hoạt động", content: <details open className={detail.panel}>
      <summary><h2>Lịch sử hoạt động</h2></summary>
      {history ? <PayrollActivity entries={history} /> : <p className={detail.activityEmpty} role="alert">Không tải được lịch sử hoạt động</p>}
    </details> }
  };
  return <>
    <PayrollDetailShell kind="products" mode={mode} label="Chi tiết sản phẩm khoán" listUrl={listUrl} url={payrollRecordUrl(listUrl, product.id)} recordUrl={recordUrl}
      widgets={widgets} preferences={preferences} actions={{
        status: { menu: <PayrollStatusChoices current={product.active} disabled={records.pending} onSelect={(active) => records.setStatus([product.id], active)} /> },
        edit: { href: `${recordUrl}&mode=edit` }, delete: { onClick: () => records.askDelete([product.id], undefined, listUrl) },
        copy: { href: `${recordUrl}&mode=copy` }, history: { onClick: () => dialog.current?.showModal() }
      }} />
    <PayrollActivityDialog ref={dialog} title={product.name} entries={history ?? []} />
  </>;
}
