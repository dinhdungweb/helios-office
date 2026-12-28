"use client";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { stamp, type History } from "./mail-types";
import css from "./mail.module.css";

function guidance(reason: string, code?: string) {
  if (reason.includes("Không kết nối được")) return "Kiểm tra lại địa chỉ máy chủ, cổng và đường mạng của hộp thư gửi.";
  if (code === "EAUTH") return "Kiểm tra lại tài khoản và phương thức xác thực của hộp thư gửi.";
  if (reason.includes("một phần")) return "Kiểm tra các địa chỉ bị từ chối trước khi gửi riêng cho người còn thiếu.";
  if (reason.includes("SMTP")) return "Kiểm tra tài khoản gửi và cấu hình Email hệ thống.";
  return "Kiểm tra trạng thái tài khoản gửi, kết nối và địa chỉ người nhận.";
}

export function MailFailure({ log }: { log: History["logs"][number] }) {
  const [anchor, setAnchor] = useState<{ x: number; y: number }>();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const skipFocus = useRef(false);
  const { reason, smtpCode, resends, stopReason } = log.afterValue;
  const previous = (Array.isArray(log.afterValue.previous) ? log.afterValue.previous : []) as {
    date: string;
    reason: string;
  }[];
  const pinned = useRef(false);
  const cancel = () => clearTimeout(timer.current);
  function hideSoon() {
    cancel();
    timer.current = setTimeout(() => {
      if (
        !pinned.current &&
        !panel.current?.matches(":hover, :focus-within") &&
        !trigger.current?.matches(":focus, :hover")
      )
        setAnchor(undefined);
    }, 160);
  }
  function show(x: number, y: number) {
    cancel();
    setAnchor({
      x: Math.max(8, Math.min(window.innerWidth - 8, x + 20)),
      y: Math.max(8, Math.min(window.innerHeight - (Number(resends) ? 240 : 140), y - 10)),
    });
  }
  useEffect(() => {
    if (!anchor) return;
    const close = () => {
      pinned.current = false;
      cancel();
      setAnchor(undefined);
    };
    const outside = (e: Event) => {
      if (e.target instanceof Node && !trigger.current?.contains(e.target) && !panel.current?.contains(e.target))
        close();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (panel.current?.contains(document.activeElement)) {
        skipFocus.current = true;
        trigger.current?.focus();
        skipFocus.current = false;
      }
      close();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("scroll", outside, true);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", close);
    return () => {
      cancel();
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("scroll", outside, true);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", close);
    };
  }, [anchor]);
  const time = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
  }).format(new Date(log.createdAt));
  return (
    <>
      <button
        type="button"
        className={css.failureReason}
        ref={trigger}
        aria-expanded={!!anchor}
        aria-controls={anchor ? id : undefined}
        onMouseEnter={(e) => show(e.clientX, e.clientY)}
        onMouseLeave={hideSoon}
        onFocus={(e) => {
          if (!skipFocus.current && e.target.matches(":focus-visible")) {
            const rect = e.target.getBoundingClientRect();
            show(rect.right, rect.bottom);
          }
        }}
        onClick={(e) => {
          pinned.current = true;
          if (!e.detail && anchor) {
            panel.current?.querySelector("summary")?.focus();
            return;
          }
          const r = e.currentTarget.getBoundingClientRect();
          show(e.detail ? e.clientX : r.right, e.detail ? e.clientY : r.bottom);
        }}
      >
        {reason}
      </button>
      {anchor &&
        createPortal(
          <div
            id={id}
            ref={panel}
            className={css.failureBox}
            style={{
              right: Math.max(8, Math.min(window.innerWidth - 454, window.innerWidth - anchor.x)),
              top: anchor.y,
              maxHeight: "calc(100dvh - " + (anchor.y + 8) + "px)",
            }}
            onMouseEnter={cancel}
            onMouseLeave={hideSoon}
            onFocus={cancel}
          >
            <b>{reason}</b>
            <div>{guidance(reason, smtpCode)}</div>
            {Number(resends) > 0 && <div className={css.retryInfo}>Đã tự gửi lại {resends} lần</div>}
            {stopReason && <div className={css.retryStop}>{stopReason}</div>}
            {previous.length > 0 && (
              <div className={css.previous}>
                <strong>Các lần gửi trước đó ({previous.length})</strong>
                <ul>
                  {previous.map((a) => (
                    <li key={a.date}>
                      <time>{stamp(a.date)}</time> — {a.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <details>
              <summary>Xem log kỹ thuật</summary>
              <pre>
                {[
                  time + " (UTC+07:00)",
                  smtpCode && "SMTP · " + smtpCode,
                  Number(resends) > 0 ? "Gửi lại lần " + resends : null,
                ]
                  .filter(Boolean)
                  .join("\n")}
              </pre>
            </details>
          </div>,
          document.body,
        )}
    </>
  );
}
