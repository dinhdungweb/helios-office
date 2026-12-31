"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SettingsHistoryDetail } from "./contract-history-detail";
import { Eye, X } from "@/lib/icons";
import { getDepartmentHistoryAction, type DepartmentHistoryEntry } from "@/lib/department-tools-actions";
import css from "./department-tools.module.css";

const verbs: Record<DepartmentHistoryEntry["action"], string> = { create: "Tạo mới", update: "Sửa", archive: "Đóng", restore: "Mở lại", delete: "Xóa" };
const zone = "Asia/Ho_Chi_Minh";
const stamp = (value: string) => {
  const date = new Date(value);
  return `${date.toLocaleTimeString("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" })} ${date.toLocaleDateString("en-GB", { timeZone: zone })}`;
};

// "Lịch sử" of 1Office's toolbar: a panel from the right over the list.
export function DepartmentHistoryDrawer({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState(1);
  const [entries, setEntries] = useState<DepartmentHistoryEntry[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [detail, setDetail] = useState<DepartmentHistoryEntry | null>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => {
    let active = true;
    void getDepartmentHistoryAction(page).then((result) => {
      if (!active) return;
      setStatus(result.ok ? "ready" : "failed");
      if (!result.ok) return setError(result.error);
      setEntries((shown) => page === 1 ? result.data.entries : [...shown, ...result.data.entries]);
      setNext(result.data.nextPage);
    });
    return () => { active = false; };
  }, [page, attempt]);

  return createPortal(<>
    <dialog ref={dialog} className={css.drawer} aria-label="Lịch sử Phòng ban, chi nhánh"
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div className={css.panel}>
        <header>
          <h2>Lịch sử Phòng ban, chi nhánh</h2>
          <button type="button" aria-label="Đóng lịch sử" onClick={close}><X size={20} aria-hidden="true" /></button>
        </header>
        <ol aria-busy={status === "loading"}>
          {entries.map((entry) => <li key={entry.id}>
            <div>
              <strong>{verbs[entry.action]}</strong>
              {entry.details.length ? <button type="button" className={css.eye} aria-label={`Xem chi tiết sửa ${entry.name}`} onClick={() => setDetail(entry)}><Eye size={15} aria-hidden="true" /></button> : null}
              <em>{entry.code} - {entry.name}</em>
              <span>Bởi <b>{entry.actor ?? "Hệ thống"}</b>, lúc <time dateTime={entry.createdAt}>{stamp(entry.createdAt)}</time></span>
            </div>
            <i aria-hidden="true">{(entry.actor ?? "Hệ thống").trim().split(/\s+/).at(-1)?.[0]?.toLocaleUpperCase("vi")}</i>
          </li>)}
          {status === "ready" && !entries.length ? <li><p>Không có lịch sử nào</p></li> : null}
          {status === "loading" ? <li><p role="status">Đang tải…</p></li> : null}
          {status === "failed" ? <li><p role="alert">{error} <button type="button" onClick={() => { setStatus("loading"); retry(attempt + 1); }}>Thử lại</button></p></li> : null}
          {status === "ready" && next ? <li><button type="button" onClick={() => { setStatus("loading"); setPage(next); }}>Xem thêm</button></li> : null}
        </ol>
      </div>
    </dialog>
    {detail ? <SettingsHistoryDetail entry={detail} close={() => setDetail(null)} object="Phòng ban, chi nhánh" section={detail.name} compact /> : null}
  </>, document.body);
}
