"use client";

import { useEffect, useState, useTransition } from "react";
import { Button, FormField, FormTextarea } from "@/components/ui/primitives";
import type { PayslipFeedback as Thread } from "@/lib/payroll-settings";
import { getPayslipFeedback, sendPayslipFeedback } from "@/lib/payroll-template-actions";
import styles from "./payroll-settings-catalog.module.css";

const time = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

export function PayslipFeedback({ id, own }: { id: string; own: boolean }) {
  const [thread, setThread] = useState<Thread | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, send] = useTransition();

  useEffect(() => {
    let active = true;
    void getPayslipFeedback(id, own).then((result) => {
      if (!active) return;
      if (result.ok) setThread(result.data); else setError(result.error);
    }).catch(() => { if (active) setError("Không tải được nội dung trao đổi."); });
    return () => { active = false; };
  }, [id, own]);

  return <section className={styles.feedbackThread} aria-label="Trao đổi về phiếu lương">
    <h3>{own ? "Trao đổi với HR" : "Trao đổi với nhân viên"}</h3>
    {thread ? <>
      {thread.messages.length ? <ol>{thread.messages.map(({ id: messageId, fromHr, createdAt, body }) => <li key={messageId}>
        <strong>{fromHr ? "HCNS" : own ? "Bạn" : "Nhân viên"}</strong> <time dateTime={createdAt}>{time.format(new Date(createdAt))}</time>
        <p>{body}</p>
      </li>)}</ol> : <p>Chưa có nội dung trao đổi.</p>}
      {thread.expiresAt && <p>Hạn gửi nội dung {time.format(new Date(thread.expiresAt))}</p>}
      {thread.canWrite && <form onSubmit={(event) => {
        event.preventDefault();
        if (pending || !message.trim()) return;
        setError("");
        send(async () => {
          const result = await sendPayslipFeedback(id, own, message.trim());
          if (!result.ok) { setError(result.error); return; }
          setThread(result.data);
          setMessage("");
        });
      }}>
        <FormField label="Nội dung trao đổi"><FormTextarea rows={3} maxLength={2000} required disabled={pending} value={message} onChange={(event) => setMessage(event.target.value)} /></FormField>
        <Button type="submit" variant="primary" isLoading={pending} disabled={!message.trim()}>Gửi</Button>
      </form>}
    </> : !error && <p>Đang tải nội dung trao đổi…</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
