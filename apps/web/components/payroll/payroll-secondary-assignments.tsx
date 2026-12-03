"use client";

import { useRef, useState, useTransition } from "react";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { Button, EmptyState, ModalDialog, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { Plus } from "@/lib/icons";
import type { PayrollSecondaryAssignmentInput, PayrollSecondaryScreen } from "@/lib/payroll-settings";
import { changePayrollSecondaryAssignment } from "@/lib/payroll-template-actions";
import styles from "./payroll-settings-catalog.module.css";

const isoDay = (value: string) => value.slice(0, 10).split("-").reverse().join("/");
const blank = () => ({ employeeId: "", departmentId: "", startsOn: "", endsOn: "" });

export function PayrollSecondaryAssignments({ data }: { data: PayrollSecondaryScreen }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(blank);
  const [formKey, setFormKey] = useState(0);
  const [removing, setRemoving] = useState<PayrollSecondaryScreen["items"][number]>();
  const [error, setError] = useState("");
  const [pending, run] = useTransition();

  function open(item?: PayrollSecondaryScreen["items"][number]) {
    setDraft(blank());
    setFormKey((key) => key + 1);
    setRemoving(item);
    setError("");
    modal.current?.showModal();
  }

  function save(input: PayrollSecondaryAssignmentInput | string) {
    setError("");
    run(async () => {
      const result = await changePayrollSecondaryAssignment(input);
      if (result.ok) modal.current?.close(); else setError(result.error);
    });
  }

  return <section className={styles.settings} aria-label="Danh sách phân công kiêm nhiệm">
    <header className={styles.catalogHeader}><h2>Nhân sự kiêm nhiệm</h2><Button variant="text" onClick={() => open()}><Plus size={16} /> Tạo mới</Button></header>
    {data.items.length ? <ResponsiveTable label="Nhân sự kiêm nhiệm">
      <table className={styles.catalogTable}>
        <thead><tr><th>Nhân sự</th><th>Phòng ban kiêm nhiệm</th><th>Ngày bắt đầu</th><th>Ngày kết thúc</th><th>Thao tác</th></tr></thead>
        <tbody>{data.items.map((item) => <tr key={item.id}>
          <th scope="row">{item.employee.fullName} · {item.employee.code}</th><td>{item.department.name}</td>
          <td>{isoDay(item.startsOn)}</td><td>{item.endsOn ? isoDay(item.endsOn) : "—"}</td><td><Button onClick={() => open(item)}>Xóa</Button></td>
        </tr>)}</tbody>
      </table>
    </ResponsiveTable> : <EmptyState title="Chưa có phân công kiêm nhiệm" />}
    <ModalDialog ref={modal} title={removing ? "Xóa phân công kiêm nhiệm" : "Thêm phân công kiêm nhiệm"}
      onCloseRequest={() => { if (!pending) modal.current?.close(); }} onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <form className={`account-dialog-form ${styles.catalogForm}`} onSubmit={(event) => {
        event.preventDefault();
        if (!pending) save(removing ? removing.id : { ...draft, endsOn: draft.endsOn || undefined });
      }}>
        {removing ? <p>Xóa phân công của {removing.employee.fullName} ở {removing.department.name}?</p> : <>
          <FormSelect ariaLabel="Nhân sự" menuLabel="Nhân sự" placeholder="Chọn nhân sự" value={draft.employeeId} floating
            options={data.people.map(({ id, fullName, code }) => ({ value: id, label: `${fullName} · ${code}` }))} onValueChange={(employeeId) => setDraft({ ...draft, employeeId })} />
          <FormSelect ariaLabel="Phòng ban kiêm nhiệm" menuLabel="Phòng ban kiêm nhiệm" placeholder="Chọn phòng ban kiêm nhiệm" value={draft.departmentId} floating
            options={data.departments.map(({ id, name }) => ({ value: id, label: name }))} onValueChange={(departmentId) => setDraft({ ...draft, departmentId })} />
          <div className="account-dialog-grid" key={formKey}>
            <div><span>Ngày bắt đầu</span><FormDatePicker ariaLabel="Ngày bắt đầu" placeholder="Ngày bắt đầu" required floating onValueChange={(value) => setDraft({ ...draft, startsOn: value })} /></div>
            <div><span>Ngày kết thúc</span><FormDatePicker ariaLabel="Ngày kết thúc" placeholder="Ngày kết thúc" floating onValueChange={(value) => setDraft({ ...draft, endsOn: value })} /></div>
          </div>
        </>}
        {error && <p role="alert">{error}</p>}
        <ToolbarActions><Button disabled={pending} onClick={() => modal.current?.close()}>Hủy bỏ</Button>
          <Button type="submit" variant="primary" isLoading={pending} disabled={!removing && !(draft.employeeId && draft.departmentId && draft.startsOn)}>{removing ? "Xóa" : "Cập nhật"}</Button></ToolbarActions>
      </form>
    </ModalDialog>
  </section>;
}
