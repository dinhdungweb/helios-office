"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormMonthPicker } from "@/components/ui/form-month-picker";
import { Button, ModalDialog, ToolbarActions } from "@/components/ui/primitives";
import { payrollCycleDetailUrl, payrollCyclePath } from "@/lib/payroll-cycle";
import type { PayrollTemplateSummary, PayrollTemplateDefaults } from "@/lib/payroll-template";
import { createPayrollCycleAction } from "@/lib/payroll-template-actions";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import { PayrollNotice } from "./payroll-form-parts";
import styles from "./payroll-template-preview.module.css";

export function PayrollCycleCreate({
  template, currentYear, onClose
}: { template: Pick<PayrollTemplateSummary, "id" | "name" | "currentVersion" | "configuration"> & { snapshot?: { configuration?: PayrollTemplateDefaults | null } }; currentYear: number; onClose: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [month, setMonth] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function close() {
    if (!busy) dialog.current?.close();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || verification) return;
    const [number, year] = month.split("/");
    if (!/^(0[1-9]|1[0-2])\/(20\d{2}|2100)$/.test(month)) {
      setNotice(month ? "Tháng tạo bảng lương không đúng định dạng mm/yyyy" : "Tháng tạo bảng lương chưa nhập");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await createPayrollCycleAction({
        templateId: template.id, templateVersion: template.currentVersion, month: `${year}-${number}`
      });
      if (!result.ok) {
        setError(result.error);
        setVerification(result.verification ?? null);
        return;
      }
      dialog.current?.close();
      // 1Office opens the payroll that was just created.
      router.push(payrollCycleDetailUrl(payrollCyclePath, result.data.id));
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
            }} />
          ) : (
            <form className={styles.cycleForm} onSubmit={submit}>
              <FormMonthPicker label="Chọn tháng tạo bảng lương" value={month} currentYear={currentYear} disabled={busy} onChange={setMonth} />
              <ToolbarActions>
                <Button disabled={busy} onClick={close}>HỦY BỎ</Button>
                <Button variant="primary" type="submit" isLoading={busy}>CẬP NHẬT</Button>
              </ToolbarActions>
            </form>
          )}
          {error && <p className={styles.error} role="alert">{error}</p>}
          {notice && <PayrollNotice messages={[notice]} onClose={() => setNotice("")} />}
        </div>
      </ModalDialog>
  );
}
