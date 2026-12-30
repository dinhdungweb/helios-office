"use client";
import { createContext, Fragment, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ModalDialog } from "@/components/ui/primitives";
import { CaretDown, CaretUp, CaretRight, CaretLeft, Plus, X } from "@/lib/icons";
import { CollapseButton } from "./collapse-button";
import {
  readArrangement,
  moveSlot,
  cardNames,
  actionNames,
  type Arrangement,
  type DisplayMode,
} from "./profile-display";
import css from "./admin-profile.module.css";

const initial = { layout: readArrangement("layout"), actions: readArrangement("actions") };
const Context = createContext<{
  layout: Arrangement;
  actions: Arrangement;
  configure?: (mode: DisplayMode, allowed?: string[]) => void;
}>(initial);
export function useProfileSettings() {
  return useContext(Context);
}
const path = (mode: DisplayMode) => "/api/user-preferences/profile.admin." + mode;
export function ProfileSettings({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [preferences, set] = useState(initial);
  const [edit, start] = useState<{ mode: DisplayMode; allowed?: string[] } | null>(null);
  const [loaded, ready] = useState(false);
  const [failure, fail] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    async function read(mode: DisplayMode) {
      const res = await fetch(path(mode), { cache: "no-store" });
      if (!res.ok) throw Error();
      return readArrangement(mode, (await res.json()).value);
    }
    Promise.all([read("layout"), read("actions")])
      .then(([layout, actions]) => {
        if (alive) {
          set({ layout, actions });
          ready(true);
        }
      })
      .catch(() => {
        if (alive) fail(true);
      });
    return () => {
      alive = false;
    };
  }, [enabled]);
  if (!enabled) return children;
  return (
    <Context.Provider value={{ ...preferences, configure: (mode, allowed) => start({ mode, allowed }) }}>
      {children}
      {edit &&
        createPortal(
          <SettingsDialog
            mode={edit.mode}
            allowed={edit.allowed}
            initial={loaded ? preferences[edit.mode] : null}
            failure={failure}
            close={() => start(null)}
            save={async (value) => {
              const res = await fetch(path(edit.mode), {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ value }),
              });
              if (!res.ok) throw Error();
              set((current) => ({ ...current, [edit.mode]: value }));
              start(null);
            }}
          />,
          document.body,
        )}
    </Context.Provider>
  );
}
function SettingsDialog({
  mode,
  initial,
  allowed,
  close,
  save,
  failure,
}: {
  mode: DisplayMode;
  initial: Arrangement | null;
  allowed?: string[];
  close: () => void;
  save: (draft: Arrangement) => Promise<void>;
  failure: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [change, set] = useState<Arrangement | null>(null);
  const draft = change ?? initial;
  const [error, fail] = useState(false);
  const [busy, saving] = useState(false);
  const layout = mode === "layout";
  const labels = layout ? cardNames : actionNames;
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  const cancel = () => {
    if (!busy) close();
  };
  return (
    <ModalDialog
      title={layout ? "Sắp xếp bố cục" : "Tùy chỉnh tác vụ chi tiết Hồ sơ nhân sự"}
      ref={ref}
      className={css.dialog}
      style={{ width: layout ? 1030 : 640 }}
      onCloseRequest={cancel}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <div className={css.body}>
        {failure ? (
          <p role="alert">Không đọc được tùy chỉnh. Vui lòng tải lại trang.</p>
        ) : !draft ? (
          <p>Đang tải…</p>
        ) : (
          <>
            <p>Kéo thả hoặc dùng các nút mũi tên để sắp xếp. Thay đổi chỉ áp dụng cho tài khoản của bạn.</p>
            <div className={layout ? css.columns : css.groups}>
              {draft.groups.map((group, i) => {
                const visible = group.filter(
                  (id) => !draft.hidden.includes(id) && (!allowed || allowed.includes(id)),
                );
                const addable = draft.hidden.filter((id) => !allowed || allowed.includes(id));
                return (
                  <section
                    key={i}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      set(moveSlot(draft, e.dataTransfer.getData("text/plain"), i));
                    }}
                  >
                    <strong>
                      {layout ? "Cột " : "Nhóm "}
                      {i + 1}
                    </strong>
                    {visible.map((id, j) => {
                      const move = (col: number, before?: string) => set(moveSlot(draft, id, col, before));
                      const action = (name: string, icon: ReactNode, callback: () => void, disabled = false) => (
                        <button
                          type="button"
                          className="icon-button"
                          disabled={disabled}
                          aria-label={name + " " + labels[id]}
                          title={name}
                          onClick={callback}
                        >
                          {icon}
                        </button>
                      );
                      return (
                        <div
                          className={css.slot}
                          key={id}
                          draggable
                          onDragStart={(e) => e.dataTransfer.setData("text/plain", id)}
                          onDrop={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            moveItem(e.dataTransfer.getData("text/plain"));
                          }}
                        >
                          <span>{labels[id]}</span>
                          {action(
                            "Chuyển lên",
                            <CaretUp size={14} />,
                            () => (j === 0 ? move(i - 1) : move(i, visible[j - 1])),
                            !j && (!i || layout),
                          )}
                          {action(
                            "Chuyển xuống",
                            <CaretDown size={14} />,
                            () =>
                              j === visible.length - 1
                                ? move(i + 1, draft.groups[i + 1]?.[0])
                                : move(i, visible[j + 2]),
                            j === visible.length - 1 && (layout || i === draft.groups.length - 1),
                          )}
                          {layout && action("Chuyển sang trái", <CaretLeft size={14} />, () => move(i - 1), !i)}
                          {layout &&
                            action("Chuyển sang phải", <CaretRight size={14} />, () => move(i + 1), i === 2)}
                          {action(
                            "Ẩn",
                            <X size={14} />,
                            () => set({ ...draft, hidden: [...draft.hidden, id] }),
                            id === "info",
                          )}
                        </div>
                      );
                      function moveItem(source: string) {
                        if (draft && visible.length && (!allowed || allowed.includes(source)))
                          set(moveSlot(draft, source, i, id));
                      }
                    })}
                    {addable.length > 0 && (
                      <select
                        aria-label={(layout ? "Thêm thẻ vào cột " : "Thêm tác vụ vào nhóm ") + (i + 1)}
                        value=""
                        onChange={(e) => {
                          const id = e.target.value;
                          set({ ...moveSlot(draft, id, i), hidden: draft.hidden.filter((x) => x !== id) });
                        }}
                      >
                        <option value="">{layout ? "+ Thẻ" : "+ Tác vụ"}</option>
                        {addable.map((id) => (
                          <option key={id} value={id}>
                            {labels[id]}
                          </option>
                        ))}
                      </select>
                    )}
                  </section>
                );
              })}
            </div>
            {!layout && draft.groups.length < 15 && (
              <button
                className="secondary-button"
                type="button"
                onClick={() => set({ ...draft, groups: [...draft.groups, []] })}
              >
                <Plus size={15} />
                Thêm nhóm
              </button>
            )}
          </>
        )}
        {error && <p role="alert">Chưa lưu được tùy chỉnh. Vui lòng thử lại.</p>}
      </div>
      <footer className={css.footer}>
        <button
          type="button"
          className="secondary-button"
          disabled={!draft || busy}
          onClick={() => set(readArrangement(mode))}
        >
          Mặc định
        </button>
        <button
          type="button"
          className="primary-button"
          disabled={!draft || busy}
          onClick={() => {
            if (!draft) return;
            saving(true);
            fail(false);
            void save(draft).catch(() => {
              saving(false);
              fail(true);
            });
          }}
        >
          Cập nhật
        </button>
        <button type="button" className="secondary-button" disabled={busy} onClick={cancel}>
          Hủy bỏ
        </button>
      </footer>
    </ModalDialog>
  );
}
export function AdminOverviewGrid({ panels }: { panels: Record<string, ReactNode> }) {
  const { layout } = useProfileSettings();
  return (
    <section className="employee-profile-grid" aria-label="Tổng quan hồ sơ nhân sự">
      {layout.groups.map((group, i) => (
        <div className="employee-profile-column" key={i}>
          {group
            .filter((id) => !layout.hidden.includes(id))
            .map((id) => (
              <Fragment key={id}>{panels[id]}</Fragment>
            ))}
        </div>
      ))}
    </section>
  );
}
export function AdminSkills({ children, leave }: { children: ReactNode; leave: ReactNode }) {
  const [annual, show] = useState(false);
  return (
    <section className="employee-profile-panel" aria-label="Kỹ năng làm việc và phép năm">
      <header className="employee-profile-panel-header">
        <div className={css.tabs}>
          <button type="button" aria-pressed={!annual} onClick={() => show(false)}>
            Kỹ năng làm việc
          </button>
          {leave && (
            <button type="button" aria-pressed={annual} onClick={() => show(true)}>
              Phép năm
            </button>
          )}
        </div>
        <CollapseButton label={annual ? "Phép năm" : "Kỹ năng làm việc"} />
      </header>
      <div className={css.content}>{annual && leave ? leave : children}</div>
    </section>
  );
}
