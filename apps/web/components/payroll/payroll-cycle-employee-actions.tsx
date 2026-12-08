"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { ModalDialog } from "@/components/ui/primitives";
import type { PayrollCycleItems } from "@/lib/payroll-cycle";
import type { PayrollColumn, PayrollSegment } from "@/lib/payroll-template";
import { recalculatePayrollRow } from "@/lib/payroll-template-actions";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import { PayrollCycleInputDialog } from "./payroll-cycle-calculation";
import { PayrollRowMenu, usePayrollRowMenu } from "./payroll-row-menu";
import styles from "./payroll-detail.module.css";

export function PayrollCycleEmployeeActions({ cycleId, employeeId, name, columns, outputs, saved, revision, children, automatic = false }: {
  automatic?: boolean; cycleId: string; employeeId: string; name: string; columns: PayrollColumn[];
  outputs: NonNullable<PayrollCycleItems["calculationOutputs"]>; saved: PayrollSegment[]; revision: string; children: ReactNode;
}) {
  const router = useRouter();
  const menu = usePayrollRowMenu<string>();
  const dialog = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const [inputOpen, setInputOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);

  useEffect(() => {
    if (verification) dialog.current?.showModal();
  }, [verification]);

  async function calculate() {
    if (inFlight.current) return;
    menu.close();
    menu.anchor.current?.focus({ preventScroll: true });
    inFlight.current = true;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const result = await recalculatePayrollRow(cycleId, employeeId, revision);
      if (result.ok) {
        setNotice("Đã tính toán lại.");
        router.refresh();
      } else {
        setError(result.error);
        setVerification(result.verification ?? null);
      }
    } catch {
      setError("Không thể tính toán lại. Hãy thử lại.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <th scope="row" onContextMenu={(event) => { if (!busy) menu.open(event, employeeId, true); }}>
    {children}
    <PayrollRowMenu controller={menu} label={`Thao tác cho ${name}`}>
      <button type="button" onClick={() => void calculate()}>Tính toán lại</button>
      <button type="button" onClick={() => {
        menu.close();
        setInputOpen(true);
      }}>Sửa số liệu</button>
    </PayrollRowMenu>
    {(busy || notice) && <span className={styles.rowNotice} role="status">{busy ? "Đang tính toán lại…" : notice}</span>}
    {error && <span className={styles.sheetError} role="alert">{error}</span>}
    {inputOpen && <PayrollCycleInputDialog automatic={automatic} cycleId={cycleId} employeeId={employeeId} name={name} columns={columns}
      outputs={outputs} saved={saved} revision={revision} onClose={() => {
        setInputOpen(false);
        menu.anchor.current?.focus({ preventScroll: true });
      }} />}
    {verification && <ModalDialog ref={dialog} title="Xác thực để tính toán lại"
      onCloseRequest={() => dialog.current?.close()} onClose={() => setVerification(null)}>
      <div className={styles.mutationBody}>
        <TwoFactorPanel mode="login" status={verification} onDone={() => {
          dialog.current?.close();
          setError("");
          setNotice("Đã xác thực. Hãy chọn Tính toán lại.");
          router.refresh();
        }} />
      </div>
    </ModalDialog>}
  </th>;
}
