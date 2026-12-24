"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { CaretRight, UserStatus } from "@/lib/icons";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { FormField, ModalDialog } from "@/components/ui/primitives";
import { TemplateFilterDate } from "@/components/attendance/template-filter-date";
import { templateDateInputIso, templateDateInputLabel } from "@/lib/attendance-template-date-input";
import {
  loadEmploymentDialog,
  saveEmploymentStatusAction,
  type EmploymentStatusData,
} from "@/lib/employee-employment-actions";
import css from "./employee-employment-status.module.css";
import { EmployeeTerminationPanel } from "./employee-termination-panel";
import type { EmployeeTerminationView } from "@/lib/employee-lifecycle-api";
type DialogData = EmploymentStatusData & { termination: EmployeeTerminationView | null };
function EmploymentStatusDialog({
  id,
  data,
  onClose,
  onSaved,
  canLock,
}: {
  id: string;
  data: DialogData;
  canLock: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    [status, setStatus] = useState(data.current.status),
    [from, setFrom] = useState(
      data.current.startsOn ??
        new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Ho_Chi_Minh",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date()),
    ),
    [to, setTo] = useState(data.current.leaveTo ?? ""),
    [reason, setReason] = useState(data.current.reasonId ?? ""),
    [handover, setHandover] = useState(
      data.events.find((row) => !row.cancelledAt && row.status === data.current.status)?.handoverStatus ?? "",
    ),
    [block, setBlock] = useState(false),
    [error, setError] = useState(""),
    [saving, startSaving] = useTransition();
  const [reasonText, setReasonText] = useState(""),
    [handoverNote, setHandoverNote] = useState("");
  const hasReasons = data.reasons.some((row) => row.active);
  const existing = data.termination;
  const pending = existing && !existing.completedAt;
  const temporary = data.statuses.find((option) => option.value === status)?.temporary ?? false,
    stop = status === "STOP_WORKING",
    canCloseAccount =
      !stop && !data.accountClosed && status !== data.current.status && status !== "WORKING" && status !== "WAITTING";
  useEffect(() => {
    const element = ref.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const firstDay = templateDateInputIso(from);
  const lastDay = firstDay
    ? templateDateInputLabel(new Date(Date.parse(firstDay) - 86400000).toISOString().slice(0, 10))
    : null;
  const alreadyStopped = stop && data.current.status === "STOP_WORKING";
  const close = () => {
    if (!saving) onClose();
  };
  return createPortal(
    <ModalDialog
      ref={ref}
      title="Trạng thái"
      className={css.dialog}
      onCloseRequest={close}
      onKeyDownCapture={(event) => {
        if (event.key === "Escape" && ref.current?.querySelector('[role="listbox"],[role="dialog"]'))
          event.preventDefault();
      }}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      {pending ? (
        <EmployeeTerminationPanel
          employeeId={id}
          canLock={canLock}
          termination={existing}
          linkedEvent={data.events.find(row=>!row.cancelledAt && row.id==="termination:"+existing.id)?.id}
          version={data.version}
          onClose={close}
          onSaved={onSaved}
        />
      ) : (
        <form
          aria-label="Cập nhật trạng thái nhân sự"
          onSubmit={(event) => {
            event.preventDefault();
            if (saving || alreadyStopped) return;
            if (stop && !(hasReasons ? reason : reasonText.trim())) {
              setError("Hãy chọn hoặc nhập lý do nghỉ việc.");
              return;
            }
            const startsOn = templateDateInputIso(from),
              endsOn = temporary && to ? templateDateInputIso(to) : null;
            if (!startsOn || (temporary && to && (!endsOn || endsOn < startsOn))) {
              setError("Nhập khoảng ngày trạng thái hợp lệ.");
              return;
            }
            setError("");
            startSaving(async () => {
              const result = await saveEmploymentStatusAction(id, {
                version: data.version,
                status,
                startsOn,
                endsOn,
                reasonId: stop && hasReasons && reason ? reason : null,
                reasonText: stop && !hasReasons ? reasonText.trim() : undefined,
                handoverNote: stop ? handoverNote.trim() : undefined,
                handoverStatus: stop && handover ? handover : null,
                blockAccount: stop || (canCloseAccount && block),
              });
              if (!result.ok) {
                setError(result.error);
                return;
              }
              onSaved();
            });
          }}
        >
          <div className={css.fields}>
            <div className={css.topRow}>
              <FormField
                className={`${css.selectField} ${status ? css.selectedField : ""}`}
                label={
                  <>
                    Trạng thái <b>*</b>
                  </>
                }
              >
                <FormSelect
                  className={css.statusSelect}
                  floating
                  ariaLabel="Trạng thái nhân sự"
                  menuLabel="Trạng thái"
                  placeholder="Trạng thái"
                  value={status}
                  options={data.statuses.flatMap((option) => [
                    ...(option.value === data.statuses.find((row) => row.temporary)?.value
                      ? [{ value: "temporary-group", label: "Nghỉ tạm thời", disabled: true }]
                      : []),
                    { value: option.value, label: option.label },
                  ])}
                  onValueChange={(value) => {
                    if (value !== status) {
                      if (value === "STOP_WORKING" || stop) {
                        setFrom("");
                        setReason("");
                        setHandover("");
                        setReasonText("");
                        setHandoverNote("");
                      }
                      setError("");
                    }
                    setStatus(value);
                    if (!data.statuses.find((option) => option.value === value)?.temporary) setTo("");
                    setBlock(false);
                  }}
                  disabled={saving}
                />
              </FormField>
              <FormField
                className={css.dateField}
                label={
                  <>
                    Từ ngày <b>*</b>
                  </>
                }
              >
                <TemplateFilterDate ariaLabel="Từ ngày trạng thái" value={from} onValueChange={setFrom} />
              </FormField>
              <FormField className={`${css.dateField} ${!temporary || !to ? css.emptyDateField : ""}`} label="Đến ngày">
                {temporary ? (
                  <TemplateFilterDate
                    ariaLabel="Đến ngày trạng thái"
                    value={to}
                    min={templateDateInputIso(from) ?? undefined}
                    onValueChange={setTo}
                  />
                ) : (
                  <input className="form-control" aria-label="Đến ngày trạng thái" placeholder="Đến ngày" disabled />
                )}
              </FormField>
            </div>
            {canCloseAccount && (
              <FormCheckbox
                label="Đóng tài khoản của hồ sơ nhân sự này"
                checked={block}
                onChange={(event) => setBlock(event.target.checked)}
                disabled={saving}
              />
            )}
            {alreadyStopped && (
              <div className={css.summary}>
                <strong>Đã nghỉ việc</strong>
                {existing && (
                  <>
                    <span>Ngày làm việc cuối {templateDateInputLabel(existing.lastWorkingDate)}</span>
                    <span>{existing.reason}</span>
                    <span>{existing.handover}</span>
                    {existing.requestId && (
                      <a href={"/user/requests/detail?id=" + encodeURIComponent(existing.requestId)}>
                        Mở đơn thôi việc
                      </a>
                    )}
                  </>
                )}
              </div>
            )}
            {stop && !alreadyStopped && (
              <>
                <div className={css.reasonRow}>
                  {hasReasons ? (
                    <FormField
                      className={`${css.selectField} ${reason ? css.selectedField : ""}`}
                      label={
                        <>
                          Lý do nghỉ <b>*</b>
                        </>
                      }
                    >
                      <FormSelect
                        floating
                        ariaLabel="Lý do nghỉ"
                        menuLabel="Lý do nghỉ"
                        placeholder="Lý do nghỉ *"
                        value={reason}
                        options={data.reasons
                          .filter((row) => row.active || row.id === reason)
                          .map((row) => ({ value: row.id, label: row.name }))}
                        onValueChange={setReason}
                        disabled={saving}
                      />
                    </FormField>
                  ) : (
                    <input
                      className="form-control"
                      aria-label="Lý do nghỉ"
                      placeholder="Lý do nghỉ *"
                      required
                      maxLength={2000}
                      value={reasonText}
                      onChange={(event) => setReasonText(event.target.value)}
                      disabled={saving}
                    />
                  )}
                  <FormField
                    className={`${css.selectField} ${handover ? css.selectedField : ""}`}
                    label="Trạng thái bàn giao"
                  >
                    <FormSelect
                      floating
                      ariaLabel="Trạng thái bàn giao"
                      menuLabel="Trạng thái bàn giao"
                      placeholder="Trạng thái bàn giao"
                      value={handover}
                      options={[
                        { value: "NO", label: "Chưa bàn giao" },
                        { value: "2", label: "Đang bàn giao" },
                        { value: "1", label: "Đã bàn giao" },
                      ]}
                      onValueChange={setHandover}
                      disabled={saving}
                    />
                  </FormField>
                </div>
                <details className={css.note}>
                  <summary><CaretRight size={14} aria-hidden="true" />Ghi chú bàn giao</summary>
                  <textarea
                    className="form-control"
                    aria-label="Ghi chú bàn giao"
                    rows={2}
                    maxLength={1900}
                    value={handoverNote}
                    onChange={(event) => setHandoverNote(event.target.value)}
                    disabled={saving}
                  />
                </details>
                <div className={css.notice} role="status">
                  {lastDay && <strong>Ngày làm việc cuối là {lastDay}. </strong>}Hợp đồng và hồ sơ lương sẽ kết thúc vào
                  ngày làm việc cuối. Tài khoản sẽ bị khóa từ ngày nghỉ
                  {firstDay ? " (" + templateDateInputLabel(firstDay) + ")" : ""}.
                </div>
              </>
            )}
            {error && (
              <p role="alert" className="account-dialog-error">
                {error}
              </p>
            )}
          </div>
          <div className="account-dialog-actions">
            <button className="secondary-button" type="button" disabled={saving} onClick={close}>
              HỦY BỎ
            </button>
            <button className="primary-button" disabled={saving || alreadyStopped}>
              {saving ? "ĐANG LƯU…" : "CẬP NHẬT"}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>,
    document.body,
  );
}
export function EmployeeEmploymentStatusButton({ employeeId, canLock }: { employeeId: string; canLock: boolean }) {
  const router = useRouter(),
    [data, setData] = useState<DialogData | null>(null),
    [error, setError] = useState(""),
    [loading, startLoading] = useTransition();
  return (
    <>
      <button
        type="button"
        disabled={loading}
        onClick={() => {
          setError("");
          startLoading(async () => {
            const result = await loadEmploymentDialog(employeeId);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            setData(result.data);
          });
        }}
      >
        <UserStatus size={15} weight="duotone" aria-hidden="true" />
        {loading ? "Đang tải…" : "Trạng thái"}
      </button>
      {error && (
        <span role="alert" className={css.error}>
          {error}
        </span>
      )}
      {data && (
        <EmploymentStatusDialog
          canLock={canLock}
          id={employeeId}
          data={data}
          onClose={() => setData(null)}
          onSaved={() => {
            setData(null);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
