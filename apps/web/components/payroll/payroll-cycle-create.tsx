"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormSelect } from "@/components/ui/form-controls";
import { Button, FormField, FormInput, ModalDialog, ToolbarActions } from "@/components/ui/primitives";
import { payrollCyclePath } from "@/lib/payroll-cycle";
import type { PayrollTemplateSummary } from "@/lib/payroll-template";
import { createPayrollCycleAction } from "@/lib/payroll-template-actions";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-template-preview.module.css";

const monthOptions = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1).padStart(2, "0"), label: `Tháng ${index + 1}`
}));

export function PayrollCycleCreate({
  template, currentYear
}: { template: Pick<PayrollTemplateSummary, "id" | "name" | "currentVersion">; currentYear: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [month, setMonth] = useState("");
  const [year, setYear] = useState(currentYear);
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);
  const [busy, setBusy] = useState(false);

  function close() {
    if (!busy) dialog.current?.close();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || verification) return;
    if (!month) {
      setError("Hãy chọn tháng tạo kỳ lương.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await createPayrollCycleAction({
        templateId: template.id, templateVersion: template.currentVersion, month: `${year}-${month}`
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
    <>
      <Button onClick={() => dialog.current?.showModal()} aria-label={`Tạo kỳ lương từ ${template.name}`}>Tạo kỳ lương</Button>
      <ModalDialog className={styles.cycleDialog} ref={dialog} title="Tạo kỳ lương" onCloseRequest={close}
        onCancel={(event) => { if (busy) event.preventDefault(); }}>
        <div className={styles.confirmation}>
          <p>{template.name} · Phiên bản {template.currentVersion}</p>
          {verification ? (
            <TwoFactorPanel mode="login" status={verification} onDone={() => { setVerification(null); setError(""); }} />
          ) : (
            <form className={styles.cycleForm} onSubmit={submit}>
              <div className={styles.cyclePeriod}>
                <div className="form-field">
                  <span>Tháng</span>
                  <FormSelect ariaLabel="Tháng tạo kỳ lương" menuLabel="Tháng" placeholder="Chọn tháng" options={monthOptions}
                    defaultValue={month} disabled={busy} onValueChange={setMonth} floating required />
                </div>
                <FormField label="Năm">
                  <FormInput type="number" required min={2000} max={2100} disabled={busy} value={year} onChange={(event) => setYear(event.target.value)} />
                </FormField>
              </div>
              <ToolbarActions>
                <Button disabled={busy} onClick={close}>Hủy</Button>
                <Button variant="primary" type="submit" isLoading={busy}>Tạo kỳ lương</Button>
              </ToolbarActions>
            </form>
          )}
          {error && <p className={styles.error} role="alert">{error}</p>}
        </div>
      </ModalDialog>
    </>
  );
}
