"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormMonthPicker } from "@/components/ui/form-month-picker";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { Button, ModalDialog, ToolbarActions } from "@/components/ui/primitives";
import { CaretDown } from "@/lib/icons";
import { payrollCyclePath, type PayrollCycleScopeOptions } from "@/lib/payroll-cycle";
import type { PayrollTemplateSummary, PayrollTemplateDefaults } from "@/lib/payroll-template";
import { createPayrollCycleAction, getPayrollCycleScopeOptions } from "@/lib/payroll-template-actions";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-template-preview.module.css";

function ScopePicker({ label, options, selection, onChange }: {
  label: string; options: { id: string; name: string }[]; selection: string[]; onChange: (ids: string[]) => void;
}) {
  return (
    <details className={styles.scopePicker}>
      <summary><span>{label}</span><span>{selection.length ? `${selection.length} đã chọn` : "Tất cả"} <CaretDown size={14} aria-hidden="true" /></span></summary>
      <div className={styles.scopeOptions}>
        <FormCheckbox label="Tất cả" checked={!selection.length} onChange={() => onChange([])} />
        {[...options, ...selection.filter(id => !options.some(option => option.id === id)).map(id => ({ id, name: `Không còn khả dụng (${id})` }))].map(({ id, name }) => <FormCheckbox key={id} label={name} checked={selection.includes(id)}
          onChange={(event) => onChange(event.target.checked ? [...selection, id] : selection.filter((selected) => selected !== id))} />)}
      </div>
    </details>
  );
}

export function PayrollCycleCreate({
  template, currentYear, onClose
}: { template: Pick<PayrollTemplateSummary, "id" | "name" | "currentVersion" | "configuration"> & { snapshot?: { configuration?: PayrollTemplateDefaults | null } }; currentYear: number; onClose: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [month, setMonth] = useState("");
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [options, setOptions] = useState<PayrollCycleScopeOptions | null>(null);
  const [optionAttempt, setOptionAttempt] = useState(0);
  const defaults = template.snapshot?.configuration ?? template.configuration;
  const [departments, setDepartments] = useState<string[]>(defaults?.departmentIds ?? []);
  const [positions, setPositions] = useState<string[]>(defaults?.positionIds ?? []);
  const [source, setSource] = useState<"manual" | "attendance">(defaults?.source ?? "manual");

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    let active = true;
    void getPayrollCycleScopeOptions().then((result) => {
      if (!active) return;
      if (result.ok) setOptions(result.data);
      else {
        setError(result.error);
        setVerification(result.verification ?? null);
      }
    }).catch(() => {
      if (active) setError("Không tải được phòng ban và vị trí.");
    });
    return () => { active = false; };
  }, [optionAttempt]);

  function close() {
    if (!busy) dialog.current?.close();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || verification || !options) return;
    const [number, year] = month.split("/");
    if (!/^(0[1-9]|1[0-2])\/(20\d{2}|2100)$/.test(month)) {
      setError("Hãy chọn tháng tạo bảng lương theo định dạng mm/yyyy.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await createPayrollCycleAction({
        templateId: template.id, templateVersion: template.currentVersion, month: `${year}-${number}`,
        ...(source === "attendance" && { departmentIds: departments, positionIds: positions }), source
      });
      if (!result.ok) {
        setError(result.error);
        setVerification(result.verification ?? null);
        return;
      }
      dialog.current?.close();
      router.push(payrollCyclePath);
    } catch {
      setError("Không tạo được kỳ lương. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
      <ModalDialog className={styles.cycleDialog} ref={dialog} title="Tạo bảng lương" onCloseRequest={close}
        onClose={onClose} onCancel={(event) => { if (busy) event.preventDefault(); }}>
        <div className={styles.confirmation}>
          {verification ? (
            <TwoFactorPanel mode="login" status={verification} onDone={() => {
              setVerification(null);
              setError("");
              if (!options) setOptionAttempt((value) => value + 1);
            }} />
          ) : (
            <form className={styles.cycleForm} onSubmit={submit}>
              <FormMonthPicker label="Chọn tháng tạo bảng lương" value={month} currentYear={currentYear} disabled={busy} onChange={setMonth} />
              <details open={!defaults} className={styles.scopePicker}>
                <summary>Phạm vi và nguồn nhân sự</summary>
              <FormSelect ariaLabel="Danh sách nhân sự lấy từ" menuLabel="Nguồn nhân sự" placeholder="Danh sách nhân sự lấy từ"
                value={source} disabled={busy} floating options={[{ value: "manual", label: "Cập nhật thủ công" }, { value: "attendance", label: "Bảng chấm công đã chốt" }]}
                onValueChange={(value) => setSource(value === "attendance" ? "attendance" : "manual")} />
              {source === "attendance" && (options ? (
                <fieldset className={styles.scopeFields} disabled={busy}>
                  <ScopePicker label="Phòng ban áp dụng" options={options.departments} selection={departments} onChange={setDepartments} />
                  <ScopePicker label="Vị trí áp dụng" options={options.positions} selection={positions} onChange={setPositions} />
                </fieldset>
              ) : error ? <Button onClick={() => { setError(""); setOptionAttempt((value) => value + 1); }}>Thử tải lại</Button> : <p role="status">Đang tải phạm vi áp dụng…</p>)}
              </details>
              <ToolbarActions>
                <Button disabled={busy} onClick={close}>HỦY BỎ</Button>
                <Button variant="primary" type="submit" isLoading={busy} disabled={!options}>CẬP NHẬT</Button>
              </ToolbarActions>
            </form>
          )}
          {error && <p className={styles.error} role="alert">{error}</p>}
        </div>
      </ModalDialog>
  );
}
