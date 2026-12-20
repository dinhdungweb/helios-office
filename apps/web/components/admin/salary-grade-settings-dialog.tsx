"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { Button, FormInput, ModalDialog } from "@/components/ui/primitives";
import { CaretDown } from "@/lib/icons";
import { saveSalaryGrade } from "@/lib/personnel-grade-actions";
import type { SalaryGrade } from "@/lib/personnel-grades";
import {
  editGradeRow, gradeStepDifference, gradeScale,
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

function Field({ label, required, children, className, empty, missing }: {
  label: string; required?: boolean; children: ReactNode; className?: string; empty?: boolean; missing?: boolean;
}) {
  return <div className={[css.field, className].filter(Boolean).join(" ")} data-empty={empty || undefined}
    data-missing={missing || undefined}>
    <span className={css.caption} aria-hidden="true">{label}{required && <em> *</em>}</span>
    {children}
    {missing && <span className={css.warning} role="alert">{label} chưa nhập</span>}
  </div>;
}

type NumberProps = {
  label: string;
  value: string;
  change: (value: string) => void;
  disabled?: boolean;
  readOnly?: boolean;
  placeholder?: string;
  unit?: "count" | "months" | "percent" | "coefficient";
};

const amountFormat = new Intl.NumberFormat("en-US");

function NumericInput({ label, value, change, disabled, readOnly, placeholder, unit }: NumberProps) {
  const decimal = unit === "percent" || unit === "coefficient";
  const suffix = unit === "months" ? "tháng" : unit === "percent" ? "%" : "";
  return <div className={css.number} data-unit={unit}>
    <FormInput aria-label={label} inputMode={decimal ? "decimal" : "numeric"}
      value={unit || value === "" ? value : amountFormat.format(Number(value))} disabled={disabled}
      readOnly={readOnly} placeholder={placeholder}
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
      }}/>
    {suffix && <span aria-hidden="true">{suffix}</span>}
  </div>;
}

function LevelEditor({ scale, setScale }: { scale: GradeScale; setScale: (next: GradeScale) => void }) {
  const custom = scale.method === "custom";
  const range = scale.kind === "range";
  const byFactor = scale.kind === "coefficient";
  const patch = (values: Partial<Omit<GradeScale, "rows">>) => setScale(updateGradeScale(scale, values));
  const amount = (label: string, field: "min" | "max" | "coefficient" | "increment" | "percent" | "count", disabled = false) =>
    <Field label={label} empty={field !== "count" && !disabled && !scale[field]}>
      <NumericInput label={label} disabled={disabled} value={disabled ? "" : scale[field]}
        unit={field === "percent" || field === "count" ? field :
          field === "coefficient" || (field === "increment" && byFactor) ? "coefficient" : undefined}
        change={value => patch({ [field]: value })}/>
    </Field>;

  return <>
    <div className={css.three}>
      <Field label="Loại bậc lương">
        <FormSelect floating creatable registeredOnly ariaLabel="Loại bậc lương" placeholder="Chọn loại bậc lương" menuLabel="Loại bậc lương"
          options={[{ value: "fixed", label: "Mức lương cố định" }, { value: "range", label: "Dải lương (Min – Max)" },
            { value: "coefficient", label: "Theo hệ số" }]}
          value={scale.kind} onValueChange={kind => patch({ kind: kind as GradeScale["kind"] })}/>
      </Field>
      {amount("Min bậc đầu tiên", "min")}
      {byFactor ? amount("Hệ số bậc đầu tiên", "coefficient") : amount("Max bậc đầu tiên", "max", !range)}
    </div>
    <div className={css.four}>
      <Field label="Cách tạo bậc">
        <FormSelect floating creatable registeredOnly ariaLabel="Cách tạo bậc" placeholder="Chọn cách tạo bậc" menuLabel="Cách tạo bậc"
          options={[{ value: "even", label: "Tăng đều" }, { value: "custom", label: "Tùy chỉnh từng bậc" }]}
          value={scale.method} onValueChange={method => patch({ method: method === "custom" ? "custom" : "even" })}/>
      </Field>
      {amount("Số bậc", "count")}
      {amount(byFactor ? "Tăng mỗi bậc (hệ số)" : "Tăng mỗi bậc", "increment", custom)}
      {amount("Tăng theo %", "percent", custom)}
    </div>

    {!!scale.rows.length && <div className={css.gridWrap} tabIndex={0} aria-label="Các bậc lương">
      <table className={css.levels} data-kind={scale.kind}>
        <colgroup>
          <col className={css.numberColumn}/>
          {byFactor && <col className={css.factorColumn}/>}
          <col/>{range && <col/>}<col/><col/>
        </colgroup>
        <thead><tr>
          <th>Bậc</th>{byFactor && <th>Hệ số</th>}
          {range ? <><th>Lương Min</th><th>Lương Max</th></> : <th>Mức lương (đ/tháng)</th>}
          <th>So với bậc trước</th><th>Thời gian giữ bậc</th>
        </tr></thead>
        <tbody>{scale.rows.map((row, i) => {
          const last = (!!scale.count || scale.rows.length > 1) && i === scale.rows.length - 1;
          const field = (key: "min" | "max" | "coefficient" | "months", label: string, readOnly = false) =>
            <NumericInput label={label + " bậc " + row.level} value={row[key] ?? ""} readOnly={readOnly}
              unit={key === "months" || key === "coefficient" ? key : undefined}
              placeholder={key === "months" ? last ? "—" : "12" : undefined}
              change={value => setScale(editGradeRow(scale, i, key, value))}/>;
          return <tr key={row.level}>
            <td><FormInput aria-label={"Bậc " + row.level} value={row.level} readOnly/></td>
            {byFactor && <td>{field("coefficient", "Hệ số")}</td>}
            <td>{field("min", range ? "Lương Min" : "Mức lương", byFactor)}</td>
            {range && <td>{field("max", "Lương Max")}</td>}
            <td><FormInput aria-label={"So với bậc trước bậc " + row.level} value={gradeStepDifference(scale, i)} readOnly/></td>
            <td>{field("months", "Thời gian giữ", last && !row.months)}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
    <p className={css.hint}>Ngạch mới sẽ khả dụng ngay khi tạo hợp đồng</p>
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
  const [status, setStatus] = useState<SalaryGrade["status"]>(existing && source ? source.status : "active");
  const [scale, setScale] = useState(() => gradeScale(source));
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const notice = useRef<HTMLDialogElement>(null);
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
    setSubmitted(true);
    if (!code.trim() || !name.trim() || !ids.length) return invalid("", general.current);
    const result = validatedLevels(scale);
    if ("error" in result) return invalid(result.error, levels.current);
    setError("");
    save(async () => {
      try {
        const response = await saveSalaryGrade({
          code: code.trim(), name: name.trim(), description: description.trim() || null, positionIds: ids,
          editable, kind: scale.kind, levels: result.levels, status,
          ...(scale.kind === "coefficient" ? { baseAmount: Number(scale.min) } : {})
        }, existing);
        if (response.ok) saved(response.grade);
        else {
          setError(response.error);
          notice.current?.showModal();
        }
      } catch {
        setError("Chưa xác nhận được kết quả. Vui lòng kiểm tra lại danh sách ngạch lương.");
      }
    });
  };

  return createPortal(<ModalDialog ref={ref} className={css.dialog}
    title={existing ? "Cập nhật ngạch lương" : duplicate ? "Nhân bản ngạch lương" : "Tạo ngạch lương"}
    onKeyDownCapture={event => {
      if (event.key === "Escape" && event.currentTarget.querySelector('[aria-expanded="true"]')) {
        event.preventDefault();
      }
    }}
    onCloseRequest={cancel} onCancel={event => { event.preventDefault(); cancel(); }}>
    <div className={css.body} aria-busy={pending} inert={pending}>
      <details ref={general} open>
        <summary><CaretDown size={14}/>Thông tin chung</summary>
        <div className={css.section}>
          <div className={css.three}>
            <Field label="Mã ngạch" required empty={!code} missing={submitted && !code.trim()}>
              <FormInput aria-label="Mã ngạch" aria-invalid={submitted && !code.trim()} placeholder="Nhập mã ngạch" required maxLength={100} value={code} onChange={e => setCode(e.target.value)}/>
            </Field>
            <Field label="Tên ngạch" className={css.name} required empty={!name} missing={submitted && !name.trim()}>
              <FormInput aria-label="Tên ngạch" aria-invalid={submitted && !name.trim()} placeholder="Nhập tên ngạch" required maxLength={200} value={name} onChange={e => setName(e.target.value)}/>
            </Field>
          </div>
          <Field label="Mô tả">
            <FormInput aria-label="Mô tả" placeholder="Nhập mô tả" value={description} maxLength={1000} onChange={e => setDescription(e.target.value)}/>
          </Field>
          <Field label="Áp dụng cho vị trí" className={css.positions} required empty={!ids.length} missing={submitted && !ids.length}>
            <AssignmentMultiSelect plainList label="Chọn vị trí áp dụng" value={ids} onChange={setIds}
              options={positions.map(position => ({ value: position.id, label: [position.code, position.name].filter(Boolean).join(" - ") }))} />
          </Field>
          <FormCheckbox label="Cho phép sửa số tiền trên hợp đồng" checked={editable} onChange={e => setEditable(e.target.checked)}/>
          {existing && <fieldset className={css.status}>
            <legend>Trạng thái</legend>
            <label><input type="radio" name="grade-status" value="archived" checked={status === "archived"}
              onChange={() => setStatus("archived")}/>Không hoạt động</label>
            <label><input type="radio" name="grade-status" value="active" checked={status === "active"}
              onChange={() => setStatus("active")}/>Hoạt động</label>
          </fieldset>}
        </div>
      </details>
      <details ref={levels} open>
        <summary><CaretDown size={14}/>Bậc lương</summary>
        <div className={css.section}><LevelEditor scale={scale} setScale={setScale}/></div>
      </details>
    </div>
    {error && !pending && <p className="account-dialog-error" role="alert">{error}</p>}
    <ModalDialog ref={notice} className={css.confirm} title="Thông báo"
      onCloseRequest={() => notice.current?.close()} onClose={() => setError("")}>
      <p>{error}</p>
    </ModalDialog>
    <footer className={"account-dialog-actions " + css.footer}>
      <Button onClick={cancel} disabled={pending}>HỦY BỎ</Button>
      <Button variant="primary" onClick={submit} disabled={pending}>{pending ? "ĐANG CẬP NHẬT…" : "CẬP NHẬT"}</Button>
    </footer>
  </ModalDialog>, document.body);
}
