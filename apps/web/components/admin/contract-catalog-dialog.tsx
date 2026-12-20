"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FormSelect } from "@/components/ui/form-controls";
import { Button, FormInput, IconButton, ModalDialog } from "@/components/ui/primitives";
import { createCatalogItems, updateCatalogItem } from "@/lib/contract-catalog-actions";
import {
  catalogDraft, catalogInputs, catalogMoney, catalogTitles, catalogUnits, type CatalogDraft
} from "@/lib/contract-catalog-editor";
import { catalogEditTarget, type ContractCatalogItem, type ContractCatalogKind } from "@/lib/contract-catalogs";
import { Plus, X } from "@/lib/icons";
import { pastedGradeAmount } from "@/lib/salary-grade-generator";
import grade from "./salary-grade-settings-board.module.css";
import css from "./contract-catalog.module.css";

export type CatalogEditor = { source?: ContractCatalogItem; duplicate?: boolean };
type Props = CatalogEditor & { kind: ContractCatalogKind; close: () => void; saved: () => void };
const taxOptions = [{ value: "no", label: "Không" }, { value: "yes", label: "Có" }];
const unitOptions = Object.entries(catalogUnits).map(([value, label]) => ({ value, label }));

function CatalogField({ label, required, error, children }: {
  label: string; required?: boolean; error?: string; children: ReactNode;
}) {
  return <div className={css.field}>
    <span aria-hidden="true">{label}{required && <em> *</em>}</span>
    {children}
    {error && <small className={grade.warning}>{error}</small>}
  </div>;
}

function CatalogSelector({ label, value, choices, change }: {
  label: string; value: string; choices: typeof taxOptions; change: (next: string) => void;
}) {
  return <CatalogField label={label}>
    <div className={css.choice}>
      <FormSelect creatable registeredOnly floating ariaLabel={label} menuLabel={label} placeholder="Chọn"
        value={value} onValueChange={change} options={choices}/>
      {value && <IconButton label={"Bỏ chọn " + label.toLocaleLowerCase("vi")} onClick={() => change("")}>
        <X size={14}/>
      </IconButton>}
    </div>
  </CatalogField>;
}

export function ContractCatalogDialog({ kind, source, duplicate, close, saved }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const warning = useRef<HTMLDialogElement>(null);
  const sequence = useRef(1);
  const [rows, setRows] = useState(() => [catalogDraft(0, source, duplicate)]);
  const [messages, setMessages] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [pending, save] = useTransition();
  const editing = catalogEditTarget(source, duplicate, rows);
  const system = editing?.system === true;
  const allowance = kind === "allowance";
  const nameLabel = allowance ? "Tên phụ cấp" : "Tên hình thức lương";
  const editTitle = editing || (!rows.length && source && !duplicate);
  const title = (editTitle ? "Chỉnh sửa " : "Tạo mới ") + catalogTitles[kind].toLocaleLowerCase("vi");
  const { errors, inputs, invalid } = catalogInputs(kind, rows, !!editing);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  useEffect(() => {
    if (messages.length) warning.current?.showModal();
  }, [messages]);

  const update = (key: number, changes: Partial<Omit<CatalogDraft, "key">>) => {
    setRows(current => current.map(row => row.key === key ? { ...row, ...changes } : row));
  };
  const add = () => {
    const key = sequence.current++;
    setRows(current => [...current, catalogDraft(key)]);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLInputElement>('[data-row="' + key + '"] input')?.focus());
  };
  const remove = (key: number) => {
    setRows(current => current.filter(row => row.key !== key));
    if (rows.length === 1) setSubmitted(false);
  };
  const cancel = () => { if (!pending) close(); };
  const submit = () => {
    if (pending || !rows.length) return;
    setSubmitted(true);
    if (errors.length) return setMessages(errors);
    save(async () => {
      try {
        // The original row and every appended row share one transaction.
        const result = editing ? await updateCatalogItem(kind, editing.id, system
          ? { updatedAt: editing.updatedAt, amount: inputs[0].amount }
          : { updatedAt: editing.updatedAt, ...inputs[0], ...(inputs.length > 1 && { append: inputs.slice(1) }) }
        ) : await createCatalogItems(kind, inputs);
        if (result.ok) saved();
        else setMessages([result.error]);
      } catch {
        setMessages(["Chưa xác nhận được kết quả cập nhật. Vui lòng kiểm tra lại danh mục."]);
      }
    });
  };

  return createPortal(<>
    <ModalDialog ref={ref} title={title} className={grade.dialog + " " + css.dialog} data-kind={kind} data-system={system}
      onCloseRequest={cancel} onCancel={event => { event.preventDefault(); cancel(); }}
      onKeyDownCapture={event => {
        if (event.key === "Escape" && event.currentTarget.querySelector('[aria-expanded="true"]')) event.preventDefault();
      }}>
      <div className={grade.body + " " + css.body} aria-busy={pending} inert={pending}>
        <div className={css.rows}>
          {rows.map((row, index) => {
            const issue = submitted ? invalid[row.key] : undefined;
            return <div className={css.row} key={row.key} data-row={row.key} role="group" aria-label={"Dòng " + (index + 1)}>
              {!allowance && <CatalogField label="Mã hình thức lương" required error={issue?.code}>
                <FormInput aria-label="Mã hình thức lương" required disabled={system} aria-invalid={!!issue?.code} maxLength={50}
                  placeholder="Nhập mã hình thức lương" value={row.code} onChange={e => update(row.key, { code: e.target.value })}/>
              </CatalogField>}
              <CatalogField label={nameLabel} required error={issue?.name}>
                <FormInput aria-label={nameLabel} required disabled={system} aria-invalid={!!issue?.name} maxLength={200}
                  placeholder={allowance ? "Nhập tên phụ cấp" : "Nhập tên hình thức lương"}
                  value={row.name} onChange={e => update(row.key, { name: e.target.value })}/>
              </CatalogField>
              <CatalogField label="Số tiền" required={allowance} error={issue?.amount}>
                <FormInput aria-label="Số tiền" required={allowance} aria-invalid={!!issue?.amount} inputMode="numeric"
                  placeholder={allowance ? "Tiền phụ cấp" : "Nhập số tiền"}
                  value={row.amount === "" ? "" : catalogMoney(row.amount)}
                  onChange={event => {
                    const { data, inputType } = event.nativeEvent as InputEvent;
                    const typing = inputType?.startsWith("delete") || (inputType === "insertText" && /^\d$/.test(data ?? ""));
                    const text = event.target.value;
                    const amount = text === "" ? "" : pastedGradeAmount(typing ? text.replace(/,/g, "") : text);
                    if (amount === undefined) return setMessages(["Số tiền phải là số nguyên không âm, tối đa 12 chữ số."]);
                    update(row.key, { amount });
                  }}/>
              </CatalogField>
              {allowance && <>
                <CatalogSelector label="Chịu thuế" choices={taxOptions}
                  value={row.taxable == null ? "" : row.taxable ? "yes" : "no"}
                  change={value => update(row.key, { taxable: value ? value === "yes" : null })}/>
                <CatalogSelector label="Đơn vị" choices={unitOptions} value={row.unit ?? ""}
                  change={value => update(row.key, { unit: (value || null) as CatalogDraft["unit"] })}/>
              </>}
              {!system && <IconButton label={"Xóa dòng " + (index + 1)} className={css.remove} onClick={() => remove(row.key)}>
                <X size={16}/>
              </IconButton>}
            </div>;
          })}
        </div>
        {!system && <IconButton label="Thêm dòng" className={css.add} onClick={add} disabled={rows.length >= 500}><Plus size={16}/></IconButton>}
      </div>
      <footer className={"account-dialog-actions " + grade.footer}>
        <Button disabled={pending} onClick={cancel}>HỦY BỎ</Button>
        <Button variant="primary" disabled={pending || !rows.length} onClick={submit}>{pending ? "ĐANG CẬP NHẬT…" : "CẬP NHẬT"}</Button>
      </footer>
    </ModalDialog>
    <ModalDialog ref={warning} title="Thông báo" className={grade.confirm}
      onCloseRequest={() => warning.current?.close()} onClose={() => {
        setMessages([]);
        ref.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus();
      }}>
      <ul role="alert" className={css.notice}>
        {messages.map((message, index) => <li key={index}>{message}</li>)}
      </ul>
    </ModalDialog>
  </>, document.body);
}
