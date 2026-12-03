"use client";

import { useRef, useState, useTransition } from "react";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { Button, EmptyState, FormField, FormInput, ModalDialog, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { Plus, X } from "@/lib/icons";
import { payrollLockOperators, type PayrollLockCondition, type PayrollLockRule, type PayrollLockRulesScreen } from "@/lib/payroll-settings";
import { deletePayrollLockRule, savePayrollLockRule } from "@/lib/payroll-template-actions";
import styles from "./payroll-settings-catalog.module.css";

const newCondition = (): PayrollLockCondition => ({ key: "", op: "<", value: "" });
const blankRule = (): Omit<PayrollLockRule, "id"> => ({ name: "", templateIds: [], mode: "block", groups: [{ conditions: [newCondition()] }] });

export function PayrollLockRules({ data }: { data: PayrollLockRulesScreen }) {
  const modal = useRef<HTMLDialogElement>(null);
  const deleteModal = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(blankRule);
  const [editId, setEditId] = useState<string>();
  const [deleting, setDeleting] = useState<PayrollLockRule>();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const applied = data.templates.filter(({ id }) => draft.templateIds.includes(id));
  const fields = (applied[0]?.columns ?? []).filter(({ key }) => applied.every(({ columns }) => columns.some((field) => field.key === key)));
  const complete = draft.name.trim() !== "" && draft.templateIds.length > 0 && draft.groups.every(({ conditions }) => conditions.every((item) =>
    /^-?\d{1,20}(?:\.\d{1,10})?$/.test(item.value) && fields.some(({ key }) => key === item.key)));

  function open(rule?: PayrollLockRule) {
    setEditId(rule?.id);
    setDraft(rule ? { name: rule.name, templateIds: rule.templateIds, mode: rule.mode, groups: rule.groups } : blankRule());
    setError("");
    modal.current?.showModal();
  }

  function updateConditions(index: number, conditions: PayrollLockCondition[]) {
    setDraft((current) => ({ ...current, groups: current.groups.map((group, groupIndex) => groupIndex === index ? { conditions } : group) }));
  }

  return (
    <section className={styles.settings} aria-label="Cảnh báo khi chốt lương">
      <header className={styles.catalogHeader}>
        <h2>Cảnh báo khi chốt lương</h2>
        <Button variant="text" onClick={() => open()}><Plus size={15} aria-hidden="true" />Tạo mới</Button>
      </header>
      {data.rules.length ? <ResponsiveTable label="Danh sách cảnh báo">
        <table className={styles.catalogTable}>
          <thead><tr><th>Tên cảnh báo</th><th>Loại bảng lương áp dụng</th><th>Kiểm tra trên</th><th>Loại cảnh báo</th><th>Thao tác</th></tr></thead>
          <tbody>{data.rules.map((rule) => (
            <tr key={rule.id}>
              <th scope="row">{rule.name}</th>
              <td>{rule.templateIds.map((id) => data.templates.find((template) => template.id === id)?.name ?? "Mẫu đã ngừng sử dụng").join(", ")}</td>
              <td>Từng dòng nhân viên</td><td>{rule.mode === "block" ? "Chặn chốt" : "Cảnh báo"}</td>
              <td><Button onClick={() => open(rule)}>Sửa</Button>{" "}<Button onClick={() => {
                setError(""); setDeleting(rule); deleteModal.current?.showModal();
              }}>Xóa</Button></td>
            </tr>
          ))}</tbody>
        </table>
      </ResponsiveTable> : <EmptyState title="Không tìm thấy kết quả nào" />}

      <ModalDialog ref={modal} title={`${editId ? "Sửa" : "Tạo mới"} cảnh báo khi chốt lương`} className={styles.ruleDialog}
        onCloseRequest={() => { if (!pending) modal.current?.close(); }} onCancel={(event) => { if (pending) event.preventDefault(); }}>
        <form className={`account-dialog-form ${styles.catalogForm}`} onSubmit={(event) => {
          event.preventDefault();
          if (pending || !complete) return;
          setError("");
          startTransition(async () => {
            const result = await savePayrollLockRule(draft, editId);
            if (result.ok) modal.current?.close();
            else setError(result.error);
          });
        }}>
          <FormField label="Tên cảnh báo"><FormInput required maxLength={120} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></FormField>
          <fieldset><legend>Loại bảng lương áp dụng</legend><details className={styles.ruleTemplates}>
            <summary>{applied.length ? applied.map(({ name }) => name).join(", ") : "Chọn bảng lương mẫu"}</summary>
            <div>{data.templates.map(({ id, name }) => <FormCheckbox key={id} label={name} checked={draft.templateIds.includes(id)}
              disabled={draft.templateIds.length >= 30 && !draft.templateIds.includes(id)} onChange={(event) => setDraft({
              ...draft, templateIds: event.target.checked ? [...draft.templateIds, id] : draft.templateIds.filter((value) => value !== id)
            })} />)}{!data.templates.length && <p>Chưa có mẫu bảng lương đang sử dụng.</p>}</div>
          </details></fieldset>
          <FormField label="Kiểm tra trên"><FormInput readOnly value="Từng dòng nhân viên" /></FormField>
          <fieldset><legend>Điều kiện ràng buộc khi chốt</legend>
            {!applied.length ? <p>Chọn bảng lương mẫu để nạp danh sách cột.</p> : draft.groups.map(({ conditions }, index) => (
              <fieldset key={index} className={styles.ruleGroup}>
                <legend>{index ? "Hoặc đồng thời thỏa mãn" : "Đồng thời thỏa mãn các điều kiện sau"}</legend>
                {conditions.map((condition, conditionIndex) => {
                  const update = (change: Partial<PayrollLockCondition>) => updateConditions(index, conditions.map((item, position) => position === conditionIndex ? { ...item, ...change } : item));
                  return <div className={styles.condition} key={conditionIndex}>
                    <FormSelect ariaLabel="Chọn trường" menuLabel="Chọn trường" placeholder="Chọn trường" value={condition.key} floating
                      options={fields.map(({ key, label }) => ({ value: key, label }))} onValueChange={(key) => update({ key })} />
                    <FormSelect ariaLabel="So sánh" menuLabel="So sánh" placeholder="So sánh" value={condition.op} floating options={payrollLockOperators.map((op) => ({ value: op, label: op }))}
                      onValueChange={(op) => update({ op: op as PayrollLockCondition["op"] })} />
                    <FormInput required aria-label="Giá trị so sánh" inputMode="decimal" maxLength={32} placeholder="Giá trị" value={condition.value}
                      onChange={(event) => update({ value: event.target.value.replace(",", ".") })} />
                    <Button disabled={conditions.length === 1} aria-label="Bỏ điều kiện" onClick={() => updateConditions(index, conditions.filter((_, position) => position !== conditionIndex))}>
                      <X size={15} aria-hidden="true" />
                    </Button>
                  </div>;
                })}
                <ToolbarActions>
                  <Button disabled={conditions.length === 12} onClick={() => updateConditions(index, [...conditions, newCondition()])}>Thêm điều kiện</Button>
                  {draft.groups.length > 1 && <Button onClick={() => setDraft({ ...draft, groups: draft.groups.filter((_, position) => position !== index) })}>Bỏ nhóm</Button>}
                </ToolbarActions>
              </fieldset>
            ))}
            {applied.length > 0 && <Button disabled={draft.groups.length === 8} onClick={() => setDraft({ ...draft, groups: [...draft.groups, { conditions: [newCondition()] }] })}>Thêm nhóm</Button>}
          </fieldset>
          <fieldset className={styles.ruleModes}><legend>Loại cảnh báo</legend>
            <label><input name="mode" type="radio" checked={draft.mode === "block"} onChange={() => setDraft({ ...draft, mode: "block" })} /> Chặn chốt</label>
            <label><input name="mode" type="radio" checked={draft.mode === "warning"} onChange={() => setDraft({ ...draft, mode: "warning" })} /> Cảnh báo · Vẫn chốt được, ghi lý do</label>
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <ToolbarActions><Button disabled={pending} onClick={() => modal.current?.close()}>Hủy bỏ</Button>
            <Button type="submit" variant="primary" disabled={!complete} isLoading={pending}>Cập nhật</Button></ToolbarActions>
        </form>
      </ModalDialog>

      <ModalDialog ref={deleteModal} title="Xóa cảnh báo" onCloseRequest={() => { if (!pending) deleteModal.current?.close(); }}
        onCancel={(event) => { if (pending) event.preventDefault(); }}>
        <div className={styles.catalogForm}>
          <p>Xóa quy tắc “{deleting?.name}” khỏi danh sách kiểm tra khi chốt?</p>
          {error && <p role="alert">{error}</p>}
          <ToolbarActions><Button disabled={pending} onClick={() => deleteModal.current?.close()}>Hủy bỏ</Button>
            <Button variant="primary" isLoading={pending} onClick={() => {
              if (!deleting) return;
              startTransition(async () => {
                const result = await deletePayrollLockRule(deleting.id);
                if (result.ok) deleteModal.current?.close(); else setError(result.error);
              });
            }}>Xóa</Button></ToolbarActions>
        </div>
      </ModalDialog>
    </section>
  );
}
