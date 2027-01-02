"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ModalDialog } from "@/components/ui/primitives";
import { CaretRight } from "@/lib/icons";
import type { CategoryHistory, SettingDifference } from "@/lib/personnel-category-types";
import css from "./contract-history-detail.module.css";

const tabs = ["Thay đổi", "Toàn bộ cài đặt"];
const clock = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit",
  day: "2-digit", month: "2-digit", year: "numeric"
});

export function ContractHistoryDetail({ entry, close }: {
  entry: CategoryHistory["entries"][number]; close: () => void;
}) {
  return <SettingsHistoryDetail entry={entry} close={close} object="Hợp đồng lao động" section="Hợp đồng lao động" />;
}

// "Chi tiết thay đổi" of a catalog row: the changed fields only.
export function ChangedFieldsDetail({ fields, close }: { fields: SettingDifference[]; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const rows = fields.filter(({ changed }) => changed);
  return createPortal(<ModalDialog ref={dialog} className={css.detail} data-changes={rows.some(({ before, after }) => `${before}${after}`.includes("\n")) ? "wide" : ""} title="Chi tiết thay đổi" onCloseRequest={close} onCancel={event => {
    event.preventDefault();
    event.stopPropagation();
    close();
  }}>
    <div className={css.changes}>
      <table>
        <thead><tr><th scope="col">Trường thay đổi</th><th scope="col">Giá trị cũ</th><th scope="col">Giá trị mới</th></tr></thead>
        <tbody>{rows.map(({ label, before, after }) => <tr key={label}><td>{label}</td><td>{before}</td><td>{after}</td></tr>)}</tbody>
      </table>
      {!rows.length && <p>Không có thay đổi</p>}
    </div>
  </ModalDialog>, document.body);
}

export function SettingsHistoryDetail({ entry, close, object, section, compact = false }: {
  entry: Pick<CategoryHistory["entries"][number], "action" | "createdAt" | "actor" | "details">;
  close: () => void; object: string; section: string; compact?: boolean;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const rows = entry.details?.filter(field => index === 1 || field.changed) ?? [];
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return createPortal(<ModalDialog ref={dialog} className={css.detail} title="Chi tiết"
    data-compact={compact} data-full={!compact && index === 1} onCloseRequest={close} onCancel={event => {
      event.preventDefault();
      event.stopPropagation();
      close();
    }}>
    <div className={css.body}>
      <dl className={css.info}>
        <div><dt>Tác vụ</dt><dd>{entry.action === "create" ? "Tạo mới" : "Sửa"}</dd></div>
        <div><dt>Đối tượng</dt><dd>{object} <CaretRight size={12} aria-hidden/> {section}</dd></div>
        <div><dt>Người tạo</dt><dd className={css.actor}>{entry.actor ?? "Hệ thống"}</dd></div>
        <div><dt>Ngày tạo</dt><dd><time dateTime={entry.createdAt}>{clock.format(new Date(entry.createdAt))}</time></dd></div>
      </dl>
      <div className={css.tabs} role="tablist" aria-label="Chi tiết cài đặt">
        {tabs.map((label, i) => <button key={label} id={id + i} type="button" role="tab"
          aria-selected={index === i} aria-controls={id} tabIndex={index === i ? 0 : -1}
          onClick={() => setIndex(i)} onKeyDown={event => {
            if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - i;
            setIndex(next);
            document.getElementById(id + next)?.focus();
          }}>{label}</button>)}
      </div>
      <div role="tabpanel" id={id} aria-labelledby={id + index} tabIndex={0} className={css.scroll}>
        <table>
          <thead><tr><th scope="col">Tên trường</th><th scope="col">Giá trị cũ</th><th scope="col">Giá trị mới</th></tr></thead>
          <tbody>{rows.map(field => <tr key={field.label}>
            <td>{field.label}</td><td>{field.before}</td><td>{field.after}</td>
          </tr>)}</tbody>
        </table>
        {!rows.length && <p>Không có thay đổi</p>}
      </div>
    </div>
  </ModalDialog>, document.body);
}
