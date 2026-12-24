"use client";

import { useState, useEffect, useRef, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { X, MagnifyingGlass, Columns, Plus, GearSix, Copy, Trash } from "@/lib/icons";
import { ContractMetric, MetricSettings, Preview, MetricQuickFilter } from "./contract-metric";
import { metricKeys, metricKey } from "@/lib/contract-preferences";
import { getContractMetrics, type ContractMetrics, deleteContractAction } from "@/lib/contract-actions";
import {
  shapes,
  readBoard,
  reshape,
  widgetKeys,
  actionNames,
  defaults,
  moveItem,
  parseLayout,
  type Area
} from "@/lib/contract-preferences";
import { normalizeContract } from "@/lib/contract-layout";
import css from "./contract-preferences.module.css";

function subscribe(fn: () => void) {
  window.addEventListener("storage", fn);
  window.addEventListener("contract-layout", fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener("contract-layout", fn);
  };
}
function useStoredLayout(account: string, area: Area) {
  const key = "contracts." + account + "." + area + ".v1";
  const raw = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    () => null
  );
  return {
    raw,
    save: (rows: unknown) => {
      try {
        localStorage.setItem(key, JSON.stringify(rows));
        window.dispatchEvent(new Event("contract-layout"));
        return true;
      } catch {
        return false;
      }
    }
  };
}
export function useLayout(account: string, area: Area) {
  const { raw, save } = useStoredLayout(account, area);
  return { groups: parseLayout(area, raw), save };
}
function Sheet({
  title,
  children,
  footer,
  close,
  mode = "editor",
  busy = false
}: {
  title: string;
  children: ReactNode;
  footer: ReactNode;
  close: () => void;
  mode?: "editor" | "drawer" | "confirm";
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = ref.current;
    panel?.showModal();
    return () => panel?.close();
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      aria-label={title}
      className={css.sheet}
      data-mode={mode}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (!busy && e.target === e.currentTarget) {
          const rect = e.currentTarget.getBoundingClientRect();
          if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) close();
        }
      }}
    >
      <header>
        {title}
        <button type="button" aria-label="Đóng" disabled={busy} onClick={close}>
          <X size={17} />
        </button>
      </header>
      <div className={css.body}>{children}</div>
      <footer>{footer}</footer>
    </dialog>,
    document.body
  );
}

export function ConfirmContractDelete({
  row,
  close,
  done
}: {
  row: { id: string; code: string | null; updatedAt?: string };
  close: () => void;
  done?: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const router = useRouter();
  return (
    <Sheet
      title="Xác nhận"
      mode="confirm"
      busy={busy}
      close={close}
      footer={
        <>
          <button
            type="button"
            className={css.primary}
            disabled={busy}
            onClick={() =>
              start(async () => {
                const result = await deleteContractAction(row.id, row.updatedAt ?? "");
                if (!result.ok) {
                  setError(result.error);
                  return;
                }
                close();
                if (done) done();
                else router.replace("/apps/personnel-contract-contract");
                router.refresh();
              })
            }
          >
            {busy ? "Đang xóa…" : "Đồng ý"}
          </button>
          <button type="button" disabled={busy} onClick={close}>
            Hủy bỏ
          </button>
        </>
      }
    >
      Bạn có chắc muốn xóa bản ghi này<div className={css.code}>{row.code}</div>
      {error && <p role="alert">{error}</p>}
    </Sheet>
  );
}

function Grip({ label, move }: { label: string; move: (step: number) => void }) {
  return (
    <button
      type="button"
      className={css.grip}
      aria-label={"Di chuyển " + label}
      title="Kéo để sắp xếp hoặc dùng phím mũi tên lên, xuống"
      onKeyDown={(e) => {
        if (["ArrowUp", "ArrowDown"].includes(e.key)) {
          e.preventDefault();
          move(e.key === "ArrowUp" ? -1 : 1);
        }
      }}
    >
      ⠿
    </button>
  );
}
export function ColumnDrawer({
  columns,
  active,
  save,
  reset,
  close
}: {
  columns: readonly (readonly [string, number])[];
  active: number[];
  save: (ids: number[]) => void;
  reset: () => void;
  close: () => void;
}) {
  const [q, search] = useState("");
  const drag = useRef<number | null>(null);
  const move = (key: number, index: number) => {
    const next = active.filter((x) => x !== key);
    next.splice(Math.max(0, index), 0, key);
    save(next);
  };
  return (
    <Sheet
      title="Trường hiển thị"
      close={close}
      mode="drawer"
      footer={
        <button type="button" onClick={reset}>
          Mặc định
        </button>
      }
    >
      <label className={css.search}>
        <input aria-label="Tìm kiếm trường" placeholder="Tìm kiếm trường" value={q} onChange={(e) => search(e.target.value)} />
        <MagnifyingGlass size={17} />
      </label>
      {[active, columns.map((_, i) => i).filter((i) => !active.includes(i))].map((ids, g) => (
        <section key={g}>
          <h3>{g ? "Đang ẩn" : "Hiển thị"}</h3>
          {ids
            .filter((id) => normalizeContract(columns[id][0]).includes(normalizeContract(q)))
            .map((id) => {
              const name = columns[id][0];
              return (
                <div
                  key={id}
                  className={css.field}
                  draggable={!g}
                  onDragStart={() => {
                    drag.current = id;
                  }}
                  onDragEnd={() => {
                    drag.current = null;
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!g && drag.current !== null) move(drag.current, active.indexOf(id));
                    drag.current = null;
                  }}
                >
                  {!g && <Grip label={name} move={(delta) => move(id, active.indexOf(id) + delta)} />}
                  <label>
                    {name}
                    <input
                      type="checkbox"
                      checked={!g}
                      disabled={!g && active.length === 1}
                      onChange={() => save(g ? [...active, id] : active.filter((i) => i !== id))}
                    />
                  </label>
                </div>
              );
            })}
        </section>
      ))}
    </Sheet>
  );
}
export function LayoutEditor({ area, account, close }: { area: Exclude<Area, "widgets">; account: string; close: () => void }) {
  const { groups, save } = useLayout(account, area);
  const [rows, set] = useState(groups);
  const [pick, open] = useState(-1);
  const [error, report] = useState(false);
  const drag = useRef<{ id?: string; section: number } | null>(null);

  const hidden = defaults[area].flat().filter((id) => !rows.flat().includes(id));
  const drop = (section: number, index: number) => {
    const src = drag.current;
    if (!src) return;
    if (src.id) set(moveItem(rows, src.id, section, index));
    else {
      const copy = rows.slice();
      copy.splice(section, 0, ...copy.splice(src.section, 1));
      set(copy);
    }
    drag.current = null;
  };
  return (
    <Sheet
      title={"Tùy chỉnh tác vụ " + (area === "detail" ? "chi tiết" : "chuột phải") + " Hợp đồng lao động"}
      close={close}
      footer={
        <>
          <button
            type="button"
            onClick={() => {
              set(defaults[area]);
              open(-1);
            }}
          >
            Mặc định
          </button>
          <button
            type="button"
            className={css.primary}
            onClick={() => {
              if (save(rows)) close();
              else report(true);
            }}
          >
            Cập nhật
          </button>
        </>
      }
    >
      {rows.map((row, i) => (
        <section
          className={css.section}
          key={i}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            drop(i, row.length);
          }}
        >
          <header
            draggable
            onDragStart={() => {
              drag.current = { section: i };
            }}
            onDragEnd={() => {
              drag.current = null;
            }}
          >
            {
              <Grip
                label={"Section " + (i + 1)}
                move={(step) => {
                  drag.current = { section: i };
                  drop(Math.max(0, i + step), 0);
                }}
              />
            }
            {"Section " + (i + 1)}
            <button type="button" className={css.pick} onClick={() => open(i === pick ? -1 : i)}>
              + {"Tác vụ"}
            </button>
            {
              <button
                type="button"
                aria-label={"Xóa Section " + (i + 1)}
                disabled={rows.length === 1}
                onClick={() => {
                  set(rows.filter((_, n) => i !== n));
                  open(-1);
                }}
              >
                <X size={15} />
              </button>
            }
          </header>
          {pick === i && (
            <div className={css.available}>
              <strong>{"Tác vụ chưa hiển thị"}</strong>
              {hidden.length === 0
                ? "Tất cả tác vụ đã được sắp xếp."
                : hidden.map((id) => (
                    <button
                      type="button"
                      key={id}
                      onClick={() => {
                        set(moveItem(rows, id, i, row.length));
                        open(-1);
                      }}
                    >
                      {actionNames[id]}
                    </button>
                  ))}
            </div>
          )}
          {row.map((id, j) => (
            <div
              key={id}
              draggable
              className={css.item}
              onDragStart={() => {
                drag.current = { section: i, id };
              }}
              onDragEnd={() => {
                drag.current = null;
              }}
              onDrop={(e) => {
                if (drag.current?.id) {
                  e.preventDefault();
                  e.stopPropagation();
                  drop(i, j);
                }
              }}
            >
              <Grip label={actionNames[id]} move={(step) => set(moveItem(rows, id, i, j + step))} />
              {actionNames[id]}
              <select
                aria-label={"Chuyển " + actionNames[id]}
                value={i}
                onChange={(e) => {
                  const to = Number(e.target.value);
                  set(moveItem(rows, id, to, rows[to].length));
                }}
              >
                {rows.map((_, k) => (
                  <option key={k} value={k}>
                    {"Section " + (k + 1)}
                  </option>
                ))}
              </select>
              {id !== "general" && (
                <button
                  type="button"
                  aria-label={"Ẩn " + actionNames[id]}
                  onClick={() => set(rows.map((r) => r.filter((x) => x !== id)))}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          ))}
        </section>
      ))}
      {rows.length < 15 && (
        <button type="button" className={css.pick} onClick={() => set([...rows, []])}>
          Tạo section mới
        </button>
      )}
      {error && <p role="alert">Không thể lưu tùy chỉnh trên trình duyệt này.</p>}
    </Sheet>
  );
}
function MetricMenu({
  label,
  col,
  count,
  edit,
  move,
  duplicate,
  remove
}: {
  label: string;
  col: number;
  count: number;
  edit: () => void;
  move: (n: number) => void;
  duplicate: () => void;
  remove: () => void;
}) {
  const [pos, show] = useState<{ top: number; left: number } | null>(null);
  const [moving, setMoving] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!pos) return;
    const close = () => show(null);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        close();
        trigger.current?.focus();
      }
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close);
    };
  }, [pos]);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={css.gear}
        title="Cài đặt"
        aria-label={"Cài đặt " + label}
        aria-expanded={!!pos}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setMoving(false);
          show({ top: Math.max(4, Math.min(window.innerHeight - 212, r.bottom + 3)), left: Math.max(4, r.right - 240) });
        }}
      >
        <GearSix size={17} />
      </button>
      {pos &&
        createPortal(
          <div
            className={css.menuShade}
            onClick={(e) => {
              if (e.target === e.currentTarget) show(null);
            }}
          >
            <div className={css.widgetMenu} style={pos} onClick={() => show(null)}>
              {moving ? (
                Array.from({ length: count }, (_, i) => (
                  <button type="button" key={i} disabled={col === i} onClick={() => move(i)}>
                    Cột {i + 1}
                  </button>
                ))
              ) : (
                <>
                  <button type="button" onClick={edit}>
                    <GearSix size={16} />
                    Cài đặt
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMoving(true);
                    }}
                  >
                    <Columns size={16} />
                    Di chuyển
                  </button>
                  <button type="button" onClick={duplicate}>
                    <Copy size={16} />
                    Nhân bản
                  </button>
                  <button type="button" onClick={remove}>
                    <Trash size={16} />
                    Xoá
                  </button>
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export function ContractPanels({
  account,
  contractId,
  panels
}: {
  account: string;
  contractId: string;
  panels: Record<string, ReactNode>;
}) {
  const { raw, save } = useStoredLayout(account, "widgets");
  const current = readBoard(raw);
  const [draft, set] = useState<typeof current | null>(null);
  const [popup, show] = useState<"shape" | "widget" | null>(null);
  const [search, find] = useState("");
  const [error, report] = useState(false);
  const drag = useRef("");
  const { rows, shape, settings } = draft ?? current;
  const [stats, setStats] = useState(false);
  const [placing, placeWidget] = useState("");
  const [configure, editMetric] = useState("");
  const [quick, setQuick] = useState<Record<string, import("@/lib/contract-preferences").Rule[]>>({});
  const [revision, refresh] = useState(0);
  const [loaded, setMetrics] = useState<{ key: string; data: ContractMetrics | null }>();
  const query = JSON.stringify(
    rows
      .flat()
      .filter((id) => metricKeys.includes(metricKey(id)))
      .map((id) => {
        const { source, mine, groups, mode, column } = settings?.[id] ?? {};
        const menu = quick[id]?.filter((r) => settings?.[id]?.menuFields?.includes(r.field));
        return { id, source, mine, groups, mode, column, menu };
      })
  );
  const requestKey = JSON.stringify([account, contractId, revision, query]);
  const metrics = loaded?.key === requestKey ? loaded.data : undefined;
  useEffect(() => {
    if (query === "[]") return;
    let live = true;
    const items = JSON.parse(query);
    async function load() {
      const data: ContractMetrics = {};
      for (let i = 0; i < items.length; i += 48) {
        const res = await getContractMetrics(items.slice(i, i + 48));
        if (!res.ok) return null;
        if (!live) return null;
        Object.assign(data, res.data);
      }
      return data;
    }
    void load()
      .catch(() => null)
      .then((data) => {
        if (live) setMetrics({ key: requestKey, data });
      });
    return () => {
      live = false;
    };
  }, [query, requestKey]);
  const panel = (id: string) =>
    metricKeys.includes(metricKey(id)) ? (
      <>
        {!!settings?.[id]?.menuFields?.length && !draft && (
          <MetricQuickFilter fields={settings[id].menuFields!} apply={(rules) => setQuick((v) => ({ ...v, [id]: rules }))} />
        )}
        <ContractMetric id={metricKey(id)} widget={id} config={settings?.[id]} data={metrics} />
      </>
    ) : (
      panels[id]
    );
  const title = (id: string) => settings?.[id]?.label || actionNames[metricKey(id)];
  function drop(i: number, j: number) {
    if (!placing) return;
    change(moveItem(rows, placing, i, j));
    placeWidget("");
  }

  const change = (next: string[][]) => set({ shape, settings, rows: next });
  const cancel = () => {
    set(null);
    placeWidget("");
    editMetric("");
    show(null);
    report(false);
    find("");
  };
  useEffect(() => {
    const edit = (e: Event) => {
      if ((e as CustomEvent).detail === contractId) {
        setQuick({});
        set(readBoard(raw));
      }
    };
    window.addEventListener("contract-layout-edit", edit);
    return () => window.removeEventListener("contract-layout-edit", edit);
  }, [raw, contractId]);
  useEffect(() => {
    if (!draft) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (configure) editMetric("");
        else if (placing) placeWidget("");
        else if (popup) show(null);
        else cancel();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [draft, popup, placing, configure]);
  const place = (i: number, j: number) => {
    if (drag.current) {
      change(moveItem(rows, drag.current, i, j));
      drag.current = "";
    }
  };
  const top = "top" in shape ? shape.top : 0;
  const grid = top ? "repeat(12,minmax(0,1fr))" : shape.ratios.map((n) => "minmax(0," + n + "fr)").join(" ");
  return (
    <>
      {draft && (
        <div className={css.tools}>
          <button
            type="button"
            className={css.show}
            aria-expanded={popup === "widget"}
            onClick={() => show(popup === "widget" ? null : "widget")}
          >
            <Plus size={15} />
            Widget
          </button>
          <button
            type="button"
            aria-label="Bố cục"
            title="Bố cục"
            aria-expanded={popup === "shape"}
            onClick={() => show(popup === "shape" ? null : "shape")}
          >
            <Columns size={18} />
          </button>
          <button
            type="button"
            onClick={() => {
              set(readBoard(null));
              show(null);
            }}
          >
            Mặc định
          </button>
          <button type="button" onClick={cancel}>
            Hủy bỏ
          </button>
          <button
            type="button"
            className={css.apply}
            onClick={() => {
              if (save({ shape: shape.name, rows, settings })) cancel();
              else report(true);
            }}
          >
            Cập nhật
          </button>
          {error && <span role="alert">Không lưu được bố cục.</span>}
          {placing && <span role="status">Ấn Esc để huỷ</span>}
          {configure && (
            <MetricSettings
              id={metricKey(configure)}
              config={settings?.[configure]}
              canRegister={
                loaded?.data?.[configure] !== undefined &&
                (settings?.[configure]?.source === "insurance" ||
                  (!settings?.[configure]?.source && configure.startsWith("insurance")))
              }
              refresh={() => refresh((n) => n + 1)}
              close={() => editMetric("")}
              save={(v) => {
                set({ shape, rows, settings: { ...settings, [configure]: v } });
                editMetric("");
              }}
            />
          )}
          {popup === "shape" && (
            <section className={css.shapes} aria-label="Chia cột">
              {shapes.map((option) => (
                <button
                  key={option.name}
                  type="button"
                  aria-pressed={option.name === shape.name}
                  onClick={() => {
                    const n = "top" in option ? option.top : 0;
                    const stats = rows.flat().filter((id) => metricKeys.includes(metricKey(id)));
                    const body = rows.map((r) => r.filter((id) => !stats.includes(id))).filter((r) => r.length);
                    const next = reshape(body, option.ratios.length - n);
                    if (!n) next[0].unshift(...stats);
                    set({
                      shape: option,
                      settings,
                      rows: [...Array.from({ length: n }, (_, k) => stats.filter((_, idx) => idx % n === k)), ...next]
                    });
                    show(null);
                  }}
                >
                  <span style={"top" in option ? { display: "grid", gridTemplateColumns: "repeat(12,1fr)" } : undefined}>
                    {option.ratios.map((ratio, k) => (
                      <i
                        key={k}
                        style={
                          "top" in option
                            ? {
                                gridColumn:
                                  "span " +
                                  (k < option.top
                                    ? 12 / option.top
                                    : (12 * ratio) / option.ratios.slice(option.top).reduce((a, b) => a + b, 0))
                              }
                            : { flex: ratio }
                        }
                      />
                    ))}
                  </span>
                  {option.name}
                </button>
              ))}
            </section>
          )}
          {popup === "widget" && (
            <section className={css.palette}>
              <header>
                Thêm widget
                <button type="button" aria-label="Đóng" onClick={() => show(null)}>
                  <X size={16} />
                </button>
              </header>
              <div>
                <button type="button" aria-pressed={!stats} onClick={() => setStats(false)}>
                  Widget hệ thống
                </button>
                <button type="button" aria-pressed={stats} onClick={() => setStats(true)}>
                  Widget thống kê
                </button>
                <input aria-label="Tìm kiếm widget" placeholder="Tìm kiếm" value={search} onChange={(e) => find(e.target.value)} />
              </div>
              {stats ? (
                <>
                  <h4>NHÂN SỰ</h4>
                  <section className={css.catalog}>
                    {metricKeys
                      .filter((id) => normalizeContract(actionNames[id]).includes(normalizeContract(search)))
                      .map((id) => (
                        <button
                          type="button"
                          key={id}
                          onClick={() => {
                            let key = id;
                            for (let n = 1; rows.flat().includes(key); n++) key = id + "#" + n;
                            placeWidget(key);
                            show(null);
                          }}
                        >
                          <Preview id={id} />
                          {actionNames[id]}
                        </button>
                      ))}
                  </section>
                </>
              ) : (
                widgetKeys
                  .filter((id) => !metricKeys.includes(id))
                  .filter((id) => normalizeContract(actionNames[id]).includes(normalizeContract(search)))
                  .map((id) => {
                    const added = rows.flat().includes(id);
                    return (
                      <article key={id}>
                        <div>
                          {actionNames[id]}
                          <small>1, 2, 3 cột</small>
                        </div>
                        <button
                          type="button"
                          aria-label={(added ? "Đã thêm " : "Thêm ") + actionNames[id]}
                          disabled={added}
                          onClick={() => {
                            change(moveItem(rows, id, 0, rows[0].length));
                            show(null);
                          }}
                        >
                          {added ? "ĐÃ THÊM" : "THÊM"}
                        </button>
                      </article>
                    );
                  })
              )}
            </section>
          )}
        </div>
      )}
      <div
        className={"admin-group-detail-layout personnel-contract-detail-layout " + css.board}
        style={{ "--ct-grid": grid } as React.CSSProperties}
        data-default-columns={shape === shapes[3] && !draft}
        data-editing={!!draft}
      >
        {rows.map((row, i) => (
          <div
            key={i}
            style={
              top
                ? ({
                    "--ct-span": i < top ? 12 / top : (12 * shape.ratios[i]) / shape.ratios.slice(top).reduce((a, b) => a + b, 0)
                  } as React.CSSProperties)
                : undefined
            }
            className={
              i ? "admin-group-detail-side personnel-contract-detail-side" : "admin-group-detail-main personnel-contract-detail-main"
            }
            onDragOver={(e) => {
              if (draft) e.preventDefault();
            }}
            onDrop={(e) => {
              if (draft) {
                e.preventDefault();
                place(i, row.length);
              }
            }}
          >
            {draft && placing && (
              <button type="button" className={css.drop} onClick={() => drop(i, 0)}>
                Thả widget vào đây
              </button>
            )}
            {row.map((id, j) =>
              draft ? (
                <section
                  key={id}
                  className={css.block}
                  draggable
                  onDragStart={() => {
                    drag.current = id;
                  }}
                  onDragEnd={() => {
                    drag.current = "";
                  }}
                  onDrop={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    place(i, j);
                  }}
                >
                  {metricKeys.includes(metricKey(id)) ? (
                    <MetricMenu
                      label={title(id)}
                      col={i}
                      count={rows.length}
                      edit={() => editMetric(id)}
                      move={(n) => change(moveItem(rows, id, n, rows[n].length))}
                      remove={() => change(rows.map((group) => group.filter((x) => x !== id)))}
                      duplicate={() => {
                        let key = metricKey(id);
                        for (let n = 1; rows.flat().includes(key); n++) key = metricKey(id) + "#" + n;
                        set({
                          shape,
                          rows: moveItem(rows, key, i, j + 1),
                          settings: settings?.[id] ? { ...settings, [key]: settings[id] } : settings
                        });
                      }}
                    />
                  ) : (
                    <header>
                      <Grip label={title(id)} move={(step) => change(moveItem(rows, id, i, j + step))} />
                      {title(id)}
                      <select
                        aria-label={"Chuyển " + actionNames[id]}
                        value={i}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          change(moveItem(rows, id, n, rows[n].length));
                        }}
                      >
                        {rows.map((_, k) => (
                          <option key={k} value={k}>
                            Cột {k + 1}
                          </option>
                        ))}
                      </select>
                      {!["general", "discussion", "files"].includes(id) && (
                        <button
                          type="button"
                          aria-label={"Ẩn " + title(id)}
                          onClick={() => change(rows.map((group) => group.filter((x) => x !== id)))}
                        >
                          <X size={15} />
                        </button>
                      )}
                    </header>
                  )}
                  <div inert>{panel(id) ?? <p>Không có dữ liệu</p>}</div>
                </section>
              ) : (
                <div key={id} className={css.widget}>
                  {panel(id)}
                </div>
              )
            )}
          </div>
        ))}
      </div>
    </>
  );
}

export function PendingContracts({
  requests
}: {
  requests: import("@/lib/personnel-contract-directory-api").ContractOptions["pending"];
}) {
  const [open, show] = useState(false);
  return (
    <>
      <button type="button" className={css.waiting} onClick={() => show(true)}>
        Chờ duyệt ({requests.length})
      </button>
      {open && (
        <Sheet title="Hợp đồng chờ duyệt" close={() => show(false)} footer={null}>
          {requests.map((r) => (
            <a key={r.id} className={css.pending} href={"/user/requests/detail?id=" + encodeURIComponent(r.id)}>
              <strong>
                {r.code || r.number} · {r.employee}
              </strong>
              <span>
                {r.approvalStatus || "Chờ duyệt"} · {r.step}
              </span>
              {r.approvers?.length ? <span>{r.approvers.join(", ")}</span> : null}
              {!r.sourceId && <span>Chờ hiệu lực</span>}
            </a>
          ))}
        </Sheet>
      )}
    </>
  );
}
