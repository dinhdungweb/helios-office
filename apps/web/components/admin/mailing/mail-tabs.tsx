"use client";
import { cloneElement, type ReactElement, useEffect, useRef, useState } from "react";
import { FormCheckbox, FormSwitch } from "@/components/ui/form-controls";
import { CaretDown, FileText, Lock, List, MagicWand, PencilSimple, Trash, X } from "@/lib/icons";
import { Field, Modal, Section, Select } from "./mail-form";
import {
  paths as basePaths,
  links as baseLinks,
  resendPath,
  type Area,
  type History,
  type Template,
} from "./mail-types";
import { historyUrl, readView } from "./history-view";
import css from "./mail.module.css";

const links = { ...baseLinks, resend: "Tự động gửi lại" };
const paths = { ...basePaths, resend: resendPath };
type Target = keyof typeof paths;
type Condition = { field: string; op: string; value: string };
type Tab = { id: string; label: string; enabled: boolean; base: string; target: Target; groups: Condition[][] };
const subjects = ["Liên hệ", "Cơ hội", "Khách hàng", "Hồ sơ nhân sự", "Kênh tuyển dụng", "Báo giá"];
const status = ["Email đã gửi", "Thành công", "Gửi bị lỗi"];
const historyKeys = ["", "sent", "failed"];
const templateFields: Record<string, string> = {
  name: "Tên email mẫu",
  object: "Đối tượng",
  subject: "Tiêu đề email",
  topic: "Chủ đề",
  html: "Nội dung",
  by: "Người tạo",
  date: "Ngày tạo",
  today: "Ngày hiện tại",
};
const historyFields: Record<string, string> = {
  date: "Gửi lúc",
  by: "Người gửi",
  subject: "Tiêu đề",
  provider: "Loại tài khoản",
  status: "Trạng thái",
  today: "Ngày hiện tại",
};
const custom = (id: string) => id.startsWith("tab-");
const areas = Object.keys(paths) as Target[];
function defaults(area: Area): Tab[] {
  const names = area === "mail_template" ? ["Tất cả", ...subjects] : area === "mail_histories" ? status : [];
  return names.map((label, i) => ({
    id: area === "mail_template" ? (i ? "obj-" + i : "") : historyKeys[i],
    label,
    enabled: i === 0 || area === "mail_histories",
    base: "",
    target: area,
    groups: [],
  }));
}
function readTabs(area: Area, raw: unknown) {
  const remaining = new Map(defaults(area).map((t) => [t.id, t]));
  const tabs: Tab[] = [];
  if (Array.isArray(raw))
    for (const t of raw.slice(0, 50)) {
      if (!t || typeof t.id !== "string" || tabs.some((x) => x.id === t.id)) continue;
      const fixed = remaining.get(t.id);
      if (fixed) {
        tabs.push({ ...fixed, enabled: (area === "mail_template" && !t.id) || t.enabled === true });
        remaining.delete(t.id);
      } else if (
        /^tab-[\w-]{1,50}$/.test(t.id) &&
        typeof t.label === "string" &&
        areas.includes(t.target) &&
        typeof t.base === "string" &&
        Array.isArray(t.groups) &&
        t.groups.length <= 8 &&
        t.groups.every(
          (g: unknown) =>
            Array.isArray(g) &&
            g.length <= 10 &&
            g.every((c) => c && typeof c.field === "string" && typeof c.op === "string" && typeof c.value === "string"),
        )
      ) {
        tabs.push({
          id: t.id,
          target: t.target,
          label: t.label.slice(0, 100),
          enabled: t.enabled === true,
          base: t.base,
          groups: t.groups,
        });
      }
    }
  return [...tabs, ...remaining.values()];
}
function localDay(d: Date) {
  return new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 10);
}
function matches(t: Template, tab: Tab) {
  const base = custom(tab.id) ? tab.base : tab.id;
  if (base && t.object !== subjects[Number(base.slice(4)) - 1]) return false;
  const groups = tab.groups.filter((g) => g.length);
  return (
    !groups.length ||
    groups.some((g) =>
      g.every(({ field, op, value }) => {
        if (field === "date") {
          if (!t.createdAt) return false;
          const date = localDay(new Date(t.createdAt)),
            day = value === "today" ? localDay(new Date()) : value;
          return op === "before" ? date < day : op === "after" ? date > day : date === day;
        }
        const text = String(t[field as keyof Template] || "")
          .replace(/<[^>]*>/g, "")
          .toLocaleLowerCase("vi");
        return op === "contains"
          ? text.includes(value.toLocaleLowerCase("vi"))
          : text === value.toLocaleLowerCase("vi");
      }),
    )
  );
}
export function useMailTabs(area: Area, active: string, admin: boolean) {
  const [tabs, set] = useState(() => defaults(area));
  const [ready, loaded] = useState(false);
  const [error, fail] = useState("");
  const url = "/api/user-preferences/mail.tabs." + area;
  useEffect(() => {
    if (!admin || area === "system_mail") return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal, cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!controller.signal.aborted) {
          set(readTabs(area, data.value));
          loaded(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) fail("Không tải được tùy chỉnh tabs. Vui lòng tải lại trang.");
      });
    return () => controller.abort();
  }, [admin, area, url]);
  const tab = tabs.find((t) => t.id === active && t.target === area);
  const match = (t: Template) => !active || !admin || (!!tab && matches(t, tab));
  return { tabs, set, ready, error, url, match, active, area };
}
type Layout = ReturnType<typeof useMailTabs>;
function tabUrl(target: Target, id: string) {
  return paths[target] + (id ? "?filter=" + encodeURIComponent(id) : "");
}
export function MailTabs({
  view,
  layout,
  items,
  history,
  providers,
  people,
}: {
  view?: string;
  layout: Layout;
  items: Template[];
  history: History | null;
  providers: string[];
  people: string[];
}) {
  const { area, active, tabs, ready, error, url } = layout;
  const [draft, edit] = useState<Tab[] | null>(null);
  const [form, write] = useState<Tab | null>(null);
  const [busy, wait] = useState(false),
    [message, notify] = useState("");
  const [open, toggle] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef(-1);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) toggle(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") toggle(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const entries = tabs.map((t) => {
    const count =
      t.target !== area
        ? undefined
        : history
          ? [history.sent + history.failed, history.sent, history.failed][historyKeys.indexOf(t.id)]
          : area === "mail_template"
            ? items.filter((i) => matches(i, t)).length
            : undefined;
    return (
      <a
        key={t.id}
        href={
          history && t.target === area
            ? historyUrl(t.id, readView(view))
            : tabUrl(t.target, t.target === area ? t.id : t.base)
        }
        data-current={active === t.id}
        aria-current={active === t.id ? "page" : undefined}
      >
        {t.label}
        {count !== undefined ? " (" + count + ")" : ""}
      </a>
    );
  });
  async function save(next: Tab[]) {
    if (busy || !ready) return;
    wait(true);
    notify("");
    const response = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: next }),
    }).catch(() => null);
    wait(false);
    if (!response?.ok) {
      notify("Không lưu được tùy chỉnh tabs.");
      return;
    }
    layout.set(next);
    edit(null);
    if (active && !next.some((t) => t.id === active && t.enabled && t.target === area)) location.assign(paths[area]);
    else if (custom(active)) location.reload();
  }
  function move(from: number, to: number) {
    if (!draft || from < 0 || to < 0 || to >= draft.length || from === to) return;
    const next = [...draft];
    next.splice(to, 0, next.splice(from, 1)[0]);
    edit(next);
  }
  return (
    <>
      <div ref={root} className={css.tabs}>
        <button aria-label="Menu Email" aria-expanded={open} onClick={() => toggle(!open)}>
          <List size={16} />
        </button>
        {history ? (
          <HistoryTabs entries={entries.filter((_, i) => tabs[i].enabled)} active={active} />
        ) : (
          <div className={css.tabStrip}>{entries.filter((_, i) => tabs[i].enabled)}</div>
        )}
        {open && (
          <div className={css.menu}>
            {entries.filter((_, i) => tabs[i].enabled)}
            <hr />
            <button
              onClick={() => {
                toggle(false);
                edit(tabs);
                notify("");
              }}
            >
              <MagicWand size={16} />
              Tùy chỉnh
            </button>
          </div>
        )}
      </div>
      {draft && !form && (
        <Modal
          title={"Tùy chỉnh tabs " + links[area]}
          close={() => {
            if (!busy) edit(null);
          }}
        >
          <div className={css.tabRows}>
            {draft.length === 0 && (
              <div className={css.noTabs}>
                <FileText size={28} />
                Không có dữ liệu
              </div>
            )}
            {draft.map((tab, i) => (
              <div
                key={tab.id}
                draggable
                onDragStart={() => {
                  drag.current = i;
                }}
                onDragEnd={() => {
                  drag.current = -1;
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  move(drag.current, i);
                }}
              >
                <button
                  aria-label={"Di chuyển " + tab.label}
                  title="Kéo hoặc dùng phím lên xuống"
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                      e.preventDefault();
                      move(i, i + (e.key === "ArrowUp" ? -1 : 1));
                    }
                  }}
                >
                  ⠿
                </button>
                <span>{tab.label}</span>
                {custom(tab.id) && (
                  <>
                    <button aria-label={"Sửa " + tab.label} onClick={() => write(tab)}>
                      <PencilSimple size={15} />
                    </button>
                    <button aria-label={"Xóa " + tab.label} onClick={() => edit(draft.filter((t) => t !== tab))}>
                      <Trash size={15} />
                    </button>
                  </>
                )}
                {area === "mail_template" && !tab.id && <Lock size={16} />}
                <FormSwitch
                  label=""
                  aria-label={tab.label}
                  checked={tab.enabled}
                  disabled={area === "mail_template" && !tab.id}
                  onChange={() => edit(draft.map((t) => (t === tab ? { ...t, enabled: !t.enabled } : t)))}
                />
              </div>
            ))}
          </div>
          {(message || error) && <p role="alert">{message || error}</p>}
          <footer>
            <button
              disabled={!ready || busy}
              className={css.light}
              style={{ marginRight: "auto" }}
              onClick={() => edit(defaults(area))}
            >
              Mặc định
            </button>
            <button
              className={css.light}
              disabled={!ready || busy || draft.length >= 50}
              onClick={() =>
                write({
                  id: "tab-" + crypto.randomUUID(),
                  label: "",
                  enabled: true,
                  base: "",
                  target: area,
                  groups: initialGroups(area),
                })
              }
            >
              Thêm tab
            </button>
            <button className={css.primary} disabled={!ready || busy} onClick={() => void save(draft)}>
              Cập nhật
            </button>
          </footer>
        </Modal>
      )}
      {form && draft && (
        <TabEditor
          {...{ area, form, write, people, providers }}
          editing={draft.some((t) => t.id === form.id)}
          save={(next) => {
            edit(
              draft.some((t) => t.id === next.id) ? draft.map((t) => (t.id === next.id ? next : t)) : [...draft, next],
            );
            write(null);
          }}
        />
      )}
    </>
  );
}
const blank = (field: string): Condition => ({
  field: field === "today" ? "date" : field,
  value: field === "today" ? "today" : "",
  op: ["subject", "name", "html"].includes(field) ? "contains" : "eq",
});
function initialGroups(area: Area): Condition[][] {
  return [
    (area === "mail_histories"
      ? ["date", "by", "provider", "status"]
      : area === "mail_template"
        ? ["by", "date"]
        : []
    ).map(blank),
  ];
}
function TabEditor({
  area,
  form,
  write,
  save,
  editing,
  people,
  providers,
}: {
  area: Area;
  form: Tab;
  write: (t: Tab | null) => void;
  save: (t: Tab) => void;
  editing: boolean;
  people: string[];
  providers: string[];
}) {
  const [error, fail] = useState("");
  const fields = area === "mail_template" ? templateFields : historyFields;
  const base = form.target === "resend" ? [] : defaults(form.target);
  const groups = form.groups.length ? form.groups : [[]];
  function replace(index: number, next: Condition[]) {
    write({ ...form, groups: groups.map((g, i) => (i === index ? next : g)) });
  }
  function submit() {
    if (!form.label.trim() || form.label.trim().length > 100) {
      fail("Tên tab cần từ 1 đến 100 ký tự.");
      return;
    }
    const filled = groups.map((g) => g.filter((c) => c.value.trim())).filter((g) => g.length);
    if (filled.flat().some((c) => c.value.length > 200)) {
      fail("Mỗi điều kiện tối đa 200 ký tự.");
      return;
    }
    save({ ...form, label: form.label.trim(), groups: form.target === area ? filled : [] });
  }
  return (
    <Modal title={(editing ? "Chỉnh sửa tab " : "Thêm mới tab ") + links[area]} close={() => write(null)}>
      <div className={css.tabForm}>
        <div>
          Tên tab<b> *</b>
        </div>
        <Field label="Tên tab" value={form.label} set={(label) => write({ ...form, label })} />
        <Section label="Bộ lọc">
          <div className={css.tabPair}>
            <Select
              label="Menu mặc định"
              value={form.target === area ? "Chọn menu" : links[form.target]}
              options={areas.map((a) => links[a])}
              set={(v) => write({ ...form, target: areas.find((a) => links[a] === v) ?? area, base: "" })}
            />
            <Select
              label="Tab mặc định"
              value={base.find((t) => t.id === form.base && t.id)?.label || "Chọn tab"}
              options={base.map((t) => t.label)}
              set={(v) => write({ ...form, base: base.find((t) => t.label === v)?.id || "" })}
            />
          </div>
          {area !== "mail" &&
            area === form.target &&
            groups.map((group, index) => (
              <div key={index}>
                {index > 0 && <strong>Hoặc</strong>}
                {group.map((c, i) => {
                  const date = c.field === "date";
                  const opts =
                    c.field === "status"
                      ? status.slice(1)
                      : c.field === "by"
                        ? people
                        : c.field === "provider"
                          ? providers
                          : c.field === "object"
                            ? [
                                "Ghi chú cuộc họp",
                                "Hồ sơ ứng viên",
                                "Lịch phỏng vấn",
                                "Phiếu thu",
                                "Phiếu chi",
                                "Đối tác",
                                ...subjects,
                              ]
                            : undefined;
                  const update = (next: Partial<Condition>) =>
                    replace(
                      index,
                      group.map((r, j) => (j === i ? { ...r, ...next } : r)),
                    );
                  return (
                    <div key={i} className={css.tabCondition}>
                      <div>
                        {fields[c.field]}
                        {date || !opts ? (
                          <select
                            aria-label={"So sánh " + fields[c.field]}
                            value={c.op}
                            onChange={(e) => update({ op: e.target.value })}
                          >
                            <option value="eq">bằng</option>
                            {date ? (
                              <>
                                <option value="before">trước</option>
                                <option value="after">sau</option>
                              </>
                            ) : (
                              <option value="contains">chứa</option>
                            )}
                          </select>
                        ) : (
                          <span>thuộc</span>
                        )}
                        <button
                          aria-label={"Xóa điều kiện " + fields[c.field]}
                          onClick={() =>
                            replace(
                              index,
                              group.filter((_, j) => j !== i),
                            )
                          }
                        >
                          <X size={14} />
                        </button>
                      </div>
                      {opts && (c.field === "status" || c.field === "provider") ? (
                        <MultiChoice
                          label={fields[c.field]}
                          options={opts}
                          value={c.value}
                          statusField={c.field === "status"}
                          set={(value) => update({ value })}
                        />
                      ) : opts ? (
                        <Select
                          label={fields[c.field]}
                          options={opts}
                          value={c.value}
                          set={(value) => update({ value })}
                        />
                      ) : date && c.value === "today" ? (
                        <button className={css.light} onClick={() => update({ value: "" })}>
                          Ngày hiện tại
                        </button>
                      ) : (
                        <Field
                          type={date ? "date" : "text"}
                          label={fields[c.field]}
                          value={c.value}
                          set={(value) => update({ value })}
                        />
                      )}
                    </div>
                  );
                })}
                <div className={css.tabButtons}>
                  <Select
                    label="+ Điều kiện"
                    value=""
                    disabled={group.length >= 10}
                    options={Object.values(fields)}
                    set={(v) => replace(index, [...group, blank(Object.keys(fields).find((k) => fields[k] === v)!)])}
                  />
                  {index === groups.length - 1 && (
                    <button disabled={groups.length >= 8} onClick={() => write({ ...form, groups: [...groups, []] })}>
                      Hoặc
                    </button>
                  )}
                  {index > 0 && (
                    <button
                      aria-label="Xóa nhóm"
                      onClick={() => write({ ...form, groups: groups.filter((_, i) => i !== index) })}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))}
        </Section>
        {error && <div role="alert">{error}</div>}
      </div>
      <footer>
        <button className={css.light} onClick={() => write(null)}>
          Hủy
        </button>
        <button className={css.primary} onClick={submit}>
          Lưu
        </button>
      </footer>
    </Modal>
  );
}

function MultiChoice({
  label,
  options,
  value,
  statusField,
  set,
}: {
  label: string;
  options: string[];
  value: string;
  statusField: boolean;
  set: (v: string) => void;
}) {
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const outside = (e: Event) => {
      if (panel.current?.open && !panel.current.contains(e.target as Node)) panel.current.open = false;
    };
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
    };
  }, []);
  const selected = value.split("\n").filter(Boolean);
  const key = (label: string) => (statusField ? historyKeys[status.indexOf(label)] : label);
  const picked = options.filter((v) => selected.includes(key(v)));
  return (
    <details
      className={css.multiple}
      ref={panel}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.currentTarget.open = false;
        }
      }}
    >
      <summary aria-label={label}>{picked.join(", ") || "Chọn nhiều"}</summary>
      <div>
        {options.map((v) => (
          <FormCheckbox
            key={v}
            label={v}
            checked={picked.includes(v)}
            onChange={(e) =>
              set((e.target.checked ? [...selected, key(v)] : selected.filter((x) => x !== key(v))).join("\n"))
            }
          />
        ))}
      </div>
    </details>
  );
}

function HistoryTabs({ entries, active }: { entries: ReactElement<{ className?: string }>[]; active: string }) {
  const strip = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [visible, show] = useState<number[]>(() => entries.map((_, i) => i));
  const [expanded, expand] = useState(false);
  const selected = Math.max(
    0,
    entries.findIndex((entry) => entry.key === active),
  );
  useEffect(() => {
    const node = strip.current;
    if (!node) return;
    const links = Array.from(node.querySelectorAll<HTMLElement>(":scope > a"));
    const observer = new ResizeObserver(() => {
      const widths = links.map((a) => a.getBoundingClientRect().width);
      const gap = parseFloat(getComputedStyle(node).columnGap);
      const available = node.clientWidth;
      const fits = widths.reduce((sum, w) => sum + gap + w, -gap) <= available;
      let room = available - (fits ? 0 : 28 + gap) - (widths[selected] ?? 0);
      const next = [selected];
      for (const [i, w] of widths.entries()) {
        if (i === selected) continue;
        if (!fits && room < gap + w) break;
        room -= gap + w;
        next.push(i);
      }
      show(next);
      if (fits) expand(false);
    });
    observer.observe(node);
    links.forEach((link) => observer.observe(link));
    return () => observer.disconnect();
  }, [selected, entries.length]);
  useEffect(() => {
    if (!expanded) return;
    const close = (event: PointerEvent) => {
      if (!strip.current?.contains(event.target as Node)) expand(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        expand(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [expanded]);
  const hidden = entries.filter((_, i) => !visible.includes(i));
  return (
    <div className={css.tabStrip} ref={strip}>
      {entries.map((entry, i) => (visible.includes(i) ? entry : cloneElement(entry, { className: css.measureTab })))}
      {hidden.length > 0 && (
        <div className={css.moreTabs}>
          <button ref={button} aria-label="Các tab khác" aria-expanded={expanded} onClick={() => expand(!expanded)}>
            <CaretDown size={16} />
          </button>
          {expanded && <div className={css.menu}>{hidden}</div>}
        </div>
      )}
    </div>
  );
}
