"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ModalDialog } from "@/components/ui/primitives";
import { answerMyMonthAction } from "@/lib/attendance-actions";
import type { MyMonthConfirmation } from "@/lib/attendance-api";
import { CheckCircle } from "@/lib/icons";

// "09:33 23/10" in Vietnam time.
function vnDateTime(value: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", hour12: false })
      .formatToParts(new Date(value))
      .map((part) => [part.type, part.value])
  );
  return `${parts.hour}:${parts.minute} ${parts.day}/${parts.month}`;
}

const monthLabel = (month: string) => `${Number(month.slice(5, 7))}/${month.slice(0, 4)}`;

function ConfirmationDialog({ data, onClose, onSaved }: { data: MyMonthConfirmation; onClose: () => void; onSaved: (text: string) => void }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement | null>(null);
  const answer = data.confirmation;
  const canAnswer = data.confirmationOpen && !data.locked;
  const [editing, setEditing] = useState(!answer);
  const [writing, setWriting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const label = monthLabel(data.month);
  const asking = canAnswer && editing;

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const submit = async (action: "confirm" | "feedback") => {
    setError(null);
    setIsSaving(true);
    const result = await answerMyMonthAction(data.month, action, action === "feedback" ? feedback : undefined);
    setIsSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(action === "confirm" ? `Đã xác nhận công tháng ${label}.` : `Đã gửi phản hồi công tháng ${label}.`);
    onClose();
    router.refresh();
  };

  return (
    <ModalDialog className="attendance-confirm-dialog" ref={ref} title={`Xác nhận công tháng ${label}`} onCancel={onClose} onCloseRequest={onClose}>
      <div className="account-dialog-form">
        {asking ? (
          <>
            <p className="attendance-confirm-text">Kiểm tra bảng công rồi xác nhận, hoặc gửi phản hồi nếu có ngày chưa đúng.</p>
            {writing && (
              <label className="account-dialog-field">
                <span>Nội dung phản hồi</span>
                <textarea
                  autoFocus
                  maxLength={1000}
                  placeholder="Ví dụ: ngày 16/10 tôi có đi làm nhưng quên chấm giờ ra."
                  rows={4}
                  value={feedback}
                  onChange={(event) => setFeedback(event.target.value)}
                />
              </label>
            )}
          </>
        ) : answer ? (
          <div className="attendance-confirm-text">
            <strong>{answer.status === "confirmed" ? "Bạn đã xác nhận công" : "Bạn đã gửi phản hồi"}</strong>
            {answer.status !== "confirmed" && <span>“{answer.feedback}”</span>}
            <span>Lúc {vnDateTime(answer.respondedAt)}{data.locked ? " · kỳ công đã chốt" : ""}</span>
            {answer.status !== "confirmed" && (answer.resolvedAt ? (
              <span className="attendance-confirm-resolution">
                HR{answer.resolvedBy ? ` (${answer.resolvedBy})` : ""} đã xử lý lúc {vnDateTime(answer.resolvedAt)}: {answer.resolution}
              </span>
            ) : (
              <span className="attendance-confirm-pending">HR đang xem phản hồi của bạn.</span>
            ))}
          </div>
        ) : null}
        {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
        <div className="account-dialog-actions">
          {asking && writing ? (
            <>
              <button className="secondary-button" disabled={isSaving} type="button" onClick={() => setWriting(false)}>Quay lại</button>
              <button className="primary-button" disabled={isSaving || feedback.trim().length < 3} type="button" onClick={() => submit("feedback")}>
                {isSaving ? "Đang gửi..." : "Gửi phản hồi"}
              </button>
            </>
          ) : asking ? (
            <>
              <button className="secondary-button" disabled={isSaving} type="button" onClick={() => setWriting(true)}>Phản hồi</button>
              <button className="primary-button" disabled={isSaving} type="button" onClick={() => submit("confirm")}>
                {isSaving ? "Đang lưu..." : "Xác nhận công"}
              </button>
            </>
          ) : (
            <>
              <button className="secondary-button" type="button" onClick={onClose}>Đóng</button>
              {canAnswer && (
                <button className="primary-button" type="button" onClick={() => setEditing(true)}>
                  {answer?.resolvedAt ? "Xác nhận lại" : "Đổi câu trả lời"}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}

// AT-24: opens the employee's answer on their month. Shown once HR opens confirmation, or once
// they have answered; the dot means an answer is still expected.
export function AttendanceConfirmationButton({ data, onOpen, onSaved }: { data?: MyMonthConfirmation | null; onOpen: () => void; onSaved: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!data || (!data.confirmationOpen && !data.confirmation)) return null;
  const waiting = needsMonthAnswer(data);
  return (
    <>
      <button className="attendance-confirm-toggle" type="button" aria-haspopup="dialog" onClick={() => { onOpen(); setOpen(true); }}>
        <CheckCircle size={16} className={data.confirmation?.status === "confirmed" ? "is-done" : undefined} aria-hidden="true" />
        Xác nhận công
        {waiting && <i role="img" aria-label="Chưa trả lời" />}
      </button>
      {open && <ConfirmationDialog data={data} onClose={() => setOpen(false)} onSaved={onSaved} />}
    </>
  );
}

export const needsMonthAnswer = (data?: MyMonthConfirmation | null) =>
  Boolean(data?.confirmationOpen && !data.locked && !data.confirmation);
export const monthAnswerNotice = (data: MyMonthConfirmation) => `HR đã mở xác nhận công tháng ${monthLabel(data.month)}.`;
