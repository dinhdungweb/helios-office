"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { Button, FormInput, IconButton, ModalDialog } from "@/components/ui/primitives";
import { CaretDown, Plus, X } from "@/lib/icons";
import { saveSalaryGrade } from "@/lib/personnel-grade-actions";
import type { SalaryGrade } from "@/lib/personnel-grades";
import {
  editGradeRow, gradeStepDifference, gradeMoney, gradeScale, removeGradeRow,
  updateGradeScale, validatedLevels, type GradeScale
} from "@/lib/salary-grade-generator";
import css from "./salary-grade-settings-board.module.css";

export type GradePosition = { id: string; name: string; code: string };
export type GradeEditor = { source?: SalaryGrade; duplicate?: boolean };
type Props = GradeEditor & {
  positions: GradePosition[];
  close: () => void;
  saved: (grade: SalaryGrade) => void;
};

function Field({ label, required, children, className }: {
  label: string; required?: boolean; children: ReactNode; className?: string;
}) {
  return <div className={[css.field, className].filter(Boolean).join(" ")}>
    <span aria-hidden="true">{label}{required && <em> *</em>}</span>
    {children}
  </div>;
}

type NumberProps = {
  label: string;
  value: string;
  change: (value: string) => void;
  disabled?: boolean;
  unit?: "count" | "months" | "percent" | "coefficient";
};

function NumericInput({ label, value, change, disabled, unit }: NumberProps) {
  const decimal = unit === "percent" || unit === "coefficient";
  return <FormInput aria-label={label} inputMode={decimal ? "decimal" : "numeric"}
    value={unit === "coefficient" ? value.replace(".", ",") : unit ? value : gradeMoney(value)} disabled={disabled}
    onChange={event => {
      const next = event.target.value.trim();
      if (decimal) {
        const percent = next.replace(",", ".").replace(/%$/, "");
        if (/^(?:\d{1,6}(?:\.\d{0,6})?)?$/.test(percent)) change(percent);
      } else {
        const digits = unit ? next : next.replace(/[.,\s]/g, "");
        const limit = unit === "months" ? 4 : unit === "count" ? 3 : 12;
        if (digits.length <= limit && /^\d*$/.test(digits)) change(digits.replace(/^0+(?=\d)/, ""));
      }
    }}/>;
}

function LevelEditor({ scale, setScale }: { scale: GradeScale; setScale: (next: GradeScale) => void }) {
  const custom = scale.method === "custom";
  const range = scale.kind === "range";
  const byFactor = scale.kind === "coefficient";
  const patch = (values: Partial<Omit<GradeScale, "rows">>) => setScale(updateGradeScale(scale, values));
  const amount = (label: string, field: "min" | "max" | "coefficient" | "increment" | "percent" | "count", disabled = false) =>
    <Field label={label}>
      <NumericInput label={label} disabled={disabled} value={disabled ? "" : scale[field]}
        unit={field === "percent" || field === "count" ? field :
          field === "coefficient" || (field === "increment" && byFactor) ? "coefficient" : undefined}
        change={value => patch({ [field]: value })}/>
    </Field>;

  return <>
    <div className={css.three}>
      <Field label="Loại bậc lương">
        <FormSelect floating ariaLabel="Loại bậc lương" placeholder="Chọn loại bậc lương" menuLabel="Loại bậc lương"
          options={[{ value: "fixed", label: "Mức lương cố định" }, { value: "range", label: "Dải lương (Min – Max)" },
            { value: "coefficient", label: "Theo hệ số" }]}
          value={scale.kind} onValueChange={kind => patch({ kind: kind as GradeScale["kind"] })}/>
      </Field>
      {amount("Min bậc đầu tiên", "min")}
      {byFactor ? amount("Hệ số bậc đầu tiên", "coefficient") : amount("Max bậc đầu tiên", "max", !range)}
    </div>
    <div className={css.four}>
      <Field label="Cách tạo bậc">
        <FormSelect floating ariaLabel="Cách tạo bậc" placeholder="Chọn cách tạo bậc" menuLabel="Cách tạo bậc"
          options={[{ value: "even", label: "Tăng đều" }, { value: "custom", label: "Tùy chỉnh từng bậc" }]}
          value={scale.method} onValueChange={method => patch({ method: method === "custom" ? "custom" : "even" })}/>
      </Field>
      {amount("Số bậc", "count")}
      {amount(byFactor ? "Tăng mỗi bậc (hệ số)" : "Tăng mỗi bậc", "increment", custom)}
      {amount("Tăng theo %", "percent", custom)}
    </div>

    {!!scale.rows.length && <div className={css.gridWrap} tabIndex={0} aria-label="Các bậc lương">
      <table className={css.levels}>
        <thead><tr>
          <th>Bậc</th>{byFactor && <th>Hệ số</th>}
          {range ? <><th>Lương Min</th><th>Lương Max</th></> : <th>Mức lương (đ/tháng)</th>}
          <th>So với bậc trước</th><th>Thời gian giữ bậc (tháng)</th>
          {custom && <th aria-label="Thao tác"/>}
        </tr></thead>
        <tbody>{scale.rows.map((row, i) => {
          const field = (key: "min" | "max" | "coefficient" | "months", label: string) =>
            <NumericInput label={label + " bậc " + row.level} value={row[key] ?? ""} unit={key === "months" || key === "coefficient" ? key : undefined}
              change={value => setScale(editGradeRow(scale, i, key, value))}/>;
          return <tr key={row.level}>
            <td>{row.level}</td>
            {byFactor && <td>{custom ? field("coefficient", "Hệ số") : row.coefficient?.replace(".", ",")}</td>}
            <td>{custom && !byFactor ? field("min", range ? "Lương Min" : "Mức lương") : gradeMoney(row.min)}</td>
            {range && <td>{custom ? field("max", "Lương Max") : gradeMoney(row.max)}</td>}
            <td>{gradeStepDifference(scale, i)}</td>
            <td>{i < scale.rows.length - 1 || row.months ? field("months", "Thời gian giữ") : null}</td>
            {custom && <td><IconButton label={"Xóa bậc " + row.level} onClick={() => setScale(removeGradeRow(scale, i))}><X size={15}/></IconButton></td>}
          </tr>;
        })}</tbody>
      </table>
    </div>}
    {custom && <IconButton label="Thêm bậc lương" className={css.add} disabled={scale.rows.length >= 999}
      onClick={() => patch({ count: String(scale.rows.length + 1) })}><Plus size={16}/></IconButton>}
  </>;
}

export function SalaryGradeSettingsDialog({ source, duplicate, positions, close, saved }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const general = useRef<HTMLDetailsElement>(null);
  const levels = useRef<HTMLDetailsElement>(null);
  const existing = !duplicate && source ? { id: source.id, updatedAt: source.updatedAt } : undefined;
  const [code, setCode] = useState(source ? duplicate ? source.code + "-1" : source.code : "");
  const [name, setName] = useState(source?.name ?? "");
  const [description, setDescription] = useState(source?.description ?? "");
  const [ids, setIds] = useState(source?.positionIds ?? []);
  const [editable, setEditable] = useState(source?.editable ?? false);
  const [scale, setScale] = useState(() => gradeScale(source));
  const [error, setError] = useState("");
  const [pending, save] = useTransition();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const cancel = () => { if (!pending) close(); };
  const invalid = (message: string, section: HTMLDetailsElement | null) => {
    setError(message);
    if (!section) return;
    section.open = true;
    section.scrollIntoView({ block: "start" });
  };
  const submit = () => {
    if (pending) return;
    if (!code.trim()) return invalid("Vui lòng nhập mã ngạch.", general.current);
    if (!name.trim()) return invalid("Vui lòng nhập tên ngạch.", general.current);
    if (!ids.length) return invalid("Vui lòng chọn vị trí áp dụng.", general.current);
    const result = validatedLevels(scale);
    if ("error" in result) return invalid(result.error, levels.current);
    setError("");
    save(async () => {
      try {
        const response = await saveSalaryGrade({
          code: code.trim(), name: name.trim(), description: description.trim() || null, positionIds: ids,
          editable, kind: scale.kind, levels: result.levels, status: source?.status ?? "active",
          ...(scale.kind === "coefficient" ? { baseAmount: Number(scale.min) } : {})
        }, existing);
        if (response.ok) saved(response.grade);
        else setError(response.error);
      } catch {
        setError("Chưa xác nhận được kết quả. Vui lòng kiểm tra lại danh sách ngạch lương.");
      }
    });
  };

  return createPortal(<ModalDialog ref={ref} className={css.dialog}
    title={existing ? "Sửa ngạch lương" : duplicate ? "Nhân bản ngạch lương" : "Tạo ngạch lương"}
    onCloseRequest={cancel} onCancel={event => { event.preventDefault(); cancel(); }}>
    <div className={css.body} aria-busy={pending} inert={pending}>
      <details ref={general} open>
        <summary><CaretDown size={14}/>Thông tin chung</summary>
        <div className={css.section}>
          <div className={css.three}>
            <Field label="Mã ngạch" required>
              <FormInput aria-label="Mã ngạch" required maxLength={100} value={code} onChange={e => setCode(e.target.value)}/>
            </Field>
            <Field label="Tên ngạch" className={css.name} required>
              <FormInput aria-label="Tên ngạch" required maxLength={200} value={name} onChange={e => setName(e.target.value)}/>
            </Field>
          </div>
          <Field label="Mô tả">
            <FormInput aria-label="Mô tả" value={description} maxLength={1000} onChange={e => setDescription(e.target.value)}/>
          </Field>
          <Field label="Áp dụng cho vị trí" required>
            <AssignmentMultiSelect label="Chọn vị trí" value={ids} onChange={setIds}
              options={positions.map(position => ({ value: position.id, label: position.name, description: position.code }))} />
          </Field>
          <FormCheckbox label="Cho phép sửa số tiền trên hợp đồng" checked={editable} onChange={e => setEditable(e.target.checked)}/>
        </div>
      </details>
      <details ref={levels} open>
        <summary><CaretDown size={14}/>Bậc lương</summary>
        <div className={css.section}><LevelEditor scale={scale} setScale={setScale}/></div>
      </details>
    </div>
    {error && <p className="account-dialog-error" role="alert">{error}</p>}
    <footer className={"account-dialog-actions " + css.footer}>
      <Button onClick={cancel} disabled={pending}>HỦY BỎ</Button>
      <Button variant="primary" onClick={submit} disabled={pending}>{pending ? "ĐANG CẬP NHẬT…" : "CẬP NHẬT"}</Button>
    </footer>
  </ModalDialog>, document.body);
}
