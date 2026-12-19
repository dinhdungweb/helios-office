"use client";

import { useRef } from "react";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { FormInput, IconButton } from "@/components/ui/primitives";
import { CaretDown, Plus, WarningCircle, X } from "@/lib/icons";
import {
  canEditSalaryPeriod, newSalaryLine, newSalaryPeriod, type EditSalaryLine, type EditSalaryPeriod
} from "@/lib/personnel-salary-drafts";
import {
  SALARY_SOURCE_LABEL, type SalaryComponent, type SalaryComponentKind, type SalaryHistory
} from "@/lib/salary-profiles";
import form from "./personnel-profile-edit.module.css";
import css from "./personnel-edit-salary.module.css";

export { makeSalaryDrafts, salaryEditPayload } from "@/lib/personnel-salary-drafts";

export function PersonnelSalaryForm({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const options = [{ value: "fixed", label: "Lương thường" }, { value: "grade", label: "Lương theo ngạch" }];
  if (value && !options.some(option => option.value === value)) {
    options.push({ value, label: value === "commission" ? "Theo doanh số" : value === "hourly" ? "Theo giờ" : value });
  }
  return <div className={`${form.field} ${form.wide} ${form.filled}`}>
    <span className={form.caption}>Hình thức lương</span>
    <FormSelect floating ariaLabel="Hình thức lương" menuLabel="Hình thức lương" name="salaryForm"
      placeholder="Hình thức lương" value={value} options={options} onValueChange={onChange} />
  </div>;
}

type SalaryProps = {
  history: SalaryHistory;
  components: SalaryComponent[];
  groups: EditSalaryPeriod[];
  salaryForm: string;
  positionId: string;
  onChange: (groups: EditSalaryPeriod[]) => void;
};

const money = new Intl.NumberFormat("en-US");
function amountText(amount: string) {
  return amount && /^\d{1,12}$/.test(amount) ? money.format(Number(amount)) : amount;
}

export function PersonnelEditSalary({ history, components, groups, salaryForm, positionId, onChange }: SalaryProps) {
  const next = useRef(0);
  const key = () => "draft-" + next.current++;
  const canManage = history.permissions.canManage;
  const byGrade = salaryForm === "grade";
  const kinds = [{ value: "salary", label: byGrade ? "Lương ngạch" : "Lương" }, { value: "allowance", label: "Phụ cấp" }];

  if (!canManage && !groups.length) return <div className={form.empty}>Không tìm thấy kết quả nào</div>;
  return <div className={css.periods}>
    {canManage && history.history.some(canEditSalaryPeriod) && <details className={css.note} open>
      <summary><WarningCircle size={16} aria-hidden="true"/>Lưu ý khi xóa dòng Lương &amp; Phụ cấp<CaretDown size={15} aria-hidden="true"/></summary>
      <ul>
        <li>Khi xóa dòng lương hoặc phụ cấp, bảng lương tiếp tục dùng mức đã khai báo gần nhất trước đó.</li>
        <li>Để ngừng áp dụng một khoản, hãy giữ dòng và sửa số tiền thành 0.</li>
      </ul>
    </details>}
    {groups.map((group, index) => {
      const source = history.history.find(item => item.id === group.id);
      const locked = !canManage || !!source && !canEditSalaryPeriod(source);
      const update = (change: Partial<EditSalaryPeriod>) =>
        onChange(groups.map(item => item.key === group.key ? { ...item, ...change } : item));
      const edit = (line: EditSalaryLine, change: Partial<EditSalaryLine>) =>
        update({ lines: group.lines.map(item => item.key === line.key ? { ...line, ...change } : item) });

      return <fieldset className={css.period} key={group.key}>
        <legend className="sr-only">Nhóm lương {index + 1}</legend>
        {source && locked && <small>{SALARY_SOURCE_LABEL[source.sourceType]}</small>}
        {!locked && <IconButton className={css.removePeriod} label={`Xóa nhóm lương ${index + 1}`}
          onClick={() => onChange(groups.filter(item => item.key !== group.key))}><X size={15}/></IconButton>}
        <div className={css.header}>
          <div className={`${form.field} ${group.effectiveFrom ? form.filled : ""}`}>
            <span className={css.label}>Từ ngày<em> *</em></span>
            <FormDatePicker floating ariaLabel="Từ ngày" required disabled={locked} placeholder="dd/mm/yyyy"
              value={group.effectiveFrom} onValueChange={effectiveFrom => update({ effectiveFrom })} />
          </div>
          <label className={form.field}>
            <span className={css.label}>Ghi chú</span>
            <FormInput value={group.note} aria-label="Ghi chú" placeholder="Viết ghi chú" disabled={locked}
              maxLength={1000} onChange={event => update({ note: event.target.value })}/>
          </label>
        </div>

        {group.lines.map((line, i) => {
          const gradeLine = byGrade && line.kind === "salary";
          const original = source?.lines.find(item => item.componentId === line.componentId);
          const options = components.filter(item => item.kind === line.kind && item.status === "active")
            .map(item => ({ value: item.id, label: item.name, disabled: false }));
          if (original && !options.some(item => item.value === original.componentId)) {
            options.unshift({ value: original.componentId, label: original.name, disabled: true });
          }
          const noGrades = "Chưa có ngạch bậc cho vị trí này";
          return <div className={css.line} role="group" aria-label={`Khoản ${i + 1}`} key={line.key}>
            <div className={css.pick}>
              <span className={css.label}>Lương và phụ cấp <em>*</em></span>
              <FormSelect floating ariaLabel="Lương và phụ cấp" value={line.kind} menuLabel="Lương và phụ cấp"
                required disabled={locked} placeholder="Lương" options={kinds}
                onValueChange={nextKind => {
                  if (nextKind !== line.kind) edit(line, { kind: nextKind as SalaryComponentKind, componentId: "", amount: "" });
                }}/>
              <FormSelect floating registeredOnly ariaLabel={gradeLine ? "Lương ngạch, chọn hình thức" : "Chọn hình thức"}
                key={gradeLine ? "grade:" + positionId : line.kind} creatable={options.length > 6}
                required disabled={locked} placeholder={gradeLine ? noGrades : "Chọn hình thức"} value={line.componentId}
                menuLabel="Chọn hình thức" options={options.length ? options.map(option =>
                  gradeLine && original && option.value === original.componentId ? { ...option, triggerLabel: noGrades } : option
                ) : [{ label: "Không tìm thấy kết quả nào", disabled: true }]}
                onValueChange={componentId => edit(line, { componentId })}/>
            </div>
            <label className={`${form.field} ${css.amount}`}>
              <span className={css.label}>Số tiền</span>
              <FormInput aria-label="Số tiền" inputMode="numeric" placeholder="Nhập lương"
                value={amountText(line.amount)} disabled={locked}
                onChange={event => {
                  const amount = event.target.value.replace(/[.,\s]/g, "");
                  if (/^\d*$/.test(amount)) edit(line, { amount: amount.replace(/^0+(?=\d)/, "") });
                }}/>
            </label>
            {!locked && <IconButton className={css.remove} label={`Xóa khoản ${i + 1}`}
              onClick={() => update({ lines: group.lines.filter(item => item.key !== line.key) })}><X size={15}/></IconButton>}
          </div>;
        })}
        {!locked && <IconButton className={form.plus} label="Thêm khoản lương hoặc phụ cấp"
          onClick={() => update({ lines: [...group.lines, newSalaryLine(key())] })}><Plus size={16}/></IconButton>}
      </fieldset>;
    })}
    {canManage && <IconButton className={form.plus} label="Thêm nhóm lương và phụ cấp"
      onClick={() => onChange([...groups, newSalaryPeriod(key())])}><Plus size={16}/></IconButton>}
  </div>;
}
