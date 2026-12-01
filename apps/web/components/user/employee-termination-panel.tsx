"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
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
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action) return;
    const form = new FormData(event.currentTarget);
    const reason = String(form.get("reason") ?? "").trim();
    const payload = action === "schedule"
      ? { kind: action, lastWorkingDate: String(form.get("lastWorkingDate") ?? ""), reason, handover: String(form.get("handover") ?? "").trim() }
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
        ) : !action ? <button className="secondary-button" type="button" onClick={() => setAction("schedule")}>Cho nghỉ việc</button> : null}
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
      {action ? (
        <form className="employee-termination-form" onSubmit={submit} key={action}>
          {action === "schedule" ? (
            <>
              <label>Ngày làm việc cuối <input className="leave-control" type="date" name="lastWorkingDate" required /></label>
              <label>Bàn giao <textarea className="leave-control" name="handover" maxLength={2000} rows={2} /></label>
              <p>Tài khoản sẽ khóa vào 00:00 giờ Việt Nam ngày sau ngày làm việc cuối.</p>
            </>
          ) : null}
          {action !== "lock"
            ? <label>{action === "cancel" ? "Lý do hủy" : "Lý do nghỉ việc"} <textarea className="leave-control" name="reason" required maxLength={2000} rows={2} /></label>
            : <p>Khóa ngay sẽ chặn đăng nhập và thu hồi các phiên hiện tại.</p>}
          {error ? <p className="request-action-error" role="alert">{error}</p> : null}
          <div className="employee-profile-panel-actions">
            <button className="primary-button" type="submit" disabled={isPending}>
              {action === "schedule" ? "Xác nhận lịch nghỉ việc" : action === "cancel" ? "Xác nhận hủy lịch" : "Xác nhận khóa ngay"}
            </button>
            <button className="secondary-button" type="button" disabled={isPending} onClick={() => { setError(null); setAction(null); }}>Đóng</button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
