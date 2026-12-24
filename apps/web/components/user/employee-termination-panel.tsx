"use client";

import { useState, useTransition, type FormEvent } from "react";
import { changeEmployeeTermination } from "@/lib/employee-lifecycle-actions";
import type { EmployeeTerminationView } from "@/lib/employee-lifecycle-api";
import { formatDate } from "@/lib/request-format";

import css from "./employee-employment-status.module.css";

type Action = "cancel" | "lock";

export function EmployeeTerminationPanel({
  employeeId,
  canLock,
  termination,
  linkedEvent,
  version,
  onSaved,
  onClose,
}: {
  employeeId: string;
  canLock: boolean;
  termination: EmployeeTerminationView;
  linkedEvent?: string;
  version: number;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
    const payload = action === "cancel" ? { kind: action, reason, linkedEvent, version } : { kind: action };
    setError(null);
    startTransition(async () => {
      const result = await changeEmployeeTermination(employeeId, payload);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setAction(null);
      onSaved();
    });
  }

  return (
    <section className={css.fields} aria-label="Lịch nghỉ việc">
      <strong>
        {termination.completedAt
          ? "Đã nghỉ việc"
          : termination.accountLockedAt
            ? "Đã khóa tài khoản"
            : "Đã lên lịch nghỉ việc"}
      </strong>
      <div>
        <dl className={css.summary}>
          <div>
            <dt>Ngày làm việc cuối</dt>
            <dd>{formatDate(termination.lastWorkingDate)}</dd>
          </div>
          <div>
            <dt>Lý do</dt>
            <dd>{termination.reason}</dd>
          </div>
          {termination.handover ? (
            <div>
              <dt>Bàn giao</dt>
              <dd>{termination.handover}</dd>
            </div>
          ) : null}
        </dl>
        <div className={css.controls}>
          {termination.requestId ? (
            <a
              className="secondary-button"
              href={`/user/requests/detail?id=${encodeURIComponent(termination.requestId)}`}
            >
              Mở đơn thôi việc
            </a>
          ) : null}
          {!action && termination.canCancel ? (
            <button className="secondary-button" type="button" onClick={() => setAction("cancel")}>
              Hủy lịch nghỉ việc
            </button>
          ) : null}
          {!action && canLock && termination.canLockNow ? (
            <button className="secondary-button" type="button" onClick={() => setAction("lock")}>
              Khóa tài khoản ngay
            </button>
          ) : null}
        </div>
      </div>
      {action ? (
        <form className={css.controls} onSubmit={submit} key={action}>
          {action === "cancel" ? (
            <label>
              Lý do hủy <textarea className="leave-control" name="reason" required maxLength={2000} rows={2} />
            </label>
          ) : (
            <p>Khóa ngay sẽ chặn đăng nhập và thu hồi các phiên hiện tại.</p>
          )}
          {error ? (
            <p className="request-action-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className={css.controls}>
            <button className="primary-button" type="submit" disabled={isPending}>
              {action === "cancel" ? "Xác nhận hủy lịch" : "Xác nhận khóa ngay"}
            </button>
            <button className="secondary-button" type="button" disabled={isPending} onClick={closeForm}>
              Đóng
            </button>
          </div>
        </form>
      ) : (
        <div className={css.controls}>
          <button type="button" className="secondary-button" onClick={onClose}>
            Đóng
          </button>
        </div>
      )}
    </section>
  );
}
