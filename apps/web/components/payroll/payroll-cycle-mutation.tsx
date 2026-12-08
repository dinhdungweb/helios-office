"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { Button, FormField, FormInput, ModalDialog, ToolbarActions } from "@/components/ui/primitives";
import type { PayrollCycleListUrl } from "@/lib/payroll-cycle";
import { changePayrollCycleApproval, deletePayrollCycle, mutatePayrollCycleAction, recalculatePayrollCycle } from "@/lib/payroll-template-actions";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-detail.module.css";

type Change =
  | { operation: "edit"; id: string; name: string; net: string }
  | { operation: "enter"; id: string; name: string; employeeId: string }
  | { operation: "remove"; id: string; employeeIds: string[] }
  | { operation: "recalculate"; id: string; name: string }
  | { operation: "delete"; id: string; name: string; returnTo: PayrollCycleListUrl }
  | { operation: "lock" | "unlock" | "submit" | "publish" | "send-payslips"; id: string; name: string };

const titles = { edit: "Sửa thực lĩnh", enter: "Nhập thực lĩnh", lock: "Chốt bảng lương",
  unlock: "Bỏ chốt bảng lương", remove: "Xóa khỏi bảng lương", recalculate: "Xác nhận", delete: "Xác nhận",
  submit: "Trình duyệt bảng lương", publish: "Công bố phiếu lương", "send-payslips": "Gửi phiếu lương" };

export function PayrollCycleMutationAction({ change, children, className, onSaved }: {
  change: Change; children: ReactNode; className?: string; onSaved?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const title = titles[change.operation];
  return <>
    <button type="button" className={className} aria-label={title} title={title} onClick={() => setOpen(true)}>{children}</button>
    {open && <PayrollCycleMutation change={change} onClose={() => setOpen(false)} onSaved={onSaved} />}
  </>;
}

export function PayrollCycleMutation({ change, onClose, onSaved }: { change: Change; onClose: () => void; onSaved?: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsReason, setNeedsReason] = useState(false);
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);
  const modal = titles[change.operation];

  useEffect(() => { dialog.current?.showModal(); }, []);

  function close() {
    if (!busy) dialog.current?.close();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || verification) return;
    const form = new FormData(event.currentTarget);
    const value = String(form.get("value") ?? "").trim();
    const net = value.replace(",", ".");
    const command = change.operation === "remove" ? { employeeIds: change.employeeIds } :
      change.operation === "edit" ? { net } :
      change.operation === "enter" ? { net, employeeId: change.employeeId } : { lock: change.operation === "lock", reason: String(form.get("reason") ?? "").trim() };
    if (typeof command.net === "string" && !/^-?\d{1,15}(\.\d{1,4})?$/.test(command.net)) {
      setError("Nhập số tiền với tối đa 4 chữ số thập phân, không có dấu phân cách hàng nghìn.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = change.operation === "recalculate"
        ? await recalculatePayrollCycle(change.id)
        : change.operation === "delete" ? await deletePayrollCycle(change.id)
        : change.operation === "submit" || change.operation === "publish" || change.operation === "send-payslips" ? await changePayrollCycleApproval(change.id, change.operation)
          : await mutatePayrollCycleAction(change.id, command);
      if (!result.ok) {
        setError(result.error);
        setNeedsReason(change.operation === "lock" && "code" in result && result.code === "payroll_lock_warning");
        setVerification(result.verification ?? null);
        return;
      }
      dialog.current?.close();
      onSaved?.();
      if (change.operation === "delete") router.replace(change.returnTo);
      else router.refresh();
    } catch {
      setError("Không lưu được thay đổi. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return <ModalDialog className={styles.mutationDialog} ref={dialog} title={modal} onCloseRequest={close}
    onClose={onClose} onCancel={(event) => { if (busy) event.preventDefault(); }}>
    <form className={styles.mutationForm} onSubmit={submit} hidden={Boolean(verification)}>
      {change.operation === "edit" || change.operation === "enter" ? <FormField label={`Thực lĩnh của ${change.name}`}>
        <FormInput name="value" defaultValue={change.operation === "edit" ? change.net.replace(".", ",") : ""}
          inputMode="decimal" required maxLength={21} disabled={busy} />
      </FormField> : change.operation === "remove" ? <p>
        Xóa {change.employeeIds.length} nhân sự đã chọn và các dòng lương tương ứng khỏi kỳ này?
      </p> : change.operation === "recalculate" ? <p>
        Bạn có chắc thực hiện tác vụ này?
      </p> : change.operation === "delete" ? <p>
        Bạn có chắc muốn xóa “{change.name}”?
      </p> : change.operation === "submit" ? <p>
        Gửi “{change.name}” theo quy trình duyệt bảng lương đang hoạt động?
      </p> : change.operation === "publish" ? <p>
        Công bố “{change.name}” để nhân viên xem phiếu của mình nếu kỳ đang bật hiển thị phiếu lương?
      </p> : change.operation === "send-payslips" ? <p>Gửi thông báo phiếu lương của kỳ “{change.name}” đến nhân viên?</p> : <p>{change.operation === "lock"
        ? `Chốt “${change.name}” để khóa chỉnh sửa các dòng lương?`
        : `Mở lại “${change.name}” để chỉnh sửa các dòng lương?`}</p>}
      {error && <p className={styles.actionError} role="alert">{error}</p>}
      {needsReason && <FormField label="Lý do tiếp tục chốt">
        <FormInput name="reason" required maxLength={500} disabled={busy} />
      </FormField>}
      <ToolbarActions>
        <Button onClick={close} disabled={busy}>{change.operation === "recalculate" ? "HỦY BỎ" : "Hủy bỏ"}</Button>
        <Button type="submit" variant="primary" isLoading={busy}>
          {change.operation === "lock" ? "Chốt" : change.operation === "unlock" ? "Bỏ chốt" :
            change.operation === "submit" ? "Trình duyệt" : change.operation === "publish" ? "Công bố" : change.operation === "send-payslips" ? "Gửi" :
            change.operation === "remove" ? "Xóa" :
              change.operation === "recalculate" ? "ĐỒNG Ý" : change.operation === "delete" ? "Đồng ý" : "Cập nhật"}
        </Button>
      </ToolbarActions>
    </form>
    {verification && <div className={styles.mutationBody}>
      <TwoFactorPanel mode="login" status={verification} onDone={() => { setVerification(null); setError(""); }} />
    </div>}
  </ModalDialog>;
}
