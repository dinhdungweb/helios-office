"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormDatePicker } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import { changeEmployeeTermination } from "@/lib/employee-lifecycle-actions";
import type { EmployeeTerminationView } from "@/lib/employee-lifecycle-api";
import { formatDate } from "@/lib/request-format";

type Action = "schedule" | "cancel" | "lock";

export function EmployeeTerminationPanel({ employeeId, canLock, termination }: {
  employeeId: string;
  canLock: boolean;
  termination: EmployeeTerminationView | null;
}) {
  const router = useRouter();
  const scheduleDialogRef = useRef<HTMLDialogElement>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (action !== "schedule") return;
    const dialog = scheduleDialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, [action]);

  function closeForm() {
    if (isPending) return;
    setError(null);
    setAction(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action) return;
    const form = new FormData(event.currentTarget);
    const reason = String(form.get("reason") ?? "").trim();
    const lastWorkingDate = String(form.get("lastWorkingDate") ?? "");
    if (action === "schedule" && !lastWorkingDate) {
      setError("Hãy chọn ngày làm việc cuối.");
      return;
    }
    const payload = action === "schedule"
      ? { kind: action, lastWorkingDate, reason, handover: String(form.get("handover") ?? "").trim() }
      : action === "cancel" ? { kind: action, reason } : { kind: action };

    setError(null);
    startTransition(async () => {
      const result = await changeEmployeeTermination(employeeId, payload);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setAction(null);
      router.refresh();
    });
  }

  return (
    <section className="employee-profile-panel employee-termination-panel" aria-labelledby="termination-heading">
      <header className="employee-profile-panel-header">
        <h2 id="termination-heading">Nghỉ việc</h2>
        {termination ? (
          <span>{termination.completedAt ? "Đã nghỉ việc" : termination.accountLockedAt ? "Đã khóa tài khoản" : "Đã lên lịch"}</span>
        ) : <button className="secondary-button" type="button" aria-haspopup="dialog" onClick={() => setAction("schedule")}>Cho nghỉ việc</button>}
      </header>
      {termination ? (
        <div className="employee-termination-content">
          <dl className="employee-termination-summary">
            <div><dt>Ngày làm việc cuối</dt><dd>{formatDate(termination.lastWorkingDate)}</dd></div>
            <div><dt>Lý do</dt><dd>{termination.reason}</dd></div>
            {termination.handover ? <div><dt>Bàn giao</dt><dd>{termination.handover}</dd></div> : null}
          </dl>
          <div className="employee-profile-panel-actions">
            {termination.requestId ? (
              <a className="secondary-button" href={`/user/requests/detail?id=${encodeURIComponent(termination.requestId)}`}>Mở đơn thôi việc</a>
            ) : null}
            {!action && termination.canCancel ? <button className="secondary-button" type="button" onClick={() => setAction("cancel")}>Hủy lịch nghỉ việc</button> : null}
            {!action && canLock && termination.canLockNow ? <button className="secondary-button" type="button" onClick={() => setAction("lock")}>Khóa tài khoản ngay</button> : null}
          </div>
        </div>
      ) : null}
      {action === "schedule" ? (
        <ModalDialog
          className="employee-termination-dialog"
          ref={scheduleDialogRef}
          title="Cho nghỉ việc"
          onCloseRequest={closeForm}
          onKeyDown={(event) => {
            if (event.key === "Escape" && event.currentTarget.querySelector(".form-date-button[aria-expanded='true']")) {
              event.preventDefault();
            }
          }}
          onCancel={(event) => {
            event.preventDefault();
            closeForm();
          }}
        >
          <form className="account-dialog-form" onSubmit={submit}>
            <div className="account-dialog-field">
              <span>Ngày làm việc cuối</span>
              <FormDatePicker name="lastWorkingDate" placeholder="Chọn ngày làm việc cuối" required />
            </div>
            <label className="account-dialog-field">
              <span>Lý do nghỉ việc</span>
              <textarea name="reason" required maxLength={2000} rows={2} />
            </label>
            <label className="account-dialog-field">
              <span>Bàn giao</span>
              <textarea name="handover" maxLength={2000} rows={2} />
            </label>
            <p className="password-dialog-target">Tài khoản sẽ khóa vào 00:00 giờ Việt Nam ngày sau ngày làm việc cuối.</p>
            {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
            <footer className="account-dialog-actions">
              <button className="secondary-button" type="button" disabled={isPending} onClick={closeForm}>Đóng</button>
              <button className="primary-button" type="submit" disabled={isPending}>Xác nhận lịch nghỉ việc</button>
            </footer>
          </form>
        </ModalDialog>
      ) : action ? (
        <form className="employee-termination-form" onSubmit={submit} key={action}>
          {action === "cancel"
            ? <label>Lý do hủy <textarea className="leave-control" name="reason" required maxLength={2000} rows={2} /></label>
            : <p>Khóa ngay sẽ chặn đăng nhập và thu hồi các phiên hiện tại.</p>}
          {error ? <p className="request-action-error" role="alert">{error}</p> : null}
          <div className="employee-profile-panel-actions">
            <button className="primary-button" type="submit" disabled={isPending}>
              {action === "cancel" ? "Xác nhận hủy lịch" : "Xác nhận khóa ngay"}
            </button>
            <button className="secondary-button" type="button" disabled={isPending} onClick={closeForm}>Đóng</button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
