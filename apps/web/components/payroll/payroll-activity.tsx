"use client";

import type { Route } from "next";
import Link from "next/link";
import { forwardRef, type RefObject } from "react";
import { ModalDialog } from "@/components/ui/primitives";
import { Clock } from "@/lib/icons";
import type { PayrollActivityEntry } from "@/lib/payroll-template";
import styles from "./payroll-detail.module.css";

const timestamp = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });
const labels: Record<string, string> = {
  create: "đã tạo mới", update: "đã cập nhật", "dataset.import": "đã import dữ liệu tính toán lương", image: "đã cập nhật hình ảnh",
  archive: "đã thay đổi trạng thái", activate: "đã thay đổi trạng thái", status: "đã cập nhật trạng thái"
};

type Props = { entries: PayrollActivityEntry[]; versionHref?: (version: number) => Route; currentVersion?: number };

function note({ type, active, keyword, rows }: PayrollActivityEntry) {
  if (type === "archive" || (type === "status" && active === false)) return "Trạng thái: Không hoạt động";
  if (type === "activate" || type === "status") return "Trạng thái: Hoạt động";
  return keyword ? `${keyword} · ${rows ?? 0} dòng` : null;
}

export function PayrollActivity({ entries, versionHref, currentVersion }: Props) {
  if (!entries.length) return <p className={styles.activityEmpty}>Chưa có lịch sử hoạt động</p>;
  return <ol className={styles.history}>{entries.map((entry) => {
    const version = versionHref && (entry.type === "create" || entry.type === "update") ? entry.version : null;
    const action = versionHref && entry.type === "update" ? "đã sửa" : labels[entry.type] ?? entry.type;
    const detail = version ? `Xem phiên bản ${version}` : note(entry);
    const text = <>
      <Clock size={17} aria-hidden="true" />
      <span className={styles.activityEntry}>
        <span>{entry.actor && <strong>{entry.actor}</strong>} {action}</span>
        <time dateTime={entry.createdAt}>{timestamp.format(new Date(entry.createdAt))}</time>
        {detail && <small>{detail}</small>}
      </span>
    </>;
    return <li key={entry.id}>{version && versionHref
      ? <Link href={versionHref(version)} aria-current={version === currentVersion ? "page" : undefined}>{text}</Link>
      : <div className={styles.historyEntry}>{text}</div>}</li>;
  })}</ol>;
}

export const PayrollActivityDialog = forwardRef<HTMLDialogElement, Props & { title: string }>(function PayrollActivityDialog({ title, ...props }, ref) {
  const close = () => (ref as RefObject<HTMLDialogElement | null>).current?.close();
  return <ModalDialog ref={ref} title={title} onCloseRequest={close}>
    <div onClick={(event) => { if ((event.target as HTMLElement).closest("a")) close(); }}><PayrollActivity {...props} /></div>
  </ModalDialog>;
});
