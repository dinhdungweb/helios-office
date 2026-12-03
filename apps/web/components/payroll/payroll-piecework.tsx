"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { Button, EmptyState, FormField, FormInput, ModalDialog, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { formatPayrollAmount } from "@/lib/payroll-cycle";
import { pieceworkDayLabels, type PieceworkInput, type PieceworkScreen } from "@/lib/payroll-reporting";
import { removePayrollPiecework, savePayrollPiecework } from "@/lib/payroll-template-actions";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-detail.module.css";
import catalog from "./payroll-settings-catalog.module.css";
import list from "./payroll-list.module.css";

type Entry = PieceworkScreen["entries"][number];
const dateLabel = (value: string) => value.split("-").reverse().join("/");
function defaultDayKind(date: string) {
  const weekday = new Date(date).getUTCDay();
  return weekday === 0 || weekday === 6 ? "weekend" : "weekday";
}

const personLabel = (person: PieceworkScreen["employees"][number]) => `${person.name} · ${person.code}`;

export function PayrollPiecework({ cycleId, data }: { cycleId: string; data: PieceworkScreen }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const empty = (): PieceworkInput => ({ employeeId: "", productId: "", typeId: "", workDate: data.from, dayKind: defaultDayKind(data.from), quantity: "" });
  const [draft, setDraft] = useState<PieceworkInput>(empty);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [version, setVersion] = useState(0);
  const [busy, run] = useTransition();
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);
  const byEmployee = new Map(data.employees.map((person) => [person.id, personLabel(person)]));
  const products = data.products.filter(({ employeeIds }) => employeeIds.includes(draft.employeeId));
  const product = products.find(({ id }) => id === draft.productId);
  const types = product?.types ?? [];

  function open(row: Entry | null, remove = false) {
    setEntry(row);
    setDeleting(remove);
    setError("");
    setVerification(null);
    setVersion((value) => value + 1);
    setDraft(row ? { entryId: row.id, employeeId: row.employeeId, productId: row.productId, typeId: row.typeId,
      workDate: row.workDate, dayKind: row.dayKind, quantity: row.quantity.replace(".", ",") } : empty());
    dialog.current?.showModal();
  }

  function submit() {
    if (busy || verification) return;
    const input = { ...draft, quantity: draft.quantity.trim().replace(",", ".") };
    if (!deleting && (!input.employeeId || !input.productId || !input.typeId || input.workDate < data.from || input.workDate > data.to ||
      !/^\d{1,6}(?:\.\d{1,4})?$/.test(input.quantity) || Number(input.quantity) <= 0)) {
      setError("Chọn nhân sự, sản phẩm, đơn giá và ngày trong kỳ. Nhập sản lượng lớn hơn 0.");
      return;
    }
    setError("");
    run(async () => {
      const result = deleting && entry ? await removePayrollPiecework(cycleId, entry.id) : await savePayrollPiecework(cycleId, input);
      if (!result.ok) {
        setError(result.error);
        setVerification(result.verification ?? null);
        return;
      }
      dialog.current?.close();
      router.refresh();
    });
  }

  const title = deleting ? "Xóa sản lượng" : entry ? "Sửa sản lượng" : "Nhập sản lượng";
  return <section className={styles.panel}>
    <ToolbarActions>
      {data.editable && <Button variant="primary" onClick={() => open(null)} disabled={!data.products.length}>Nhập sản lượng</Button>}
    </ToolbarActions>
    {data.entries.length ? <ResponsiveTable label="Sản lượng trong kỳ">
      <table className={list.table}>
        <thead><tr><th>Nhân sự</th><th>Ngày</th><th>Sản phẩm</th><th>Loại đơn giá</th><th>Loại ngày</th>
          <th>Sản lượng</th><th>Đơn giá</th><th>Thành tiền</th>{data.editable && <th>Thao tác</th>}</tr></thead>
        <tbody>{data.entries.map((row) => <tr key={row.id}>
          <td>{byEmployee.get(row.employeeId)}</td><td>{dateLabel(row.workDate)}</td><td>{row.productName}</td><td>{row.typeName}</td>
          <td>{pieceworkDayLabels[row.dayKind]}</td><td>{formatPayrollAmount(row.quantity)}</td><td>{formatPayrollAmount(row.unitPrice)}</td>
          <td>{formatPayrollAmount(row.value)}</td>{data.editable && <td><Button variant="text" onClick={() => open(row)}>Sửa</Button>
            <Button variant="text" onClick={() => open(row, true)}>Xóa</Button></td>}
        </tr>)}</tbody>
      </table>
    </ResponsiveTable> : <EmptyState title="Chưa có sản lượng">{data.editable && !data.products.length ? "Cần có nhân sự trong kỳ và sản phẩm đang áp dụng." : null}</EmptyState>}
    <ModalDialog ref={dialog} className={catalog.catalogDialog} title={title} onCloseRequest={() => { if (!busy) dialog.current?.close(); }}
      onCancel={(event) => { if (busy) event.preventDefault(); }}>
      {verification && <div className={catalog.catalogForm}><TwoFactorPanel mode="login" status={verification}
        onDone={() => { setVerification(null); setError(""); }} /></div>}
      <form key={version} className={catalog.catalogForm} hidden={Boolean(verification)} onSubmit={(event) => { event.preventDefault(); submit(); }}>
        {deleting ? <p>Xóa sản lượng {entry?.productName} ngày {entry && dateLabel(entry.workDate)}?</p> : <>
          {entry ? <p>{byEmployee.get(entry.employeeId)} · {entry.productName} · {entry.typeName} · {dateLabel(entry.workDate)}</p> : <>
            <FormField label="Nhân sự"><FormSelect floating required ariaLabel="Nhân sự" menuLabel="Nhân sự" placeholder="Chọn nhân sự"
              value={draft.employeeId} options={data.employees.filter(({ id }) => data.products.some(({ employeeIds }) => employeeIds.includes(id)))
                .map((person) => ({ value: person.id, label: personLabel(person) }))}
              onValueChange={(employeeId) => setDraft({ ...draft, employeeId, productId: "", typeId: "" })} /></FormField>
            <FormField label="Sản phẩm"><FormSelect floating required ariaLabel="Sản phẩm" menuLabel="Sản phẩm" placeholder="Chọn sản phẩm"
              value={draft.productId} disabled={!products.length} options={products.map(({ id, name, code }) => ({ value: id, label: `${name} · ${code}` }))}
              onValueChange={(productId) => setDraft({ ...draft, productId, typeId: "" })} /></FormField>
            <FormField label="Loại đơn giá"><FormSelect floating required ariaLabel="Loại đơn giá" menuLabel="Loại đơn giá" placeholder="Chọn loại đơn giá"
              value={draft.typeId} disabled={!types.length} options={types.map(({ id, name }) => ({ value: id, label: name }))}
              onValueChange={(typeId) => setDraft({ ...draft, typeId })} /></FormField>
            <FormField label="Ngày sản lượng"><FormDatePicker floating required placeholder="dd/mm/yyyy" ariaLabel="Ngày sản lượng" defaultValue={draft.workDate}
              onValueChange={(workDate) => setDraft({ ...draft, workDate, dayKind: defaultDayKind(workDate) })} /></FormField>
          </>}
          <FormField label="Loại ngày"><FormSelect floating ariaLabel="Loại ngày" menuLabel="Loại ngày" placeholder="Chọn loại ngày"
            value={draft.dayKind} options={Object.entries(pieceworkDayLabels).map(([value, label]) => ({ value, label }))}
            onValueChange={(dayKind) => setDraft({ ...draft, dayKind: dayKind as PieceworkInput["dayKind"] })} /></FormField>
          <FormField label={product ? `Sản lượng (${product.unit})` : "Sản lượng"}><FormInput required inputMode="decimal" maxLength={11}
            value={draft.quantity} onChange={(event) => setDraft({ ...draft, quantity: event.target.value })} /></FormField>
        </>}
        {error && <p role="alert" className={styles.actionError}>{error}</p>}
        <ToolbarActions><Button disabled={busy} onClick={() => dialog.current?.close()}>Hủy bỏ</Button>
          <Button type="submit" variant="primary" isLoading={busy}>{deleting ? "Xóa" : "Cập nhật"}</Button></ToolbarActions>
      </form>
    </ModalDialog>
  </section>;
}
