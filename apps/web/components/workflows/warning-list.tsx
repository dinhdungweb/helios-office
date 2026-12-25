"use client";
import type { Route } from "next";
import { useState, useEffect, useTransition, useRef } from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal, GearSix, Columns, List, PencilSimple, Copy, Trash, FileText } from "@/lib/icons";
import { FormCheckbox } from "@/components/ui/form-controls";
import { ListPagination } from "@/components/ui/list-pagination";
import { warningsPath, type WarningRecord } from "@/lib/contract-warnings";
import { removeWarning } from "@/lib/contract-warning-actions";
import ui from "./workflow.module.css";
import css from "./warning.module.css";

const day = (date: string, time = false) => {
  const d = new Date(date),
    zone = { timeZone: "Asia/Ho_Chi_Minh" };
  return (time ? d.toLocaleTimeString("en-GB", zone) + " " : "") + d.toLocaleDateString("en-GB", zone);
};
const columns = ["Tên cảnh báo", "Đối tượng", "Lần quét cuối", "Tiến trình", "Ngày sửa", "Người sửa"];
export function WarningList({
  items,
  manage,
  create,
  results
}: {
  items: WarningRecord[];
  manage: boolean;
  create: boolean;
  results: boolean;
}) {
  const [page, setPage] = useState(1),
    [picked, pick] = useState<string[]>([]),
    [hidden, hide] = useState<number[]>([]);
  const [menu, open] = useState<{ x: number; y: number; item?: WarningRecord } | null>(null);
  const [target, setTarget] = useState<WarningRecord | null>(null),
    [busy, start] = useTransition(),
    [error, fail] = useState("");
  const [split, setSplit] = useState(false),
    [nav, setNav] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  useEffect(() => {
    const close = (e: Event) => {
      if (!(e.target as Element)?.closest?.("[data-wmenu]")) {
        open(null);
        setNav(false);
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        open(null);
        setNav(false);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", key);
    };
  }, []);
  const offset = (page - 1) * 50,
    rows = items.slice(offset, offset + 50),
    item = menu?.item;
  const edit = (r: WarningRecord) => warningsPath + "/edit?ID=" + encodeURIComponent(r.id);
  const show = (x: number, y: number, item?: WarningRecord) =>
    open({ x: Math.min(x, window.innerWidth - 224), y: Math.max(4, Math.min(y, window.innerHeight - 287)), item });
  const ask = (r: WarningRecord) => {
    open(null);
    setTarget(r);
    dialog.current?.showModal();
  };
  const chosen = items.find((r) => picked.includes(r.id));
  const all = rows.length > 0 && rows.every((r) => picked.includes(r.id));
  return (
    <main className={css.list}>
      <nav className={ui.tabs}>
        <button data-wmenu aria-label="Menu" onClick={() => setNav(!nav)}>
          <List size={18} />
        </button>
        {nav && (
          <div data-wmenu className={ui.rowMenu} style={{ left: 84, top: 102 }}>
            <a href={warningsPath}>Danh sách cảnh báo thông minh</a>
          </div>
        )}
        {picked.length > 0 && (
          <>
            Đã chọn {picked.length}
            {manage && chosen && picked.length === 1 && (
              <>
                <a href={edit(chosen)}>Sửa</a>
                <button onClick={() => ask(chosen)}>Xóa</button>
              </>
            )}
            <button onClick={() => pick([])}>Bỏ chọn</button>
          </>
        )}
      </nav>
      <section className={ui.toolbar}>
        <button aria-label="Chọn cột" onClick={(e) => show(e.clientX || 86, 150)}>
          <SlidersHorizontal size={16} />
        </button>
        <button
          aria-label="Chia đôi màn hình"
          aria-pressed={split}
          onClick={() => {
            setSplit(!split);
            if (!chosen && rows[0]) pick([rows[0].id]);
          }}
        >
          <Columns size={16} />
        </button>
        {items.length > 0 && (
          <span>
            Hiển thị {offset + 1} - {offset + rows.length} / {items.length} bản ghi
          </span>
        )}
        {items.length > 50 && (
          <ListPagination currentPage={page} pageCount={Math.ceil(items.length / 50)} onPageChange={setPage} />
        )}
      </section>
      {error && <p role="alert">{error}</p>}
      <div className={css.panes}>
        <div className={css.scroll}>
          <table className={ui.table}>
            <thead>
              <tr>
                <th>
                  <FormCheckbox
                    label=""
                    aria-label="Chọn tất cả"
                    checked={all}
                    onChange={() => pick(all ? [] : rows.map((r) => r.id))}
                  />
                </th>
                {columns.map((c, i) => !hidden.includes(i) && <th key={c}>{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    show(e.clientX, e.clientY, r);
                  }}
                  onDoubleClick={() => {
                    if (manage) router.push(edit(r) as Route);
                    else {
                      setSplit(true);
                      pick([r.id]);
                    }
                  }}
                  onClick={() => {
                    if (split) pick([r.id]);
                  }}
                >
                  <td onClick={(e) => e.stopPropagation()}>
                    <FormCheckbox
                      label=""
                      aria-label={"Chọn " + r.title}
                      checked={picked.includes(r.id)}
                      onChange={(e) => pick(e.target.checked ? [...picked, r.id] : picked.filter((id) => id !== r.id))}
                    />
                  </td>
                  {[
                    <a
                      key="name"
                      href={manage ? edit(r) : undefined}
                      onClick={() => {
                        if (!manage) {
                          setSplit(true);
                          pick([r.id]);
                        }
                      }}
                    >
                      {r.title}
                    </a>,
                    "Hợp đồng lao động",
                    r.scannedAt ? day(r.scannedAt, true) : "--",
                    r.scannedAt ? "100%" : "0%",
                    day(r.version),
                    <span key="avatar" className={ui.avatar} title={r.editor}>
                      {r.editor.split(" ").at(-1)?.[0]}
                    </span>
                  ].map((cell, i) => !hidden.includes(i) && <td key={i}>{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <div className={ui.empty}>Không tìm thấy kết quả nào</div>}
        </div>
        {split && chosen && (
          <aside>
            <h3>{chosen.title}</h3>
            <p>{chosen.description}</p>
            <p>Thời gian nhận thông báo</p>
            {chosen.from || "--"} – {chosen.until || "--"}
            <p>{manage && <a href={edit(chosen)}>Sửa cảnh báo thông minh</a>}</p>
            {results && <a href={"/personnel/warnings?wid=" + chosen.id}>Chi tiết</a>}
          </aside>
        )}
      </div>
      {menu && (
        <div data-wmenu className={ui.rowMenu} style={{ left: menu.x, top: menu.y }}>
          {item ? (
            <>
              <a aria-disabled={!manage} href={manage ? edit(item) : undefined}>
                <PencilSimple size={16} />
                Sửa
              </a>
              {manage && (
                <button onClick={() => ask(item)}>
                  <Trash size={16} />
                  Xóa
                </button>
              )}
              <a aria-disabled={!create} href={create ? warningsPath + "/add?ID=" + encodeURIComponent(item.id) : undefined}>
                <Copy size={16} />
                Nhân bản
              </a>
              <a aria-disabled={!results} href={results ? "/personnel/warnings?wid=" + item.id : undefined}>
                <FileText size={16} />
                Chi tiết
              </a>
              <button onClick={() => show(menu.x, menu.y)}>
                <GearSix size={16} />
                Tùy chỉnh
              </button>
            </>
          ) : (
            columns.map((name, i) => (
              <FormCheckbox
                key={name}
                label={name}
                checked={!hidden.includes(i)}
                disabled={!i}
                onChange={(e) => hide(e.target.checked ? hidden.filter((x) => x !== i) : [...hidden, i])}
              />
            ))
          )}
        </div>
      )}
      <dialog className={css.dialog} ref={dialog}>
        <strong>Xác nhận</strong>
        <p>Bạn có chắc muốn xóa bản ghi này</p>
        <p>{target?.title}</p>
        <button
          className="primary-button"
          disabled={busy}
          onClick={() => {
            if (target)
              start(async () => {
                const r = await removeWarning(target.id);
                dialog.current?.close();
                if (!r.ok) fail(r.error);
                else {
                  pick([]);
                  setPage(1);
                  router.refresh();
                }
              });
          }}
        >
          Đồng ý
        </button>{" "}
        <button disabled={busy} onClick={() => dialog.current?.close()}>
          Hủy bỏ
        </button>
      </dialog>
    </main>
  );
}
