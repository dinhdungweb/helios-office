"use client";

import { useRef } from "react";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { Plus, X } from "@/lib/icons";
import { SALARY_KIND_LABEL, chooseSalaryComponent, formatMoney, parseMoney, type SalaryComponent, type SalaryComponentKind, type SalaryGroupInput } from "@/lib/salary-profiles";
import type { PositionGrades } from "@/lib/personnel-grades";
import { pastedGradeAmount } from "@/lib/salary-grade-generator";
import { contractGradeAmount, contractGradeOptions, type ContractStep } from "@/lib/contract-salary-grades";
import css from "./contract-salary-grade.module.css";

// Phase 4 task 4 (PY-07): the "Thông tin lương và phụ cấp" block, like 1Office: each group starts on
// a date and holds salary / allowance lines (kind → item → amount). Used by the create form (several
// groups) and by the "Thêm mức lương" dialog (one group).

export type SalaryLineDraft = { key: number; kind: SalaryComponentKind; componentId: string; amount: string; grade?: ContractStep };
export type SalaryGroupDraft = { key: number; effectiveFrom: string; note: string; insuranceSalary: string; lines: SalaryLineDraft[] };

const KIND_OPTIONS = (Object.keys(SALARY_KIND_LABEL) as SalaryComponentKind[]).map((kind) => ({ value: kind, label: SALARY_KIND_LABEL[kind] }));
const GRADE_KINDS = [{ value: "salary", label: "Lương ngạch" }, { value: "allowance", label: "Phụ cấp" }];

export function emptySalaryGroup(key: number, lineKey: number, effectiveFrom = ""): SalaryGroupDraft {
  return { key, effectiveFrom, note: "", insuranceSalary: "", lines: [{ key: lineKey, kind: "salary", componentId: "", amount: "" }] };
}

// Drafts → API payload. Lines left completely empty are dropped; anything half filled is an error.
export function salaryGroupsPayload(groups: SalaryGroupDraft[]): { ok: true; groups: SalaryGroupInput[] } | { ok: false; error: string } {
  const result: SalaryGroupInput[] = [];
  for (const [index, group] of groups.entries()) {
    const prefix = groups.length > 1 ? `Nhóm lương ${index + 1}: ` : "";
    const label = (message: string) => (prefix ? `${prefix}${message}` : message.charAt(0).toUpperCase() + message.slice(1));
    const lines = group.lines.filter((line) => line.componentId || line.amount.trim());
    // A group with only its (prefilled) date and nothing else is left out.
    if (!lines.length && !group.note.trim() && !group.insuranceSalary.trim()) continue;
    if (!group.effectiveFrom) return { ok: false, error: label(`chọn ngày áp dụng (Từ ngày).`) };
    if (!lines.length) return { ok: false, error: label(`thêm ít nhất một khoản lương hoặc phụ cấp.`) };
    const parsed: SalaryGroupInput["lines"] = [];
    for (const line of lines) {
      if (!line.componentId) return { ok: false, error: label(`chọn khoản cho số tiền đã nhập.`) };
      const amount = parseMoney(line.amount);
      if (amount === null) return { ok: false, error: label(`số tiền phải là số nguyên (đồng).`) };
      if (line.grade) {
        if (parsed.some(item => item.gradeId)) return { ok: false, error: label("mỗi kỳ chỉ chọn một bậc lương vị trí.") };
        const { id, level, min, max } = line.grade;
        if ((min != null && amount < min) || (max != null && amount > max)) {
          return { ok: false, error: label("số tiền nằm ngoài khoảng của bậc lương đã chọn.") };
        }
        parsed.push({ componentId: line.componentId, amount, gradeId: id, gradeLevel: level });
      } else parsed.push({ componentId: line.componentId, amount });
    }
    const insurance = group.insuranceSalary.trim() ? parseMoney(group.insuranceSalary) : undefined;
    if (insurance === null) return { ok: false, error: label(`lương đóng BHXH phải là số nguyên (đồng).`) };
    result.push({ effectiveFrom: group.effectiveFrom, note: group.note.trim() || undefined, insuranceSalary: insurance, lines: parsed });
  }
  return { ok: true, groups: result };
}

function formatTyping(value: string) {
  const amount = parseMoney(value);
  return amount === null ? value.replace(/[^\d.,\s]/g, "") : formatMoney(amount);
}

export function SalaryGroupEditor({
  allowMultiple = true,
  hideDate = false,
  contractLayout = false,
  components,
  gradeCatalog,
  groups,
  onChange
}: {
  allowMultiple?: boolean;
  // The date comes from elsewhere (a decision's effective date).
  hideDate?: boolean;
  contractLayout?: boolean;
  components: SalaryComponent[];
  gradeCatalog?: PositionGrades | null;
  groups: SalaryGroupDraft[];
  onChange: (groups: SalaryGroupDraft[]) => void;
}) {
  const nextKey = useRef(1000);
  const key = () => nextKey.current++;
  const active = components.filter((component) => component.status === "active");
  const gradeOptions = gradeCatalog ? contractGradeOptions(gradeCatalog) : [];
  const optionsFor = (kind: SalaryComponentKind) => active.filter((component) => component.kind === kind).map((component) => ({ value: component.id, label: component.name }));

  const updateGroup = (groupKey: number, change: Partial<SalaryGroupDraft>) => onChange(groups.map((group) => (group.key === groupKey ? { ...group, ...change } : group)));
  const updateLine = (groupKey: number, lineKey: number, change: Partial<SalaryLineDraft>) =>
    onChange(groups.map((group) => (group.key === groupKey ? { ...group, lines: group.lines.map((line) => (line.key === lineKey ? { ...line, ...change } : line)) } : group)));

  if (!active.length) {
    return <p className="salary-editor-empty">Chưa có khoản lương nào đang hoạt động. Thêm ở Cài đặt nhân sự → Thành phần lương.</p>;
  }

  return (
    <div className={gradeCatalog ? `salary-editor ${css.gradeEditor}` : "salary-editor"}>
      {gradeOptions.length > 0 && !gradeCatalog?.componentId && <p role="alert">Chưa cấu hình khoản lương cơ bản gross đang hoạt động.</p>}
      {groups.map((group, groupIndex) => (
        <fieldset className="salary-editor-group" key={group.key}>
          <legend className="sr-only">Nhóm lương {groupIndex + 1}</legend>
          {allowMultiple ? (
            <button className="salary-editor-remove salary-editor-remove--group" type="button" aria-label={`Xóa nhóm lương ${groupIndex + 1}`} title="Xóa nhóm lương" onClick={() => onChange(groups.filter((item) => item.key !== group.key))}>
              <X size={18} weight="duotone" aria-hidden="true" />
            </button>
          ) : null}
          <div className="salary-editor-head">
            {hideDate ? null : <label className="salary-editor-field">
              <span>Từ ngày <b>*</b></span>
              <FormDatePicker value={group.effectiveFrom} placeholder="dd/mm/yyyy" onValueChange={(value) => updateGroup(group.key, { effectiveFrom: value })} />
            </label>}
            {contractLayout ? null : <label className="salary-editor-field">
              <span>Lương đóng BHXH</span>
              <input inputMode="numeric" placeholder="Nhập" value={group.insuranceSalary} onChange={(event) => updateGroup(group.key, { insuranceSalary: formatTyping(event.target.value) })} />
            </label>}
            <label className="salary-editor-field salary-editor-field--note">
              <span>Ghi chú</span>
              <input placeholder={contractLayout ? "Viết ghi chú" : "Nhập"} value={group.note} maxLength={1000} onChange={(event) => updateGroup(group.key, { note: event.target.value })} />
            </label>
          </div>

          <div className="salary-editor-lines">
            <div className="salary-editor-line salary-editor-line--labels" aria-hidden="true">
              <span>Lương và phụ cấp {!contractLayout && <b>*</b>}</span>
              <span>Số tiền</span>
            </div>
            {group.lines.map((line, lineIndex) => {
              const gradeLine = gradeCatalog && line.kind === "salary";
              const input = gradeLine ? contractGradeAmount(gradeCatalog, line.grade) : null;
              const amount = gradeLine || contractLayout ? parseMoney(line.amount) : null;
              return (
              <div className="salary-editor-line" key={line.key} role="group" aria-label={`Khoản ${lineIndex + 1}`}>
                <div className="salary-editor-pick">
                  <FormSelect
                    floating={!!gradeCatalog}
                    ariaLabel="Chọn lương hoặc phụ cấp"
                    defaultValue={line.kind}
                    menuLabel="Lương và phụ cấp"
                    options={gradeCatalog ? GRADE_KINDS : KIND_OPTIONS}
                    placeholder="Loại"
                    onValueChange={(value) => {
                      if (value !== line.kind) updateLine(group.key, line.key, {
                        kind: value as SalaryComponentKind, componentId: "", grade: undefined, amount: ""
                      });
                    }}
                  />
                  {gradeLine ? <FormSelect
                    floating registeredOnly creatable
                    ariaLabel="Chọn ngạch bậc"
                    menuLabel="Ngạch bậc lương"
                    value={line.grade ? line.grade.id + "/" + line.grade.level : ""}
                    disabled={!gradeCatalog.componentId || !gradeOptions.length}
                    options={gradeOptions}
                    placeholder={gradeOptions.length ? "Chọn ngạch bậc" : "Chưa có ngạch bậc cho vị trí này"}
                    onValueChange={value => {
                      const choice = gradeOptions.find(item => item.value === value);
                      if (choice && gradeCatalog.componentId) updateLine(group.key, line.key, {
                        componentId: gradeCatalog.componentId, amount: String(choice.amount), grade: choice.grade
                      });
                    }}
                  /> : <FormSelect
                    floating={!!gradeCatalog}
                    key={`${line.key}-${line.kind}`}
                    ariaLabel={line.kind === "salary" ? "Chọn loại lương" : "Chọn loại phụ cấp"}
                    defaultValue={line.componentId || undefined}
                    menuLabel={line.kind === "salary" ? "Loại lương" : "Loại phụ cấp"}
                    options={optionsFor(line.kind)}
                    placeholder={contractLayout && line.kind === "salary" ? "Chọn hình thức" : line.kind === "salary" ? "Loại lương" : "Loại phụ cấp"}
                    onValueChange={value => {
                      const choice = chooseSalaryComponent(line, value, active);
                      updateLine(group.key, line.key, { ...choice, amount: formatTyping(choice.amount) });
                    }}
                  />}
                </div>
                <input
                  aria-label="Số tiền"
                  className="salary-editor-amount"
                  inputMode="numeric"
                  placeholder={contractLayout ? (line.kind === "salary" ? "Nhập lương" : "Số tiền") : gradeLine ? "Nhập lương" : "Nhập"}
                  readOnly={input?.readOnly ?? false}
                  value={amount == null ? line.amount : amount.toLocaleString("en-US")}
                  onChange={event => {
                    const raw = event.target.value;
                    const { data, inputType } = event.nativeEvent as InputEvent;
                    const typing = inputType?.startsWith("delete") || (inputType === "insertText" && /^\d$/.test(data ?? ""));
                    const value = gradeLine && raw && !typing ? pastedGradeAmount(raw) : formatTyping(raw);
                    if (value === undefined) {
                      event.currentTarget.setCustomValidity("Nhập số tiền nguyên không âm, tối đa 12 chữ số.");
                      event.currentTarget.reportValidity();
                      event.currentTarget.setCustomValidity("");
                      return;
                    }
                    updateLine(group.key, line.key, {
                      amount: value,
                      ...(input?.manualGross && { componentId: value.trim() ? input.manualGross : "" })
                    });
                  }}
                />
                <button className="salary-editor-remove" type="button" aria-label={`Xóa khoản ${lineIndex + 1}`} title="Xóa khoản" onClick={() => updateGroup(group.key, { lines: group.lines.filter((item) => item.key !== line.key) })}>
                  <X size={18} weight="duotone" aria-hidden="true" />
                </button>
              </div>
            );})}
            <button className="personnel-create-add-row" type="button" aria-label="Thêm khoản lương hoặc phụ cấp" title="Thêm khoản lương hoặc phụ cấp" onClick={() => updateGroup(group.key, { lines: [...group.lines, { key: key(), kind: "allowance", componentId: "", amount: "" }] })}>
              <Plus size={17} weight="duotone" aria-hidden="true" />
            </button>
          </div>
          {contractLayout && <details open={!!group.insuranceSalary}>
            <summary>Lương đóng BHXH</summary>
            <label className="salary-editor-field">
              <input aria-label="Lương đóng BHXH" inputMode="numeric" placeholder="Nhập" value={group.insuranceSalary}
                onChange={(event) => updateGroup(group.key, { insuranceSalary: formatTyping(event.target.value) })} />
            </label>
          </details>}
        </fieldset>
      ))}
      {allowMultiple ? (
        <button className="personnel-create-add-row" type="button" aria-label="Thêm nhóm lương và phụ cấp" title="Thêm nhóm lương và phụ cấp" onClick={() => onChange([...groups, emptySalaryGroup(key(), key())])}>
          <Plus size={17} weight="duotone" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
