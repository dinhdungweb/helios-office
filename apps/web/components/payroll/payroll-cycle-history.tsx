"use client";

import { useEffect, useRef, useState } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { Button, ModalDialog } from "@/components/ui/primitives";
import { Clock } from "@/lib/icons";
import type { PayrollCycleHistory as History } from "@/lib/payroll-cycle";
import { getPayrollCycleHistory } from "@/lib/payroll-template-actions";
import styles from "./payroll-detail.module.css";

const labels: Record<string, string> = {
  create: "đã tạo bảng lương",
  rename: "đã sửa tên bảng lương",
  "configuration.update": "đã sửa cấu hình bảng lương",
  lock: "đã chốt bảng lương",
  unlock: "đã bỏ chốt bảng lương",
  submit: "đã trình duyệt bảng lương",
  approve: "đã duyệt bảng lương",
  return: "đã kết thúc lượt trình duyệt",
  publish: "đã công bố bảng lương",
  calculate: "đã tính lương cho một nhân sự",
  recalculate: "đã tính lại bảng lương",
  "members.add": "đã thêm nhân sự",
  "members.remove": "đã xóa nhân sự khỏi bảng lương",
  "item.create": "đã nhập số liệu lương",
  "item.update": "đã sửa số liệu lương",
  "fields.import": "đã import giá trị các trường",
  "notes.import": "đã import ghi chú các trường",
  "dataset.import": "đã import dữ liệu tính toán lương",
  "attachment.add": "đã thêm tài liệu"
};
const time = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short"
});

export function PayrollCycleHistory({ id, name, kind, onClose }: {
  id: string; name: string; kind: "activity" | "members"; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState<History>({ entries: [], next: null });
  const [result, setResult] = useState<Awaited<ReturnType<typeof getPayrollCycleHistory>>>();
  const [request, setRequest] = useState<{ before?: string }>({});

  useEffect(() => {
    dialog.current?.showModal();
    dialog.current?.querySelector<HTMLButtonElement>("header button")?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getPayrollCycleHistory(id, kind, request.before).then((next) => {
      if (cancelled) return;
      setResult(next);
      if (next.ok) {
        setPage((previous) => request.before
          ? { entries: [...previous.entries, ...next.data.entries], next: next.data.next }
          : next.data);
      }
    }).catch(() => { if (!cancelled) setResult({ ok: false, error: "Không tải được lịch sử." }); });
    return () => { cancelled = true; };
  }, [id, kind, request]);

  function load(before?: string) {
    setResult(undefined);
    setRequest({ before });
  }

  return <ModalDialog ref={dialog} title={kind === "members" ? "Lịch sử cập nhật nhân sự" : name}
    className={styles.cycleHistoryDialog} onCloseRequest={() => dialog.current?.close()} onClose={onClose}>
    <div className={styles.cycleHistoryBody}>
      {page.entries.length > 0 && <ol>
        {page.entries.map(({ id: entry, action, actor, count, createdAt }) => <li key={entry}>
          <div><strong>{actor ?? "Hệ thống"}</strong> {labels[action.slice("payroll_cycle.".length)] ?? "đã cập nhật bảng lương"}</div>
          <time dateTime={createdAt}><Clock size={14} aria-hidden="true" />{time.format(new Date(createdAt))}</time>
          {count !== null && <div>{count} nhân sự</div>}
        </li>)}
      </ol>}
      {!result && <p role="status">Đang tải lịch sử…</p>}
      {result?.ok && !page.entries.length && <p role="status">Không tìm thấy kết quả nào</p>}
      {result?.ok && page.next && <Button onClick={() => load(page.next ?? undefined)}>Xem thêm</Button>}
      {result?.ok === false && (result.verification
        ? <TwoFactorPanel mode="login" status={result.verification} onDone={() => load(request.before)} />
        : <p className={styles.actionError} role="alert">{result.error}</p>)}
    </div>
  </ModalDialog>;
}
