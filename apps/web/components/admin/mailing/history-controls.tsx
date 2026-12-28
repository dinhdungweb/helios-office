"use client";
import { useEffect, useRef, useState } from "react";
import { Columns, SlidersHorizontal, CaretRight, List, X } from "@/lib/icons";
import { ColumnDrawer } from "@/components/user/contract-preferences";
import { historyFields, historyUrl, readView, sortFields } from "./history-view";
import type { History } from "./mail-types";
import css from "./mail.module.css";
export const mailColumns = [
  "Đối tượng",
  "Email nhận",
  "Tiêu đề",
  "Nội dung",
  "Loại tài khoản",
  "Email gửi đi",
  "Trạng thái",
  "Lý do",
  "Người gửi",
  "Gửi lúc",
  "Tên gửi đi",
  "Số lần gửi lại",
];
// Default column tracks measured at the table minimums. Preserve Chrome's 1/64 px precision.
const widths = [
  87.78125, 273.921875, 400, 400, 104.59375, 196.90625, 103.984375, 264.546875, 81.890625, 139.625, 180, 109.34375,
];
const errorWidths = [
  93.984375, 274.453125, 402.03125, 400, 111.984375, 218.890625, 104, 328.515625, 91.234375, 147.5625, 180, 109.34375,
];
const successWidths = [
  109.15625, 310.453125, 419.609375, 419.609375, 127.453125, 164.046875, 104, 72.890625, 82, 154.78125, 180, 109.34375,
];
const standard = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  errors = [0, 1, 2, 7, 11, 4, 5, 8, 9],
  success = [0, 1, 2, 3, 4, 5, 7, 9];
const modes = ["Mặc định", "Trượt qua", "Chia đôi"];

export function useHistoryLayout(active: boolean, filter: string) {
  const defaults = filter === "failed" ? errors : filter === "sent" ? success : standard;
  const sizes = filter === "failed" ? errorWidths : filter === "sent" ? successWidths : widths;
  const key = /^tab-[\w-]{1,50}$/.test(filter) || filter === "sent" || filter === "failed" ? filter : "all";
  const url = "/api/user-preferences/mail.history.columns." + key;
  const [layout, set] = useState({ ids: defaults, mode: 0 });
  const [error, report] = useState(""),
    [ready, loaded] = useState(false);
  const last = useRef(Promise.resolve());
  useEffect(() => {
    if (!active) return;
    let current = true;
    fetch(url, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(({ value }) => {
        if (!current) return;
        const ids = value?.ids;
        if (
          Array.isArray(ids) &&
          ids.length &&
          ids.length <= mailColumns.length &&
          new Set(ids).size === ids.length &&
          ids.every((i) => Number.isInteger(i) && i >= 0 && i < mailColumns.length)
        )
          set({ ids, mode: [0, 1, 2].includes(value.mode) ? value.mode : 0 });
        loaded(true);
      })
      .catch(() => {
        if (current) report("Không tải được cấu hình danh sách.");
      });
    return () => {
      current = false;
    };
  }, [url, active]);
  function save(value: typeof layout) {
    if (!ready) return;
    set(value);
    last.current = last.current.then(async () => {
      const res = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value }),
        keepalive: true,
      }).catch(() => null);
      report(res?.ok ? "" : "Không lưu được cấu hình danh sách.");
    });
  }
  return { defaults, sizes, layout, ready, save, error };
}
type Layout = ReturnType<typeof useHistoryLayout>;
export function HistoryControls({ state, filter, raw }: { state: Layout; filter: string; raw?: string }) {
  const { defaults, sizes, ready, layout, save, error } = state;
  const [open, set] = useState(""),
    [sort, sorting] = useState(false);
  const view = readView(raw);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || open === "columns") return;
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) set("");
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") set("");
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const update = (ids: number[]) => save({ ...layout, ids });
  const label = "Chọn vị trí phân chia màn hình kiểu xem";
  return (
    <div ref={root} className={css.historyControls}>
      <button
        aria-label="Cài đặt danh sách"
        title="Cài đặt danh sách: trường, sắp xếp ..."
        aria-expanded={open === "settings"}
        onClick={() => {
          sorting(false);
          set(open === "settings" ? "" : "settings");
        }}
      >
        <SlidersHorizontal size={16} />
      </button>
      <button
        aria-label={label}
        title={label}
        aria-expanded={open === "mode"}
        onClick={() => set(open === "mode" ? "" : "mode")}
      >
        <Columns size={17} />
      </button>
      {error && <span role="alert">{error}</span>}
      {open === "settings" && (
        <div className={css.menu}>
          <button aria-expanded={sort} onMouseEnter={() => sorting(true)} onClick={() => sorting(true)}>
            <List size={16} />
            Sắp xếp danh sách
            <CaretRight size={12} />
          </button>
          <button disabled={!ready} onMouseEnter={() => sorting(false)} onClick={() => set("columns")}>
            <Columns size={16} />
            Chọn cột hiển thị
          </button>
          {sort && (
            <div className={css.menu}>
              {sortFields.map((field) => (
                <a
                  key={field}
                  href={historyUrl(filter, { ...view, sort: field, asc: view.sort === field ? !view.asc : true })}
                >
                  {historyFields[field]}
                  {view.sort === field ? (view.asc ? " ↑" : " ↓") : ""}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
      {open === "mode" && (
        <div className={css.menu}>
          <span>Chọn kiểu xem</span>
          {modes.map((s, i) => (
            <button
              key={s}
              disabled={!ready}
              data-current={i === layout.mode}
              onClick={() => {
                save({ ...layout, mode: i });
                set("");
              }}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      {open === "columns" && (
        <ColumnDrawer
          columns={mailColumns.map((l, i) => [l, sizes[i]] as const)}
          active={layout.ids}
          save={update}
          reset={() => update(defaults)}
          close={() => set("")}
        />
      )}
    </div>
  );
}
export function HistoryPreview({
  log,
  mode,
  close,
}: {
  log: History["logs"][number];
  mode: number;
  close: () => void;
}) {
  const data = log.afterValue;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [close]);
  return (
    <aside className={css.historyPreview} data-mode={mode} aria-label="Chi tiết email">
      <button aria-label="Đóng" onClick={close}>
        <X size={18} />
      </button>
      <b>{data.subject}</b>
      <p>
        {data.from} → {data.to}
      </p>
      <p>{data.preview}</p>
      <p>{data.reason}</p>
    </aside>
  );
}
