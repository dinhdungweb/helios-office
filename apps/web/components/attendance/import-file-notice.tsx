"use client";

import { useId, useRef, type InvalidEvent } from "react";
import { ModalDialog } from "@/components/ui/primitives";
import styles from "./import-file-notice.module.css";

export function useImportFileNotice() {
  const dialog = useRef<HTMLDialogElement>(null);
  const description = useId();
  const onInvalid = (event: InvalidEvent<HTMLInputElement>) => {
    if (!event.currentTarget.validity.valueMissing) return;
    event.preventDefault();
    if (!dialog.current?.open) dialog.current?.showModal();
  };
  const notice = (
    <ModalDialog
      ref={dialog}
      title="Thông báo"
      aria-describedby={description}
      className={styles.notice}
      onCloseRequest={() => dialog.current?.close()}
    >
      <p id={description}>Chưa đính kèm file import</p>
    </ModalDialog>
  );
  return { notice, onInvalid };
}
