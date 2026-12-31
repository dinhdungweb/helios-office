"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ModalDialog, StateBlock } from "@/components/ui/primitives";
import { ListPagination } from "@/components/ui/list-pagination";
import { deleteLocationAction, locationHistoryAction, saveLocationAction } from "@/lib/attendance-location-actions";
import type {
  AttendanceLocationData,
  AttendanceLocationRecord as Place,
  LocationHistoryRow,
  LocationTargets
} from "@/lib/attendance-location-api";
import { cells, headers, placeDraft, titles, widths, type PlaceKind } from "@/lib/attendance-place-format";
import { PlusCircle, FileImport, FileDownload, DotsThree, MagnifyingGlass, CaretDown } from "@/lib/icons";
import { PlaceEditor, type Editor } from "./attendance-place-editor";
import { PlaceImport } from "./attendance-place-import";
import styles from "./shift-settings-board.module.css";
import s from "./attendance-places.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

type Data = Extract<AttendanceLocationData, { source: "api" }>;
type Menu = { left: number; top: number; item?: Place; status?: boolean };
type Popup = { mode: "delete" | "history"; item: Place };
const limit = 50;
const names: Record<string, string> = {
  code: "Mã",
  name: "Địa điểm",
  type: "Loại địa chỉ",
  ssid: "Tên Wifi",
  bssid: "BSSID",
  bssids: "BSSID",
  ipRanges: "Địa chỉ IP",
  ddnsHost: "Tên miền DDNS",
  ddnsAddresses: "IP đồng bộ",
  ddnsError: "Lỗi DDNS",
  latitude: "Vĩ độ",
  longitude: "Kinh độ",
  radiusMeters: "Bán kính (m)",
  employeeIds: "Nhân sự",
  departmentIds: "Phòng ban",
  note: "Ghi chú",
  status: "Trạng thái",
  workplaceId: "Nơi làm việc"
};

function activityText(field: string, value: unknown, data: Data): string {
  if (Array.isArray(value)) return value.map((v) => activityText(field, v, data)).join(", ") || "—";
  if (value === null || value === undefined || value === "") return "—";
  if (field === "status") return value === "active" ? "Hoạt động" : "Tạm dừng";
  if (field === "workplaceId") return data.workplaces.find((w) => w.id === value)?.name ?? "Đã lưu";
  if (field === "departmentIds" || field === "employeeIds") {
    const key: keyof LocationTargets = field === "departmentIds" ? "departments" : "employees";
    return data.targets[key].find((t) => t.id === value)?.name ?? "Ngoài danh sách";
  }
  return String(value);
}

function DdnsStatus({ item }: { item: Place }) {
  const active = item.status === "active";
  const issue = active && (item.ddnsError || (item.ddnsStale && "Quá hạn đồng bộ. Kiểm tra tiến trình nền."));
  const checked = item.ddnsCheckedAt && new Date(item.ddnsCheckedAt).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short"
  });
  return (
    <div className={s.ddnsStatus}>
      <span>DDNS · {item.ddnsHost}</span>
      {issue ? <span className={s.ddnsError} role="alert">{issue} IP tạm ngưng.</span> :
        <span>{active ? item.ddnsAddresses?.join("; ") || "Chờ đồng bộ" : "Tạm dừng"}</span>}
      {checked ? <span>Kiểm tra lúc {checked}</span> : null}
    </div>
  );
}

function PlacePopup({ popup, close, refresh, data }: { popup: Popup; close: () => void; refresh: () => void; data: Data }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [history, setHistory] = useState<LocationHistoryRow[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const deleting = popup.mode === "delete";
  useEffect(() => {
    let live = true;
    const el = ref.current;
    el?.showModal();
    if (!deleting)
      void locationHistoryAction(popup.item.id)
        .then((rows) => {
          if (live) setHistory(rows);
        })
        .catch(() => {
          if (live) setError("Không tải được lịch sử hoạt động.");
        });
    return () => {
      live = false;
      el?.close();
    };
  }, [deleting, popup.item.id]);
  async function remove() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await deleteLocationAction(popup.item.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      close();
      refresh();
    } catch {
      setError("Không xác nhận được kết quả. Hãy tải lại danh sách.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <ModalDialog
      ref={ref}
      className={styles.editor + " " + s.dialog + " " + (deleting ? s.confirm : "")}
      title={deleting ? "Xác nhận" : "Lịch sử hoạt động"}
      onCloseRequest={() => {
        if (!busy) close();
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      <div className={s.body}>
        {deleting ? (
          <p>
            Bạn có chắc chắn muốn xóa <strong>{popup.item.name}</strong>?
          </p>
        ) : history?.length ? (
          history.map((entry) => (
            <section className={s.activity} key={entry.id}>
              <strong>{entry.actor}</strong> · {entry.action.endsWith(".create") ? "Tạo mới" : entry.action.endsWith(".ddns") ? "Đồng bộ DDNS" : "Cập nhật"} ·{" "}
              {new Date(entry.createdAt).toLocaleString("vi-VN")}
              {entry.changes
                .filter((c) => c.field !== "bssid" || !entry.changes.some((x) => x.field === "bssids"))
                .map((c) => (
                  <div key={c.field}>
                    {names[c.field] ?? c.field} · {activityText(c.field, c.before, data)} →{" "}
                    {activityText(c.field, c.after, data)}
                  </div>
                ))}
            </section>
          ))
        ) : !error ? (
          <p className={s.empty}>{history ? "Chưa có hoạt động" : "Đang tải…"}</p>
        ) : null}
        {error ? (
          <div className={s.error} role="alert">
            {error}
          </div>
        ) : null}
      </div>
      <footer className={s.footer}>
        <button type="button" className="secondary-button" disabled={busy} onClick={close}>
          {deleting ? "Hủy bỏ" : "Đóng"}
        </button>
        {deleting ? (
          <button type="button" className="primary-button" disabled={busy} onClick={() => void remove()}>
            Đồng ý
          </button>
        ) : null}
      </footer>
    </ModalDialog>
  );
}

function PlaceBoard({ data, kind, view }: { data: Data; kind: PlaceKind; view: string }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [menu, setMenu] = useState<Menu>();
  const [popup, setPopup] = useState<Popup>();
  const [editor, setEditor] = useState<Editor>();
  const area = useRef<HTMLDivElement>(null);
  const watchDdns = kind === "wifi" && !view && data.locations.some(item => item.status === "active" && item.ddnsHost);
  useEffect(() => {
    if (!watchDdns) return;
    const refreshVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = window.setInterval(refreshVisible, 60_000);
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [router, watchDdns]);
  const switchTo = (tab: PlaceKind, next = "") =>
    router.push(`/user/attendance/settings/locations?tab=${tab}${next ? "&view=" + next : ""}`, { scroll: false });
  const refresh = () => {
    setSelected([]);
    router.refresh();
  };
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("vi");
    return data.locations
      .filter((p) => (p.type === "gps") === (kind === "gps"))
      .map((item) => ({ item, values: cells(item, data.targets) }))
      .filter(({ item, values }) => !q || [...values, item.ddnsHost, ...(item.ddnsAddresses ?? [])].join(" ").toLocaleLowerCase("vi").includes(q));
  }, [kind, query, data]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / limit));
  const safePage = Math.min(page, pageCount);
  const offset = (safePage - 1) * limit;
  const rows = filtered.slice(offset, offset + limit);
  const checkAll = !!rows.length && rows.every((r) => selected.includes(r.item.id));
  const selection = filtered.filter((r) => selected.includes(r.item.id));
  function showMenu(x: number, y: number, item?: Place) {
    setError("");
    setMenu({
      item,
      left: Math.max(4, Math.min(window.innerWidth - (item ? 248 : 338), x)),
      top: Math.max(4, Math.min(window.innerHeight - (item ? 226 : 135), y))
    });
  }
  useEffect(() => {
    if (!menu) return;
    const dismiss = () => setMenu(undefined);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", escape);
    window.addEventListener("resize", dismiss);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("resize", dismiss);
    };
  }, [menu]);
  async function exportRows() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { placeWorkbook } = await import("@/lib/attendance-place-workbook");
      const bytes = await placeWorkbook(
        kind,
        (selection.length ? selection : filtered).map((r) => r.item),
        data.targets
      );
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = titles[kind] + ".xlsx";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setError("Không xuất được tệp Excel.");
    } finally {
      setBusy(false);
    }
  }
  async function updateStatus(item: Place, status: Place["status"]) {
    setMenu(undefined);
    if (busy || status === item.status) return;
    setBusy(true);
    try {
      const result = await saveLocationAction(item.id, { ...placeDraft(kind, item), status });
      if (result.ok) refresh();
      else setError(result.error);
    } catch {
      setError("Không cập nhật được trạng thái.");
    } finally {
      setBusy(false);
    }
  }
  const workingWithFiles = view === "import" || view === "imports";
  const fileTools = (
    <>
      <button className={styles.tool} onClick={() => void exportRows()} disabled={busy}>
        <FileDownload size={15} />
        Export
      </button>
      <button
        className={styles.tool}
        disabled={busy}
        aria-haspopup="menu"
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          showMenu(box.right - 330, box.bottom);
        }}
      >
        <FileImport size={15} />
        Import
      </button>
    </>
  );
  const fileOptions = (
    <>
      <button onClick={() => switchTo(kind, "import")}>Import {titles[kind].toLowerCase()}</button>
      <button onClick={() => switchTo(kind, "imports")}>Xem lịch sử import {titles[kind].toLowerCase()}</button>
    </>
  );
  if (workingWithFiles)
    return (
      <div className={styles.shiftPage + " " + s.places}>
        <header className={styles.header + " " + s.fileHeader}>
          <h2>{view === "imports" ? "Lịch sử import Chấm công GPS/Wifi" : "Import chấm công gps/wifi"}</h2>
          <div className={styles.tools}>{fileTools}</div>
        </header>
        {menu ? (
          <div className={styles.scrim} onClick={() => setMenu(undefined)}>
            <div className={styles.context + " " + s.importMenu} role="menu" style={{ left: menu.left, top: menu.top }}>
              {fileOptions}
            </div>
          </div>
        ) : null}
        {error ? (
          <p className={s.error} role="alert">
            {error}
          </p>
        ) : null}
        <section className={styles.panel + " " + s.filePanel + " " + (view === "imports" ? s.logs : "")}>
          <PlaceImport
            kind={kind}
            targets={data.targets}
            history={view === "imports"}
            close={() => switchTo(kind)}
            refresh={refresh}
          />
        </section>
      </div>
    );
  const current = menu?.item;
  return (
    <div className={styles.shiftPage + " " + s.places}>
      <section className={styles.panel}>
        <header className={styles.header + " " + s.header}>
          <nav className={s.tabs} aria-label="Phương thức chấm công">
            {(["gps", "wifi"] as const).map((tab) => (
              <button
                type="button"
                key={tab}
                aria-current={kind === tab ? "page" : undefined}
                className={styles.tab}
                onClick={() => switchTo(tab)}
              >
                {titles[tab]}
              </button>
            ))}
          </nav>
            <button
              className={styles.tool}
              style={{ marginLeft: "auto" }}
              aria-label="Tìm kiếm"
              aria-expanded={search}
              onClick={() => {
                setSearch(!search);
                setQuery("");
                setPage(1);
              }}
            >
              <MagnifyingGlass size={15} />
            </button>
          <ToolbarMenu className={styles.tools}>
            <button className={styles.tool} onClick={() => setEditor({ mode: "new" })} disabled={busy}>
              <PlusCircle size={15} />
              Tạo mới
            </button>
            {fileTools}
          </ToolbarMenu>
        </header>
        {search ? (
          <input
            type="search"
            autoFocus
            className={s.search}
            aria-label="Tìm địa điểm"
            placeholder="Tìm kiếm"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected([]);
              setPage(1);
            }}
          />
        ) : null}
        {error ? (
          <div className={s.error} role="alert">
            {error}
          </div>
        ) : null}
        <div className={styles.tableShell} ref={area}>
          <table className={styles.table + " " + s.table} style={{ minWidth: widths[kind].reduce((a, b) => a + b, 0) }}>
            <colgroup>
              {widths[kind].map((w, i) => (
                <col key={i} style={{ width: w }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th className={styles.check}>
                  <input
                    aria-label="Chọn tất cả trên trang"
                    type="checkbox"
                    checked={checkAll}
                    disabled={!rows.length}
                    onChange={() =>
                      setSelected(
                        checkAll
                          ? selected.filter((id) => !rows.some((r) => r.item.id === id))
                          : [...new Set([...selected, ...rows.map((r) => r.item.id)])]
                      )
                    }
                  />
                </th>
                {headers[kind].map((h, i) => (
                  <th key={h} style={{ minWidth: widths[kind][i + 1] }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ item, values }) => (
                <tr
                  key={item.id}
                  tabIndex={0}
                  aria-selected={selected.includes(item.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    showMenu(e.clientX, e.clientY, item);
                  }}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter") setEditor({ mode: "edit", record: item });
                    if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
                      e.preventDefault();
                      const box = e.currentTarget.getBoundingClientRect();
                      showMenu(box.left + 48, box.bottom, item);
                    }
                  }}
                  onDoubleClick={() => setEditor({ mode: "edit", record: item })}
                >
                  <td className={styles.check}>
                    <input
                      type="checkbox"
                      aria-label={"Chọn " + item.name}
                      checked={selected.includes(item.id)}
                      onChange={() =>
                        setSelected(
                          selected.includes(item.id) ? selected.filter((id) => id !== item.id) : [...selected, item.id]
                        )
                      }
                    />
                    <button
                      type="button"
                      className={s.more}
                      aria-label={"Thao tác " + item.name}
                      onClick={(e) => {
                        const box = e.currentTarget.getBoundingClientRect();
                        showMenu(box.left, box.bottom, item);
                      }}
                    >
                      <DotsThree size={18} />
                    </button>
                  </td>
                  {values.map((value, i) => (
                    <td key={headers[kind][i]} title={kind === "wifi" && i === 3 && item.ddnsHost ? item.ddnsHost : String(value)}>
                      {i === (kind === "gps" ? 1 : 0) ? (
                        <button type="button" className={s.name} onClick={() => setEditor({ mode: "edit", record: item })}>
                          {value || item.name}
                        </button>
                      ) : kind === "wifi" && i === 3 && item.ddnsHost ? (
                        <>
                          {item.type === "wifi" ? value : null}
                          <DdnsStatus item={item} />
                        </>
                      ) : (
                        value
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length ? <div className={s.empty}>Không tìm thấy kết quả nào</div> : null}
        </div>
        <footer className={styles.footer + " " + s.paging}>
          <span>
            Hiển thị {rows.length ? offset + 1 : 0} - {offset + rows.length} / {filtered.length} bản ghi
          </span>
          {pageCount > 1 ? (
            <ListPagination
              ariaLabel="Trang địa điểm"
              currentPage={safePage}
              pageCount={pageCount}
              onPageChange={(n) => {
                setPage(n);
                area.current?.scrollTo(0, 0);
              }}
            />
          ) : null}
        </footer>
      </section>
      {menu ? (
        <div
          className={styles.scrim}
          onClick={() => setMenu(undefined)}
          onContextMenu={(e) => {
            e.preventDefault();
            setMenu(undefined);
          }}
        >
          <div
            className={styles.context + " " + (!current ? s.importMenu : "")}
            style={{ left: menu.left, top: menu.top }}
            role="menu"
          >
            {!current ? (
              fileOptions
            ) : menu.status ? (
              <>
                {(["active", "inactive"] as const).map((state) => (
                  <button key={state} disabled={current.status === state} onClick={() => void updateStatus(current, state)}>
                    {state === "active" ? "Hoạt động" : "Tạm dừng"}
                  </button>
                ))}
              </>
            ) : (
              <>
                <button onClick={() => setEditor({ mode: "edit", record: current })}>Sửa</button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenu({ ...menu, status: true });
                  }}
                >
                  Trạng thái <CaretDown size={12} />
                </button>
                <button onClick={() => setPopup({ mode: "delete", item: current })}>Xóa</button>
                <button onClick={() => setEditor({ mode: "clone", record: current })}>Nhân bản</button>
                <button onClick={() => setPopup({ mode: "history", item: current })}>Lịch sử hoạt động</button>
              </>
            )}
          </div>
        </div>
      ) : null}
      {editor ? (
        <PlaceEditor data={data} kind={kind} editor={editor} close={() => setEditor(undefined)} refresh={refresh} />
      ) : null}
      {popup ? <PlacePopup data={data} popup={popup} close={() => setPopup(undefined)} refresh={refresh} /> : null}
    </div>
  );
}

export function AttendanceLocationBoard({ data }: { data: AttendanceLocationData }) {
  const params = useSearchParams();
  const kind = params.get("tab") === "wifi" ? "wifi" : "gps";
  const view = params.get("view") ?? "";
  if (data.source === "unavailable")
    return (
      <StateBlock tone="error" title="Chưa tải được điểm chấm công">
        {data.error}
      </StateBlock>
    );
  return <PlaceBoard data={data} key={kind + view} kind={kind} view={view} />;
}
