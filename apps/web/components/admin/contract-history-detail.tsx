"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ModalDialog } from "@/components/ui/primitives";
import { CaretRight } from "@/lib/icons";
import type { CategoryHistory } from "@/lib/personnel-category-types";
import css from "./contract-history-detail.module.css";

const tabs = ["Thay đổi", "Toàn bộ cài đặt"];
const clock = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit",
  day: "2-digit", month: "2-digit", year: "numeric"
});

export function ContractHistoryDetail({ entry, close }: {
  entry: CategoryHistory["entries"][number]; close: () => void;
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
    data-full={index === 1} onCloseRequest={close} onCancel={event => {
      event.preventDefault();
      event.stopPropagation();
      close();
    }}>
    <div className={css.body}>
      <dl className={css.info}>
        <div><dt>Tác vụ</dt><dd>{entry.action === "create" ? "Tạo mới" : "Sửa"}</dd></div>
        <div><dt>Đối tượng</dt><dd>Hợp đồng lao động <CaretRight size={12} aria-hidden/> Hợp đồng lao động</dd></div>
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
