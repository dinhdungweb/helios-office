"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FormSelect, type FormSelectOption } from "@/components/ui/form-controls";
import { Button, FormInput, FormTextarea, IconButton, ModalDialog } from "@/components/ui/primitives";
import { X } from "@/lib/icons";
import { createGradePosition } from "@/lib/personnel-grade-actions";
import type { GradePosition } from "./salary-grade-settings-dialog";
import type { PositionOptions, SalaryInput } from "./salary-grade-position-picker";
import css from "./salary-grade-position.module.css";

type Props = {
  catalog: PositionOptions;
  tree: { id: string; label: string; depth: number; search: string }[];
  AmountInput: SalaryInput;
  close: () => void;
  saved: (position: GradePosition, parentId: string | null) => void;
};

function PositionField({ label, required, empty, children }: {
  label: string; required?: boolean; empty?: boolean; children: ReactNode;
}) {
  return <div className={css.field} data-empty={empty || undefined}>
    <span aria-hidden="true">{label}{required && <em> *</em>}</span>
    {children}
  </div>;
}

function PositionSelect({ label, options, value, change }: {
  label: string; options: FormSelectOption[]; value: string; change: (id: string) => void;
}) {
  return <PositionField label={label} empty={!value}>
    <FormSelect floating creatable registeredOnly ariaLabel={label} menuLabel={label}
      placeholder="" options={options} value={value} onValueChange={change}/>
    {!!value && <IconButton label={"Bỏ chọn " + label.toLocaleLowerCase("vi")} className={css.clear}
      onClick={() => change("")}><X size={14}/></IconButton>}
  </PositionField>;
}

const namedOption = ({ id, name }: { id: string; name: string }) => ({
  value: id, label: name, searchTerms: [name.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d")]
});

export function GradePositionCreate({ catalog, tree, AmountInput, close, saved }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [parentId, setParentId] = useState("");
  const [titleId, setTitleId] = useState("");
  const [permissionGroupId, setPermissionGroupId] = useState("");
  const [salaryMin, setSalaryMin] = useState("");
  const [salaryMax, setSalaryMax] = useState("");
  const [description, setDescription] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [pending, save] = useTransition();
  const invalidSalary = !!salaryMin && !!salaryMax && Number(salaryMin) > Number(salaryMax);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const cancel = () => { if (!pending) close(); };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setSubmitted(true);
    setError("");
    if (!name.trim()) return nameInput.current?.focus();
    if (invalidSalary) return;
    save(async () => {
      try {
        const response = await createGradePosition({
          name: name.trim(),
          ...(code.trim() && { code: code.trim() }),
          ...(parentId && { parentId }),
          ...(titleId && { titleId }),
          ...(permissionGroupId && { permissionGroupId }),
          ...(salaryMin && { salaryMin: Number(salaryMin) }),
          ...(salaryMax && { salaryMax: Number(salaryMax) }),
          ...(description.trim() && { description: description.trim() })
        });
        if (response.ok) saved(response.data, parentId || null);
        else setError(response.error);
      } catch {
        setError("Chưa xác nhận được kết quả tạo vị trí. Vui lòng kiểm tra lại danh mục.");
      }
    });
  };

  return createPortal(<ModalDialog ref={ref} className={css.dialog} title="Tạo mới vị trí công việc"
    onCloseRequest={cancel}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); cancel(); }}
    onKeyDownCapture={event => {
      if (event.key === "Escape" && event.currentTarget.querySelector('[aria-expanded="true"]')) event.preventDefault();
    }}>
    <form onSubmit={submit} noValidate aria-busy={pending}>
      <div className={css.body} inert={pending}>
        <div className={css.identity}>
          <PositionField label="Mã" empty={!code}>
            <FormInput aria-label="Mã" maxLength={100} value={code} onChange={e => setCode(e.target.value)}/>
          </PositionField>
          <PositionField label="Tên vị trí" required>
            <FormInput ref={nameInput} aria-label="Tên vị trí" placeholder="Nhập vị trí" required maxLength={200}
              aria-invalid={submitted && !name.trim()} value={name} onChange={e => setName(e.target.value)}/>
            {submitted && !name.trim() && <p role="alert">Tên vị trí chưa nhập</p>}
          </PositionField>
        </div>
        <PositionSelect label="Vị trí cha" value={parentId} change={setParentId}
          options={tree.map(row => ({
            value: row.id, label: "\u00a0".repeat(4 * row.depth) + row.label, triggerLabel: row.label, searchTerms: [row.search]
          }))}/>
        <PositionSelect label="Chức vụ tương ứng" value={titleId} change={setTitleId}
          options={catalog.titles.map(namedOption)}/>
        <PositionSelect label="Nhóm quyền" value={permissionGroupId} change={setPermissionGroupId}
          options={catalog.groups.map(namedOption)}/>
        <fieldset className={css.salary}>
          <legend>Mức lương</legend>
          <div>
            <PositionField label="Từ" empty={!salaryMin}>
              <AmountInput label="Từ" value={salaryMin} change={setSalaryMin}/>
            </PositionField>
            <PositionField label="Đến" empty={!salaryMax}>
              <AmountInput label="Đến" value={salaryMax} change={setSalaryMax}/>
            </PositionField>
          </div>
          {submitted && invalidSalary && <p role="alert">Mức lương từ phải nhỏ hơn hoặc bằng mức lương đến.</p>}
        </fieldset>
        <PositionField label="Mô tả">
          <FormTextarea aria-label="Mô tả" placeholder="Nhập mô tả" value={description} maxLength={1000} onChange={e => setDescription(e.target.value)}/>
        </PositionField>
      </div>
      {error && <p role="alert" className={css.error}>{error}</p>}
      <footer className="account-dialog-actions">
        <Button disabled={pending} onClick={cancel}>HỦY BỎ</Button>
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "ĐANG CẬP NHẬT…" : "CẬP NHẬT"}</Button>
      </footer>
    </form>
  </ModalDialog>, document.body);
}
