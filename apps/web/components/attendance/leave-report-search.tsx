"use client";
import { RelativeDayInput } from "./relative-day-input";
import Link from "next/link";
import type { Route } from "next";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FormCheckbox, FormDatePicker } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import {
  CaretDown,
  List,
  MagnifyingGlass,
  SlidersHorizontal,
  X,
} from "@/lib/icons";
import type { LeaveReportOptions } from "@/lib/leave-report-format";
import { LEAVE_REPORT_FIELDS } from "@/lib/leave-report-format";
import styles from "./attendance-machines.module.css";

export type SearchCondition = {
  relativeTo?:string;sign?:string;offset?:string;
  field: string;
  op: string;
  value?: string | string[];
  to?: string;
};
type Condition = SearchCondition;
export type Shortcut = { name: string; href: string };
const SCOPE = "/api/user-preferences/attendance.leave.shortcuts";
const FIELDS = LEAVE_REPORT_FIELDS;
const EMPTY = [
  ["empty", "để trống"],
  ["not_empty", "không trống"],
];
export const OPS: Record<string, string[][]> = {
  relative:[["gte","lớn hơn hoặc bằng"],["lte","nhỏ hơn hoặc bằng"],["gt","lớn hơn"],["lt","nhỏ hơn"],["eq","bằng"]],
  set: [["in", "thuộc"], ["not_in", "không thuộc"], ...EMPTY],
  text: [
    ["contains", "chứa"],
    ["not_contains", "không chứa"],
    ["eq", "bằng"],
    ["ne", "khác"],
    ...EMPTY,
  ],
  number: [
    ["eq", "bằng"],
    ["ne", "khác"],
    ["gt", "lớn hơn"],
    ["gte", "lớn hơn hoặc bằng"],
    ["lt", "nhỏ hơn"],
    ["lte", "nhỏ hơn hoặc bằng"],
    ["between", "trong khoảng"],
    ...EMPTY,
  ],
  date: [
    ["eq", "bằng", "Ngày cụ thể"],
    ["before", "trước ngày"],
    ["after", "sau ngày"],
    ["between", "trong khoảng"],
    ["before_today", "trước hiện tại", "So với hôm nay"],
    ["is_today", "là hôm nay"],
    ["after_today", "sau ngày hiện tại"],
    ["eq_today", "bằng hôm nay"],
    ["prev_week", "trong tuần trước", "Tuần"],
    ["this_week", "trong tuần hiện tại"],
    ["next_week", "trong tuần sau"],
    ["prev_month", "trong tháng trước", "Tháng"],
    ["this_month", "trong tháng hiện tại"],
    ["next_month", "trong tháng sau"],
    ["prev_year", "trong năm trước", "Năm"],
    ["this_year", "trong năm hiện tại"],
    ["next_year", "trong năm sau"],
    ["none", "không áp dụng"],
  ],
};
const fold = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase();
function readGroups(raw: string | null): Condition[][] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(data) &&
      data.every(
        (g) =>
          Array.isArray(g) &&
          g.every(
            (c) =>
              c &&
              FIELDS.some((f) => f[0] === c.field) &&
              typeof c.op === "string",
          ),
      )
      ? (data as Condition[][])
      : [[]];
  } catch {
    return [[]];
  }
}
export function ChoiceMenu({
  label,
  entries,
  onSelect,
  selected,
  searchable = false,
}: {
  label: string;
  entries: string[][];
  selected?: string;
  onSelect: (value: string) => void;
  searchable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [position, setPosition] = useState({ left: 0, top: 0, maxHeight: 400 });
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return (
    <div
      className={styles.choice}
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        className={styles.choiceTrigger}
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const top = Math.min(r.bottom + 10, window.innerHeight - 200);
          setPosition({
            left: Math.max(12, Math.min(r.left, window.innerWidth - 280)),
            top,
            maxHeight: window.innerHeight - top - 12,
          });
          setSearch("");
          setOpen(!open);
        }}
      >
        {label}
      </button>
      {open ? (
        <div
          className={styles.choiceMenu}
          style={position}
          role="menu"
          aria-label={label}
        >
          {searchable ? (
            <div className={styles.choiceSearch}>
              <input
                aria-label={`Tìm ${label}`}
                placeholder="Tìm kiếm"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <MagnifyingGlass size={17} />
            </div>
          ) : null}
          <div>
            {entries
              .filter((e) => fold(e[1]).includes(fold(search)))
              .map((e) => (
                <div key={e[0]}>
                  {e[2] &&
                  [
                    "Ngày cụ thể",
                    "So với hôm nay",
                    "Tuần",
                    "Tháng",
                    "Năm",
                  ].includes(e[2]) ? (
                    <strong>{e[2]}</strong>
                  ) : null}
                  <button
                    type="button"
                    role="menuitem"
                    className={selected === e[0] ? styles.chosen : ""}
                    onClick={() => {
                      onSelect(e[0]);
                      setOpen(false);
                    }}
                  >
                    {e[1]}
                  </button>
                </div>
              ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
export function MultiChoice({
  value,
  options,
  onChange,
  label,
}: {
  value: string[];
  options: Array<{ value: string; label: string }>;
  onChange: (values: string[]) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [position, setPosition] = useState({ left: 0, top: 0, width: 280 });
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return (
    <div
      className={styles.multiChoice}
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        className={styles.multiTrigger}
        aria-label={`Chọn ${label}`}
        aria-expanded={open}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setPosition({
            left: r.left,
            top: Math.min(r.bottom + 8, window.innerHeight - 280),
            width: r.width,
          });
          setOpen(!open);
        }}
      >
        <span>
          {value.length
            ? value
                .map((v) => options.find((o) => o.value === v)?.label ?? v)
                .join(", ")
            : "Chọn nhiều"}
        </span>
        <CaretDown size={16} />
      </button>
      {open ? (
        <div className={styles.multiMenu} style={position}>
          <input
            aria-label={`Tìm ${label}`}
            placeholder="Tìm kiếm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div>
            {options
              .filter((o) => fold(o.label).includes(fold(search)))
              .map((o) => (
                <FormCheckbox
                  key={o.value}
                  label={o.label}
                  checked={value.includes(o.value)}
                  onChange={(e) =>
                    onChange(
                      e.target.checked
                        ? [...value, o.value]
                        : value.filter((v) => v !== o.value),
                    )
                  }
                />
              ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
export function SaveShortcut({
  href,
  onClose,
  scope = SCOPE,
  event = "leave-shortcuts",
}: {
  href: string;
  onClose: () => void;
  scope?: string;
  event?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const old = (await fetch(scope).then((r) =>
        r.ok ? r.json() : null,
      )) as { value?: Shortcut[] } | null;
      const list = Array.isArray(old?.value) ? old.value : [];
      const result = await fetch(scope, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          value: [
            ...list.filter((s) => s.name !== name.trim()),
            { name: name.trim(), href },
          ].slice(-50),
        }),
      });
      if (!result.ok) throw new Error();
      window.dispatchEvent(new Event(event));
      onClose();
    } catch {
      setError("Không lưu được lối tắt. Thử lại.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <ModalDialog
      ref={ref}
      title="Lưu vào lối tắt"
      className={styles.editorDialog}
      onCancel={onClose}
      onCloseRequest={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className={styles.dialogBody}>
          <label className={styles.field}>
            <span>
              Tên lối tắt <b>*</b>
            </span>
            <input
              aria-label="Tên lối tắt"
              placeholder="Tên lối tắt"
              value={name}
              required
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {error ? (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          ) : null}
        </div>
        <footer className={styles.editorFooter}>
          <button
            type="button"
            className="secondary-button"
            onClick={onClose}
            disabled={busy}
          >
            HỦY BỎ
          </button>
          <button
            type="submit"
            className="primary-button"
            disabled={busy || !name.trim()}
          >
            LƯU
          </button>
        </footer>
      </form>
    </ModalDialog>
  );
}
export function LeaveReportShortcuts() {
  const [open, setOpen] = useState(false);
  const [shortcuts, setShortcuts] = useState<Shortcut[]>([]);
  useEffect(() => {
    if (!open) return;
    const load = () =>
      void fetch(SCOPE)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { value?: Shortcut[] } | null) =>
          setShortcuts(
            Array.isArray(d?.value)
              ? d.value.filter(
                  (s) =>
                    typeof s?.name === "string" &&
                    typeof s?.href === "string" &&
                    s.href.startsWith("/user/attendance/leave-balances?"),
                )
              : [],
          ),
        )
        .catch(() => {});
    load();
    window.addEventListener("leave-shortcuts", load);
    return () => window.removeEventListener("leave-shortcuts", load);
  }, [open]);
  return (
    <details
      className={styles.viewMenu}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary aria-label="Lối tắt bảng phép">
        <List size={17} />
      </summary>
      <div>
        {shortcuts.map((s, i) => (
          <Link key={i} href={s.href as Route}>
            {s.name}
          </Link>
        ))}
      </div>
    </details>
  );
}
export function LeaveReportSearch({
  options,
}: {
  options: LeaveReportOptions;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(params.get("q") ?? "");
  const monthly=Boolean(params.get("month"));
  const choices=FIELDS.filter(([key])=>monthly?!key.endsWith(".expired"):!["periodStart","periodEnd"].includes(key))
    .map(([key,label,kind])=>[key,monthly&&key==="code"?"Mã NV":monthly&&key==="fullName"?"Họ tên":label,monthly&&key==="today"?"relative":kind]);
  const [groups, setGroups] = useState<Condition[][]>(() => {
    const raw = params.get("filter");
    return raw
      ? readGroups(raw)
      : [
          [
            { field: "departmentId", op: "in" },
            { field: "positionId", op: "in" },
            ...monthly?[]:[{ field: "jobTitleId", op: "in" }],
          ],
        ];
  });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const href = () => {
    const next = new URLSearchParams(params.toString());
    next.delete("page");
    next.delete("status");
    if (q.trim()) next.set("q", q.trim());
    else next.delete("q");
    const current = groups.map(g=>g.filter(c=>c.relativeTo===undefined||!!c.relativeTo)).filter((g) => g.length);
    if (current.length) next.set("filter", JSON.stringify(current));
    else next.delete("filter");
    return `/user/attendance/leave-balances?${next}` as Route;
  };
  const apply = () => {
    setOpen(false);
    router.push(href(), { scroll: false });
  };
  const change = (g: number, c: number, patch: Partial<Condition>) =>
    setGroups((prev) =>
      prev.map((group, gi) =>
        gi === g
          ? group.map((condition, ci) =>
              ci === c ? { ...condition, ...patch } : condition,
            )
          : group,
      ),
    );
  const setOptions = (field: string) =>
    field === "status"
      ? [
          { value: "active", label: "Đang làm việc" },
          { value: "onboarding", label: "Thử việc" },
          { value: "offboarding", label: "Đang nghỉ việc" },
          { value: "resigned", label: "Đã nghỉ việc" },
        ]
      : (options[field as keyof LeaveReportOptions] ?? []);
  return (
    <div className={styles.searchWrap} ref={root}>
      <form
        className="user-top-search"
        role="search"
        aria-label="Tìm kiếm bảng phép"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <MagnifyingGlass size={17} />
        <input
          aria-label="Tìm nhân sự trong bảng phép"
          placeholder="Tìm kiếm"
          value={q}
          maxLength={200}
          onChange={(e) => setQ(e.target.value)}
        />
        <button
          type="button"
          className="icon-button"
          aria-label="Bộ lọc bảng phép"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontal size={17} />
        </button>
      </form>
      {open ? (
        <form
          className={styles.filters}
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
        >
          <header>
            <h2>Tìm kiếm</h2>
            <button
              className="icon-button"
              type="button"
              aria-label="Đóng bộ lọc"
              onClick={() => setOpen(false)}
            >
              <X size={19} />
            </button>
          </header>
          <div className={styles.filterBody}>
            <label className={styles.field}>
              <span>Từ khóa</span>
              <input
                aria-label="Từ khóa bảng phép"
                placeholder="Từ khóa"
                maxLength={200}
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            {groups.map((group, gi) => (
              <div className={styles.filterGroup} key={gi}>
                {group.map((c, ci) => {
                  const meta = (choices.find(f=>f[0]===c.field) ?? FIELDS.find(f=>f[0]===c.field)!).slice();
                  if(c.field==="today")meta[2]=c.relativeTo===undefined?"date":"relative";
                  const operators = OPS[meta[2]];
                  const hasValue = !(
                    [
                      "empty",
                      "not_empty",
                      "none",
                      "is_today",
                      "eq_today",
                      "before_today",
                      "after_today",
                    ].includes(c.op) ||
                    c.op.endsWith("_week") ||
                    c.op.endsWith("_month") ||
                    c.op.endsWith("_year")
                  );
                  return (
                    <div className={styles.condition} key={`${c.field}-${ci}`}>
                      <div className={styles.conditionHeader}>
                        <ChoiceMenu
                          label={meta[1]}
                          entries={choices}
                          searchable
                          onSelect={(field) =>
                            change(gi, ci, {
                              field,
                              op: OPS[
                                choices.find((f) => f[0] === field)![2]
                              ][0][0],
                              relativeTo:monthly && field==="today"?"":undefined, sign:"+", offset:"0",
                              value: undefined,
                              to: undefined,
                            })
                          }
                        />
                        <ChoiceMenu
                          label={
                            operators.find((o) => o[0] === c.op)?.[1] ?? c.op
                          }
                          entries={operators}
                          selected={c.op}
                          onSelect={(op) => change(gi, ci, { op, ...(meta[2]==="date"?{value:undefined,to:undefined}:{}) })}
                        />
                        <button
                          type="button"
                          className={styles.removeCondition}
                          aria-label={`Xóa điều kiện ${meta[1]}`}
                          onClick={() =>
                            setGroups((prev) =>
                              prev.map((g, i) =>
                                i === gi ? g.filter((_, j) => j !== ci) : g,
                              ),
                            )
                          }
                        >
                          <X size={16} />
                        </button>
                      </div>
                      {meta[2]==="relative"?<div className={styles.relativeDate}>
                        <select aria-label="Ngày đối chiếu" value={c.relativeTo??""} onChange={e=>change(gi,ci,{relativeTo:e.target.value})}>
                          <option value="">Chọn một</option><option value="periodStart">Ngày bắt đầu</option><option value="periodEnd">Ngày kết thúc</option>
                        </select>
                        <select aria-label="Cộng hoặc trừ" value={c.sign??"+"} onChange={e=>change(gi,ci,{sign:e.target.value})}><option>+</option><option>-</option></select>
                        <label><input aria-label="Số ngày" type="number" min="0" max="99999" value={c.offset??"0"} onChange={e=>change(gi,ci,{offset:e.target.value})} onBlur={()=>{if(!c.offset)change(gi,ci,{offset:"0"})}}/><span>ngày</span></label>
                      </div>:c.op==="before_today"||c.op==="after_today"?<RelativeDayInput before={c.op==="before_today"} value={c.value} onChange={value=>change(gi,ci,{value})}/>:hasValue ? (
                        meta[2] === "set" ? (
                          <MultiChoice
                            label={meta[1]}
                            value={
                              Array.isArray(c.value)
                                ? c.value
                                : c.value
                                  ? [c.value]
                                  : []
                            }
                            options={setOptions(c.field)}
                            onChange={(value) => change(gi, ci, { value })}
                          />
                        ) : (
                          <div
                            className={
                              c.op === "between" ? styles.pair : undefined
                            }
                          >
                            {meta[2] === "date" ? (
                              <FormDatePicker
                                floating
                                ariaLabel={`Lọc ${meta[1]}`}
                                placeholder="dd/mm/yyyy"
                                value={
                                  typeof c.value === "string" ? c.value : ""
                                }
                                onValueChange={(value) =>
                                  change(gi, ci, { value })
                                }
                              />
                            ) : (
                              <input
                                className={styles.conditionInput}
                                aria-label={`Giá trị ${meta[1]}`}
                                type={meta[2] === "number" ? "number" : "text"}
                                value={
                                  typeof c.value === "string" ? c.value : ""
                                }
                                onChange={(e) =>
                                  change(gi, ci, { value: e.target.value })
                                }
                              />
                            )}{" "}
                            {c.op === "between" ? (
                              meta[2] === "date" ? (
                                <FormDatePicker
                                  floating
                                  ariaLabel={`Đến ngày ${meta[1]}`}
                                  placeholder="dd/mm/yyyy"
                                  value={c.to ?? ""}
                                  onValueChange={(to) => change(gi, ci, { to })}
                                />
                              ) : (
                                <input
                                  className={styles.conditionInput}
                                  aria-label={`Đến ${meta[1]}`}
                                  type="number"
                                  value={c.to ?? ""}
                                  onChange={(e) =>
                                    change(gi, ci, { to: e.target.value })
                                  }
                                />
                              )
                            ) : null}
                          </div>
                        )
                      ) : null}
                    </div>
                  );
                })}
                <div className={styles.groupActions}>
                  <ChoiceMenu
                    label="+ Điều kiện"
                    entries={choices}
                    searchable
                    onSelect={(field) =>
                      setGroups((prev) =>
                        prev.map((g, i) =>
                          i === gi
                            ? [
                                ...g,
                                {
                                  field,
                                  ...(monthly && field==="today"?{relativeTo:"",sign:"+",offset:"0"}:{}),
                                  op: OPS[
                                    choices.find((f) => f[0] === field)![2]
                                  ][0][0],
                                },
                              ]
                            : g,
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setGroups((prev) => [...prev, []])}
                  >
                    Hoặc
                  </button>
                  {gi > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setGroups((prev) => prev.filter((_, i) => i !== gi))
                      }
                    >
                      Xóa
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
          <footer>
            <button type="submit" className="primary-button">
              TÌM KIẾM
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => setSaving(true)}
            >
              LƯU VÀO LỐI TẮT
            </button>
          </footer>
        </form>
      ) : null}
      {saving ? (
        <SaveShortcut href={href()} onClose={() => setSaving(false)} />
      ) : null}
    </div>
  );
}
