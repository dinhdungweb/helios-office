"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { RowActionConfiguration } from "@/components/ui/row-action-configuration";
import { FormCheckbox } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import {
  UploadSimple,
  ArrowSquareOut,
  Export,
  FileDownload,
  PencilSimple,
  Trash,
  LinkSimple,
  ListBullets,
  MagnifyingGlass,
  SlidersHorizontal,
  X,
  CaretRight,
  CaretDown,
} from "@/lib/icons";
import {
  getDeviceExportHistory,
  getContractExportHistory,
  getShiftPlanExportHistory,
  getRecentExports,
  removeExports,
  getExportAction,
  startExportAction,
  type DeviceExportEntry,
} from "@/lib/import-export-actions";
import styles from "./attendance-machines.module.css";
import { downloadContractFile } from "@/lib/download-contract-file";
import css from "./machine-tools.module.css";

export const machineColumns = [
  ["machineType", "Loại máy", "modelset"],
  ["creator", "Người tạo", "user"],
  ["created", "Ngày tạo", "date"],
  ["from", "Tải từ ngày", "date"],
  ["name", "Tên máy", "char"],
  ["code", "Mã máy", "char"],
  ["place", "Tên địa điểm", "char"],
  ["location", "Mã địa điểm", "char"],
  ["address", "IP/Domain máy chấm công", "char"],
  ["connection", "Tình trạng", "enum"],
  ["allow", "Cho phép", "enum"],
  ["status", "Trạng thái", "enum"],
  ["logs", "Số log", "integer"],
  ["people", "Số nhân sự", "integer"],
  ["employees", "Nhân sự", "char"],
  ["sync", "Thời gian tải cuối", "datetime"],
].map(([key, label, type]) => ({ key, label, type }));
const sorted = [...machineColumns].sort((a, b) => a.label.localeCompare(b.label, "vi"));
const fold = (v: string) =>
  v
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim();
function usePopover() {
  const ref = useRef<HTMLDivElement>(null);
  const [open, set] = useState(false);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) set(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        set(false);
        ref.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return { ref, open, set };
}

function Popup({
  title,
  close,
  children,
  drawer = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <ModalDialog
      ref={ref}
      title={title}
      className={drawer ? css.drawer : styles.editorDialog}
      onCancel={close}
      onCloseRequest={close}
    >
      {children}
    </ModalDialog>
  );
}

function ColumnPanel({
  columns,
  save,
  close,
  fields = machineColumns,
  defaults,
}: {
  columns: string[];
  save: (v: string[]) => void;
  close: () => void;
  fields?: typeof machineColumns;
  defaults: string[];
}) {
  const [q, search] = useState("");
  const drag = useRef<string | null>(null);
  const display = columns.flatMap((k) => fields.filter((c) => c.key === k));
  function move(key: string, idx: number) {
    const next = columns.filter((k) => k !== key);
    next.splice(Math.max(0, Math.min(idx, next.length)), 0, key);
    save(next);
  }
  const render = ({ key, label }: (typeof machineColumns)[number]) => {
    const i = columns.indexOf(key),
      shown = i >= 0;
    return fold(label).includes(fold(q)) ? (
      <div
        key={key}
        className={css.option}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (drag.current && shown) move(drag.current, i);
          drag.current = null;
        }}
      >
        {shown && (
          <button
            className={css.handle}
            draggable
            type="button"
            title="Kéo hoặc dùng phím lên, xuống để đổi vị trí"
            aria-label={"Đổi vị trí " + label}
            onDragStart={(e) => {
              drag.current = key;
              e.dataTransfer.setData("text/plain", key);
            }}
            onDragEnd={() => {
              drag.current = null;
            }}
            onKeyDown={(e) => {
              if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                e.preventDefault();
                move(key, i + (e.key === "ArrowUp" ? -1 : 1));
              }
            }}
          >
            ⠿
          </button>
        )}
        <button
          type="button"
          role="switch"
          aria-checked={shown}
          disabled={shown && columns.length === 1}
          onClick={() => save(shown ? columns.filter((k) => k !== key) : [...columns, key])}
        >
          {label}
          <i />
        </button>
      </div>
    ) : null;
  };
  return (
    <Popup drawer title="Trường hiển thị" close={close}>
      <div className={css.drawerBody}>
        <label>
          <input
            type="search"
            placeholder="Tìm kiếm trường"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <MagnifyingGlass size={17} />
        </label>
        <div className={css.stack}>
          <div>Hiển thị</div>
          {display.map(render)}
          <hr />
          <div>Đang ẩn</div>
          {fields.filter((c) => !columns.includes(c.key)).map(render)}
        </div>
        <button
          className="secondary-button"
          type="button"
          onClick={() => {
            save(defaults);
            search("");
          }}
        >
          Mặc định
        </button>
      </div>
    </Popup>
  );
}

export function MachinePreferences(props: {
  fields?: typeof machineColumns;
  sortFields?: typeof machineColumns;
  columns: string[];
  defaults: string[];
  save: (v: string[]) => void;
  sort: string;
  direction: string;
  change: (k: string) => void;
}) {
  const { ref, open, set } = usePopover();
  const [show, config] = useState(false);
  const [sorting, sort] = useState(false);
  return (
    <>
      <div ref={ref} className={css.wrap}>
        <button
          className="icon-button"
          type="button"
          title="Cài đặt danh sách: trường, sắp xếp ..."
          aria-label="Cài đặt danh sách"
          aria-expanded={open}
          onClick={() => {
            sort(false);
            set(!open);
          }}
        >
          <SlidersHorizontal size={17} />
        </button>
        {open && (
          <div className={css.menu}>
            <div className={css.wrap} onMouseEnter={() => sort(true)} onMouseLeave={() => sort(false)}>
              <button type="button" aria-expanded={sorting} onClick={() => sort(true)} onKeyDown={event => { if (event.key === "ArrowRight") sort(true); }}>
                <ListBullets size={16} />
                Sắp xếp danh sách
              </button>
              {sorting && (
                <div className={css.sub}>
                  {(props.sortFields ?? sorted).map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => {
                        set(false);
                        props.change(c.key);
                      }}
                    >
                      {c.label} {props.sort === c.key ? (props.direction === "asc" ? "↑" : "↓") : ""}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                set(false);
                config(true);
              }}
            >
              <ListBullets size={16} />
              Chọn cột hiển thị
            </button>
            {props.fields && props.columns.join() !== props.defaults.join() && (
              <button type="button" onClick={() => { props.save(props.defaults); set(false); }}>
                <X size={16} /> Bỏ chọn cột hiển thị
              </button>
            )}
          </div>
        )}
      </div>
      {show && <ColumnPanel {...props} close={() => config(false)} />}
    </>
  );
}

export function MachineDetails({
  automatic = false,
  id,
  edit,
  notify,
  children,
  flip,
  up,
}: {
  automatic?: boolean;
  id: string;
  edit: () => void;
  notify: (s: string) => void;
  children: ReactNode;
  flip: boolean;
  up: boolean;
}) {
  const [open, set] = useState(false);
  const url = (automatic ? "/user/attendance/timesheet/automatic?ruleId=" : "/user/attendance/devices?edit=") + encodeURIComponent(id);
  return (
    <div
      className={css.wrap}
      onMouseEnter={() => set(true)}
      onMouseLeave={() => set(false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") set(true);
        if (e.key === "ArrowLeft") set(false);
      }}
    >
      <button
        type="button"
        role="menuitem"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => set(true)}
      >
        {children}
        <CaretRight className={styles.menuArrow} size={15} />
      </button>
      {open && (
        <div role="menu" className={css.sub} data-flip={flip} data-up={up}>
          <button role="menuitem" type="button" onClick={edit}>
            <ArrowSquareOut size={16} />
            Xem chi tiết
          </button>
          <button
            role="menuitem"
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(new URL(url, window.location.origin).href);
                notify("Đã sao chép đường dẫn.");
              } catch {
                notify("Trình duyệt không cho sao chép đường dẫn.");
              }
            }}
          >
            <LinkSimple size={16} />
            Sao chép đường dẫn
          </button>
          <a role="menuitem" target="_blank" rel="noopener noreferrer" href={url}>
            <ArrowSquareOut size={16} />
            Mở tab mới
          </a>
        </div>
      )}
    </div>
  );
}

export function MachineImportMenu(){
  const {ref,open,set}=usePopover();
  return <div ref={ref} className={css.wrap}>
    <button type="button" aria-expanded={open} onClick={()=>set(!open)}><UploadSimple size={15}/> Import</button>
    {open&&<div className={css.menu} data-align="right">
      <Link href="/user/attendance/devices/import">Import máy chấm công</Link>
      <Link href="/user/attendance/devices/import?history=1">Xem lịch sử import máy chấm công</Link>
    </div>}
  </div>;
}
const historyUrl = "/user/attendance/devices?history=1";
const automaticFields = [
  ["employeeId", "Nhân sự", "obj"], ["startDate", "Bắt đầu", "date"], ["endDate", "Kết thúc", "date"],
  ["code", "Mã NV", "char"], ["fullName", "Họ và tên", "char"], ["department", "Phòng ban", "char"],
  ["position", "Vị trí", "char"], ["jobTitle", "Chức danh", "char"],
].map(([key, label, type]) => ({ key, label, type }));

export function MachineExport({ params, selection, automatic = false, className }: {
  params: Record<string, string>; selection: boolean; automatic?: boolean; className?: string;
}) {
  const [job, setJob] = useState("");
  const progressUrl = automatic
    ? `/user/attendance/timesheet/automatic?history=1&job=${encodeURIComponent(job)}` as const
    : `/user/attendance/devices?history=progress&job=${encodeURIComponent(job)}` as const;
  const columns = automatic ? automaticFields : machineColumns;
  const preference = automatic
    ? "/api/user-preferences/attendance.automatic.export-fields"
    : "/api/user-preferences/attendance.machine.export-fields";
  const history = automatic ? "/user/attendance/timesheet/automatic?history=1" : historyUrl;
  const { ref, open, set } = usePopover();
  const [state, change] = useState<"pick" | "started" | null>(null);
  const [fields, choose] = useState<string[]>([]);
  const [q, search] = useState("");
  const [busy, pending] = useState(false);
  const [error, warn] = useState("");
  const list = usePopover();
  const options = columns.filter((c) => fold(c.label).includes(fold(q)));
  const add = (key: string) => {
    choose((prev) => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
    search("");
    list.set(true);
  };
  const pickFields = async () => {
    set(false);
    pending(true);
    warn("");
    search("");
    try {
      const response = await fetch(preference, { cache: "no-store", signal: AbortSignal.timeout(4000) });
      const saved: unknown = response.ok ? (await response.json()).value : null;
      const allowed = new Set<string>(columns.map(c => c.key));
      choose(Array.isArray(saved) ? [...new Set(saved.filter(k => allowed.has(k)))] : []);
    } catch {
      choose([]);
    } finally {
      pending(false);
      change("pick");
    }
  };
  const start = async (custom: boolean) => {
    if (busy) return;
    set(false);
    warn("");
    pending(true);
    try {
      const res = await startExportAction(automatic ? "automatic-attendance" : "attendance-devices", {
        ...params,
        ...(custom ? { fields: JSON.stringify(fields) } : {}),
      });
      if (res.ok) {
        setJob(res.data.id);
        change("started");
        // Only save column keys after the server accepts the custom export.
        // Never persist selected record IDs or filters with the preference.
        if (custom) {
          void fetch(preference, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ value: fields }),
            keepalive: true,
          }).catch(() => {});
        }
      }
      else warn(res.error);
    } catch {
      warn("Không thể tạo file Excel. Vui lòng thử lại.");
    } finally {
      pending(false);
    }
  };
  const close = () => {
    change(null);
    warn("");
    list.set(false);
  };
  return (
    <div ref={ref} className={css.wrap}>
      <button type="button" className={className} disabled={busy} aria-expanded={open} onClick={() => set(!open)}>
        <Export size={15} /> Export
      </button>
      {open && (
        <div className={css.menu} data-align={selection ? "left" : "right"}>
          <button type="button" onClick={() => void start(false)}>
            Xuất tất cả
          </button>
          <button type="button" onClick={() => void pickFields()}>
            Chọn trường để export
          </button>
          <Link href={history}>Lịch sử export {automatic ? "Tự động chấm công" : "Máy chấm công"}</Link>
        </div>
      )}
      {state === "pick" && (
        <Popup title="Xuất danh sách" close={close}>
          <div className={css.picker}>
            <div ref={list.ref} className={css.combo}>
              <span>Chọn trường</span>
              {fields.map((key) => (
                <button type="button" key={key} onClick={() => choose(fields.filter((k) => k !== key))}>
                  {columns.find((c) => c.key === key)?.label}
                  <X size={13} />
                </button>
              ))}
              <input
                aria-label="Chọn trường"
                autoComplete="off"
                placeholder={fields.length ? "" : "Chọn nhiều"}
                value={q}
                onClick={() => list.set(true)}
                onChange={(e) => {
                  search(e.target.value);
                  list.set(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && options[0]) {
                    e.preventDefault();
                    add(options[0].key);
                  }
                }}
              />
              {!!fields.length && (
                <button type="button" aria-label="Xóa hết" onClick={() => choose([])}>
                  <X size={14} />
                </button>
              )}
              <button aria-label="Mở danh sách trường" type="button" onClick={() => list.set(!list.open)}>
                <CaretDown size={16} />
              </button>
              {list.open && (
                <div className={css.choices}>
                  {options.map((c) => (
                    <button type="button" key={c.key} aria-pressed={fields.includes(c.key)} onClick={() => add(c.key)}>
                      {c.label}
                      <small>{c.type}</small>
                    </button>
                  ))}
                  {!options.length && "Không còn trường phù hợp"}
                </div>
              )}
            </div>
            {error && <p role="alert">{error}</p>}
          </div>
          <footer className={styles.editorFooter}>
            <button className="secondary-button" type="button" onClick={close}>
              HỦY BỎ
            </button>
            <button
              className="primary-button"
              type="button"
              disabled={busy || !fields.length}
              onClick={() => void start(true)}
            >
              CẬP NHẬT
            </button>
          </footer>
        </Popup>
      )}
      {state === "started" && (
        <Popup title="Thông báo" close={close}>
          <div className={css.picker}>
            Quá trình xuất dữ liệu đang thực hiện. Bạn có thể tải file khi hoàn thành.
          </div>
          <footer className={styles.editorFooter}>
            <Link href={progressUrl}>Xem tiến trình</Link>
            <button className="secondary-button" type="button" onClick={close}>
              Thoát
            </button>
          </footer>
        </Popup>
      )}
      {!state && error && <span role="alert">{error}</span>}
    </div>
  );
}

const exportMenuEndpoint = "/api/user-preferences/attendance.export.row-actions";
const exportActions = {
  download: {label:"Tải xuống", Icon:FileDownload},
  edit: {label:"Sửa", Icon:PencilSimple},
  delete: {label:"Xóa", Icon:Trash},
};
type ExportAction = keyof typeof exportActions;
const defaultExportGroups: ExportAction[][] = [["download"], ["edit","delete"]];

function validExportGroups(value:unknown): value is ExportAction[][] {
  return Array.isArray(value) && value.length <= 8 &&
    value.every(group => Array.isArray(group) && group.every(key => typeof key === "string" && Object.hasOwn(exportActions,key))) &&
    new Set(value.flat()).size === value.flat().length;
}

export function MachineHistory({ progress = false, exportType, job, historyQuery }: { historyQuery?: string; progress?: boolean; exportType?: string; job?: string }) {
  const contracts = exportType === "contracts";
  // The history pages laid out like Trial's, with paging and the performer's avatar.
  const history = contracts || exportType === "shift-plans";
  const [rows, update] = useState<DeviceExportEntry[] | null>(null);
  const [groups,setGroups] = useState(defaultExportGroups);
  const [customizing,setCustomizing] = useState(false);
  useEffect(()=>{
    if (!progress) return;
    const controller = new AbortController();
    void fetch(exportMenuEndpoint,{signal:controller.signal,cache:"no-store"})
      .then(response=>response.ok ? response.json() : null)
      .then(data=>{if (!controller.signal.aborted && validExportGroups(data?.value)) setGroups(data.value);})
      .catch(()=>{ /* Use the default actions when preferences are unavailable. */ });
    return ()=>controller.abort();
  },[progress]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(100);
  const [selection, select] = useState<string[]>([]);
  const [pending, confirmRemoval] = useState<string[]>([]);
  const [removing, setRemoving] = useState(false);
  const [revision, reload] = useState(0);
  const selectable = rows?.filter(row => row.status !== "running").map(row => row.id) ?? [];
  const selected = selectable.filter(id => selection.includes(id));
  const changePage = (next: number) => {
    update(null);
    select([]);
    setMenu(null);
    setPage(next);
  };
  const [error, warn] = useState("");
  const [menu, setMenu] = useState<{id: string; x: number; y: number} | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const previous = document.activeElement;
    menuRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    const outside = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Tab") {
        setMenu(null);
        if (previous instanceof HTMLElement) previous.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
    };
  }, [menu]);
  useEffect(() => {
    let gone = false;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const res = progress ? await getRecentExports(page, exportType, job) : contracts ? await getContractExportHistory(page, historyQuery) : exportType === "shift-plans" ? await getShiftPlanExportHistory(page, historyQuery) : await getDeviceExportHistory();
        if (gone) return;
        if (!res.ok) {
          warn(res.error);
          return;
        }
        const data = res.data;
        const items = Array.isArray(data) ? data : data.items;
        if (!Array.isArray(data)) {
          if (page > 1 && !items.length) {
            setPage(Math.max(1, Math.ceil(data.total / data.limit)));
            return;
          }
          setTotal(data.total);
          setLimit(data.limit);
        }
        update(items);
        if (items.some((r) => r.status === "running")) timer = setTimeout(refresh, 2500);
      } catch {
        if (!gone) warn("Không tải được lịch sử export.");
      }
    };
    void refresh();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [progress, page, revision, exportType, contracts, job, historyQuery]);
  const remove = async () => {
    if (removing || !pending.length) return;
    setRemoving(true);
    warn("");
    try {
      const result = await removeExports(pending);
      if (!result.ok) warn(result.error);
      else {
        const ids = new Set(pending);
        update(previous => previous?.filter(row => !ids.has(row.id)) ?? null);
        select(previous => previous.filter(id => !ids.has(id)));
      }
    } catch {
      warn("Không xóa được file export.");
    } finally {
      confirmRemoval([]);
      setRemoving(false);
      reload(value => value + 1);
    }
  };
  const download = async (id: string) => {
    setMenu(null);
    warn("");
    try {
      if (contracts) return warn(await downloadContractFile(id));
      const res = await getExportAction(id);
      if (res.ok && res.data.downloadUrl) window.location.assign(res.data.downloadUrl);
      else warn(res.ok ? "File không còn khả dụng." : res.error);
    } catch {
      warn("Không tải được file.");
    }
  };
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit",
    ...(progress ? { second: "2-digit" } : {}),
  });
  const time = (v: string) => {
    const d = new Date(v);
    return progress ? date.format(d) + " " + clock.format(d) : clock.format(d) + " " + date.format(d);
  };
  const openMenu = (id: string, x: number, y: number) => setMenu({
    id, x: Math.max(4, Math.min(x, window.innerWidth - 244)),
    y: Math.max(4, Math.min(y, window.innerHeight - (progress ? 226 : 70))),
  });
  const columns = progress
    ? ["", "Tiêu đề", "Đối tượng", "Tiến trình", "Cập nhật cuối", "Người tạo"]
    : ["Bắt đầu", "Cập nhật", "Số bản ghi", "Trạng thái", "Tiến độ", "Người thực hiện"];
  return (
    <section className={styles.board} data-contract-history={history && !progress || undefined}>
      {(!progress || selected.length > 0 || total > 0) && <div className={styles.toolbar}>
        {progress || history ? selected.length ? <>
          <button type="button" onClick={() => select([])} aria-label="Bỏ chọn"><X size={16}/></button>
          <span>Đã chọn {selected.length} bản ghi</span>
          <button type="button" onClick={() => confirmRemoval(selected)}><Trash size={16}/> Xóa</button>
        </> : total > 0 ? <>
          <span>Hiển thị {(page - 1) * limit + 1} - {Math.min(page * limit, total)} / {total} bản ghi</span>
          {total > limit && <><span>Trang {page} / {Math.ceil(total / limit)}</span>
          <button type="button" disabled={page === 1} onClick={() => changePage(page - 1)}>Trang trước</button>
          <button type="button" disabled={page * limit >= total} onClick={() => changePage(page + 1)}>Trang sau</button></>}
        </> : null : rows?.length ? "Hiển thị 1 - " + rows.length + " / " + rows.length + " bản ghi" : null}
      </div>}
      {error && <p role="alert">{error}</p>}
      {!rows ? (
        !error && <p role="status">Đang tải…</p>
      ) : !rows.length ? (
        <p className={styles.empty}>Không tìm thấy kết quả nào</p>
      ) : (
        <div className={styles.tableArea}>
          <div className={styles.tableShell}>
            <table className={progress ? css.exportProgress : css.exportHistory}>
              <thead>
                <tr>
                  {columns.map(
                    (label) => (
                      <th key={label}>{label || <FormCheckbox aria-label="Chọn tất cả file trên trang"
                        label={<span className="sr-only">Chọn tất cả</span>} disabled={!selectable.length}
                        checked={!!selected.length && selected.length === selectable.length}
                        onChange={e => select(e.target.checked ? selectable : [])}/>}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} tabIndex={(r.status === "ready" && r.available !== false) || (progress && r.status === "failed") ? 0 : undefined}
                    onContextMenu={e => {
                      if (r.available === false || r.status !== "ready" && !(progress && r.status === "failed")) return;
                      e.preventDefault();
                      openMenu(r.id, e.clientX, e.clientY);
                    }}
                    onDoubleClick={() => { if (history && r.status === "ready" && r.available !== false) void download(r.id); }}
                    onKeyDown={e => {
                      if (history && e.key === "Enter" && e.target === e.currentTarget && r.status === "ready" && r.available !== false) {
                        e.preventDefault();
                        void download(r.id);
                        return;
                      }
                      if (r.available === false || (r.status !== "ready" && !(progress && r.status === "failed")) || !(e.key === "ContextMenu" || (e.shiftKey && e.key === "F10"))) return;
                      e.preventDefault();
                      const box = e.currentTarget.getBoundingClientRect();
                      openMenu(r.id, box.left + 60, box.top + 30);
                    }}>
                    {progress ? <>
                      <td><FormCheckbox aria-label={"Chọn file " + r.title + " " + time(r.createdAt)}
                        label={<span className="sr-only">Chọn file</span>} disabled={r.status === "running"}
                        checked={selected.includes(r.id)}
                        onChange={e => select(e.target.checked ? [...selected, r.id] : selected.filter(id => id !== r.id))}/></td>
                      <td>{r.rowCount == null ? "" : r.rowCount + " bản ghi "}{r.title} ngày {date.format(new Date(r.createdAt))}.</td>
                      <td>{r.title}</td>
                      <td>{r.status === "ready" ? "100%" : r.status === "failed" ? "Thất bại" : "Đang xử lý"}</td>
                      <td>{time(r.finishedAt ?? r.createdAt)}</td>
                    </> : <>
                    <td>{time(r.createdAt)}</td>
                    <td>{time(r.finishedAt ?? r.createdAt)}</td>
                    <td>{r.rowCount ?? "—"}</td>
                    <td>
                      {history && r.status === "ready" && (contracts || !r.available) ? <>Hoàn thành{(r.deleted ?? r.available === false) && <span className={css.expired}> (Đã xoá file)</span>}</> : r.status === "ready" ? (
                        <button
                          className={styles.textLink}
                          type="button"
                          onClick={() => void download(r.id)}
                          title="Tải file"
                        >
                          <FileDownload size={15} /> Hoàn thành
                        </button>
                      ) : r.status === "failed" ? (
                        history ? "Lỗi" : "Thất bại"
                      ) : (
                        history ? "Đang chờ" : "Đang xử lý"
                      )}
                    </td>
                    <td>{r.status === "ready" ? "100%" : "—"}</td>
                    </>}
                    <td>{history && r.createdBy.displayName ?
                      <span className={css.contractAuthor} title={r.createdBy.displayName} aria-label={r.createdBy.displayName}>
                        {r.createdBy.displayName.trim().split(/\s+/).at(-1)?.[0]?.toUpperCase()}
                      </span> : r.createdBy.displayName || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {menu && <div className={styles.context} role="menu" ref={menuRef} style={{left: menu.x, top: menu.y}}>
        {progress ? <>
          {groups.map((group,index)=>group.length>0 && <div key={index} className={styles.contextGroup}>
            {group.map(key=>{
              const {label,Icon}=exportActions[key];
              const status=rows?.find(row=>row.id===menu.id)?.status;
              const disabled=key==="edit" || (key==="download" ? status!=="ready" : !status || status==="running");
              return <button key={key} type="button" role="menuitem" disabled={disabled} onClick={()=>{
                if(key==="download") void download(menu.id);
                if(key==="delete"){confirmRemoval([menu.id]);setMenu(null);}
              }}><Icon size={16}/>{label}</button>;
            })}
          </div>)}
          <button type="button" role="menuitem" className={styles.customizeAction} onClick={()=>{setMenu(null);setCustomizing(true);}}>
            <SlidersHorizontal size={16}/>Tùy chỉnh
          </button>
        </> : <button type="button" role="menuitem" disabled={rows?.find(r=>r.id===menu.id)?.status!=="ready"} onClick={()=>void download(menu.id)}>
          <FileDownload size={16}/>Tải lại
        </button>}
      </div>}
      {progress && customizing && <div className={styles.exportConfig}><RowActionConfiguration title="Tùy chỉnh tác vụ chuột phải File export"
        groups={groups} defaults={defaultExportGroups} actions={exportActions} endpoint={exportMenuEndpoint}
        onClose={()=>setCustomizing(false)} onDone={setGroups}/></div>}
      {pending.length > 0 && <Popup title="Xác nhận" close={() => { if (!removing) confirmRemoval([]); }}>
        <p className={styles.notice}>Bạn có chắc muốn xóa {pending.length === 1 ? "bản ghi này" : pending.length + " bản ghi đã chọn"}?</p>
        <footer className={styles.editorFooter}>
          <button type="button" className="primary-button" disabled={removing} onClick={() => void remove()}>Đồng ý</button>
          <button type="button" className="secondary-button" disabled={removing} onClick={() => confirmRemoval([])}>Hủy bỏ</button>
        </footer>
      </Popup>}
    </section>
  );
}
