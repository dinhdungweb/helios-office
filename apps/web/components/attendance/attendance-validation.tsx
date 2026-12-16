"use client";
import { useEffect, useRef } from "react";
import { ModalDialog } from "@/components/ui/primitives";
import styles from "./attendance-validation.module.css";

export function AttendanceValidation({
  messages,
  onDismiss,
}: {
  messages: string[];
  onDismiss: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <ModalDialog
      ref={ref}
      title="Thông báo"
      className={styles.notice}
      onCloseRequest={() => ref.current?.close()}
      onClose={onDismiss}
    >
      <ul role="alert">
        {messages.map((message) => (
          <li key={message}>{message}</li>
        ))}
      </ul>
    </ModalDialog>
  );
}
