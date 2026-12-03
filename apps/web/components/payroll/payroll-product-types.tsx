"use client";

import { useRef, useState, useTransition } from "react";
import { Button, EmptyState, FormField, FormInput, ModalDialog, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { Plus, X } from "@/lib/icons";
import type { PayrollProductType } from "@/lib/payroll-settings";
import { createPayrollProductTypes } from "@/lib/payroll-template-actions";
import styles from "./payroll-settings-catalog.module.css";

const dateFormat = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });

export function PayrollProductTypes({ data }: { data: PayrollProductType[] }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [names, setNames] = useState([""]);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <section className={styles.settings} aria-label="Loại sản phẩm">
      <header className={styles.catalogHeader}>
        <h2>Loại sản phẩm</h2>
        <Button variant="text" onClick={() => {
          setNames([""]);
          setError("");
          modal.current?.showModal();
        }}><Plus size={15} aria-hidden="true" />Tạo mới</Button>
      </header>
      {data.length ? <ResponsiveTable label="Danh sách loại sản phẩm">
        <table className={styles.catalogTable}>
          <thead><tr><th>Loại đơn giá</th><th>Trạng thái</th><th>Ngày tạo</th><th>Người tạo</th></tr></thead>
          <tbody>{data.map((type) => <tr key={type.id}>
            <th scope="row">{type.name}</th><td>{type.active ? "Hoạt động" : "Ngừng hoạt động"}</td>
            <td>{dateFormat.format(new Date(type.createdAt))}</td><td>{type.createdBy}</td>
          </tr>)}</tbody>
        </table>
      </ResponsiveTable> : <EmptyState title="Không tìm thấy kết quả nào" />}

      <ModalDialog ref={modal} title="Tạo mới loại sản phẩm" className={styles.catalogDialog}
        onCloseRequest={() => { if (!pending) modal.current?.close(); }} onCancel={(event) => { if (pending) event.preventDefault(); }}>
        <form className={`account-dialog-form ${styles.catalogForm}`} onSubmit={(event) => {
          event.preventDefault();
          if (pending || names.some((name) => !name.trim())) return;
          setError("");
          startTransition(async () => {
            const result = await createPayrollProductTypes(names.map((name) => name.trim()));
            if (result.ok) modal.current?.close(); else setError(result.error);
          });
        }}>
          {names.map((name, index) => <div className={styles.productName} key={index}>
            <FormField label={index === 0 ? "Loại đơn giá" : `Loại đơn giá ${index + 1}`}>
              <FormInput value={name} required maxLength={120} disabled={pending} onChange={(event) => setNames(names.map((item, position) => position === index ? event.target.value : item))} />
            </FormField>
            <Button aria-label="Thêm loại đơn giá" disabled={pending || names.length >= 20} onClick={() => setNames([...names, ""])}>
              <Plus size={16} aria-hidden="true" />
            </Button>
            {names.length > 1 && <Button aria-label={`Bỏ loại đơn giá ${index + 1}`} disabled={pending} onClick={() => setNames(names.filter((_, position) => position !== index))}>
              <X size={16} aria-hidden="true" />
            </Button>}
          </div>)}
          {error && <p role="alert">{error}</p>}
          <ToolbarActions>
            <Button disabled={pending} onClick={() => modal.current?.close()}>Hủy bỏ</Button>
            <Button type="submit" variant="primary" isLoading={pending} disabled={names.some((name) => !name.trim())}>Cập nhật</Button>
          </ToolbarActions>
        </form>
      </ModalDialog>
    </section>
  );
}
