"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormInput, ModalDialog } from "@/components/ui/primitives";
import { formatPayrollAmount } from "@/lib/payroll-cycle";
import type { PayrollColumn, PayrollSegment } from "@/lib/payroll-template";
import { saveCycleCalculation } from "@/lib/payroll-template-actions";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-detail.module.css";

type Props = {
  cycleId: string;
  employeeId: string;
  name: string;
  column: PayrollColumn;
  outputs: { netKey: string; grossKey: string | null };
  revision: string;
  input: PayrollSegment;
  total: string;
};

export function PayrollCycleInlineColumn({ cycleId, employeeId, name, column, outputs, revision, input, total: value }: Props) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef(false);
  const [focused, setFocused] = useState(false);
  const [edit, setEdit] = useState<{ value: string; original: string; revision: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);
  const text = column.inputType === "text";
  const formula = column.source === "formula";
  const manual = Object.hasOwn(input.formulaOverrides ?? {}, column.key);
  const label = `${column.label}, ${name}`;

  useEffect(() => {
    if (verification) dialog.current?.showModal();
  }, [verification]);

  async function save() {
    setFocused(false);
    setEdit(null);
    if (!edit || cancel.current || busy) return;
    const raw = edit.value.trim();
    const next = text ? raw : raw.replace(",", ".");
    const entered = formula || Boolean(input.importedValues[column.key]?.trim());
    if ((next === edit.original && entered) || (!next && !entered) || (formula && !next && !manual)) return;
    if (edit.revision !== revision) {
      setError("Dòng lương vừa thay đổi. Hãy nhập lại.");
      return;
    }
    let updated = { ...input };
    if (formula) {
      const formulaOverrides = { ...input.formulaOverrides };
      if (next) formulaOverrides[column.key] = next;
      else delete formulaOverrides[column.key];
      updated = { ...input, formulaOverrides };
    } else {
      updated = { ...input, importedValues: { ...input.importedValues, [column.key]: next } };
    }
    setBusy(true);
    try {
      const result = await saveCycleCalculation(cycleId,
        { employeeId, netKey: outputs.netKey, grossKey: outputs.grossKey ?? undefined, segments: [updated] }, revision);
      if (result.ok) router.refresh();
      else {
        setError(result.error);
        setVerification(result.verification ?? null);
      }
    } catch {
      setError("Không lưu được ô lương. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return <td className={styles.payrollValueCell}>
    <FormInput className={`${styles.payrollCell} ${styles.sheetInput}`} aria-label={label}
      aria-invalid={Boolean(error)} data-text={text || undefined} title={manual ? "Giá trị nhập tay. Xóa ô để dùng lại công thức." : undefined}
      inputMode={text ? "text" : "decimal"} maxLength={120} disabled={busy}
      value={edit?.value ?? (focused || text ? value : formatPayrollAmount(value))}
      onFocus={() => {
        cancel.current = false;
        setError("");
        setFocused(true);
      }}
      onChange={(event) => {
        const next = event.target.value;
        setEdit((current) => current ? { ...current, value: next } : { value: next, original: value, revision });
      }}
      onBlur={() => void save()}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        cancel.current = event.key === "Escape";
        event.currentTarget.blur();
      }} />
    {error && <span className={styles.sheetError} role="alert">{error}</span>}
    {verification && <ModalDialog ref={dialog} title="Xác thực để sửa bảng lương"
      onCloseRequest={() => dialog.current?.close()} onClose={() => setVerification(null)}>
      <div className={styles.mutationBody}>
        <TwoFactorPanel mode="login" status={verification} onDone={() => { setError("Đã xác thực. Hãy nhập lại giá trị."); dialog.current?.close(); }} />
      </div>
    </ModalDialog>}
  </td>;
}
