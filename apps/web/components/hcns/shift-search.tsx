"use client";

import { useEffect, useRef, useState } from "react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChoiceMenu, MultiChoice, OPS, SaveShortcut, type SearchCondition, type Shortcut } from "@/components/attendance/leave-report-search";
import { RelativeDayInput } from "@/components/attendance/relative-day-input";
import machine from "@/components/attendance/attendance-machines.module.css";
import { FormDatePicker } from "@/components/ui/form-controls";
import { FormMonthPicker } from "@/components/ui/form-month-picker";
import { List, MagnifyingGlass, SlidersHorizontal, X } from "@/lib/icons";
import type { SearchField } from "@/lib/shift-search-fields";
import { PlanningMenu } from "./shift-planning-menu";
import styles from "./shift-planning.module.css";

const SHORTCUT_EVENT = "shift-shortcuts";
const NO_VALUE = /^(empty|not_empty|none|is_today|eq_today|before_today|after_today)$|_(week|month|year)$/;

const operatorsOf = ({ kind, ops }: SearchField) => ops ? OPS[kind].filter(([op]) => ops.includes(op)) : OPS[kind];

function readGroups(raw: string | null, fields: SearchField[]): SearchCondition[][] | null {
  try {
    const data: unknown = JSON.parse(raw ?? "null");
    return Array.isArray(data) && data.length && data.every((group) => Array.isArray(group) && group.every((condition: SearchCondition | null) => {
      const field = fields.find(({ key }) => key === condition?.field);
      return field && operatorsOf(field).some(([op]) => op === condition?.op);
    })) ? data as SearchCondition[][] : null;
  } catch {
    return null;
  }
}

// AT-58: Trial's search box with the "Tìm kiếm" panel (Từ khóa, conditions, Hoặc, Lưu vào lối tắt).
// `month` adds the "Tháng bằng" field of Bảng phân ca, which picks the period instead of filtering.
export function ShiftSearch({ path, label, fields, defaults = [], shortcuts, month }: {
  path: string; label: string; fields: SearchField[]; defaults?: string[]; shortcuts: string; month?: string;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState(params.get("q") ?? "");
  const [period, setPeriod] = useState(month ? `${month.slice(5)}/${month.slice(0, 4)}` : "");
  const start = (key: string): SearchCondition => {
    const field = fields.find((item) => item.key === key)!;
    return { field: key, op: field.op ?? operatorsOf(field)[0][0] };
  };
  const [groups, setGroups] = useState<SearchCondition[][]>(() => {
    const saved = readGroups(params.get("filter"), fields);
    if (saved) return saved;
    // Links made before the panel existed carry a single department.
    const department = params.get("department");
    return [department ? [{ field: "departmentId", op: "in", value: [department] }] : defaults.map(start)];
  });

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  const hasValue = ({ op, value, to }: SearchCondition) => NO_VALUE.test(op) || Boolean(value?.length) || Boolean(to);
  const href = () => {
    const next = new URLSearchParams(params.toString());
    for (const key of ["page", "preview", "department"]) next.delete(key);
    if (q.trim()) next.set("q", q.trim()); else next.delete("q");
    const used = groups.map((group) => group.filter(hasValue)).filter((group) => group.length);
    if (used.length) next.set("filter", JSON.stringify(used)); else next.delete("filter");
    if (/^\d{2}\/\d{4}$/.test(period) && period !== `${month?.slice(5)}/${month?.slice(0, 4)}`) {
      next.set("from", `${period.slice(3)}-${period.slice(0, 2)}-01`);
      next.set("view", "month");
    }
    return (next.size ? `${path}?${next}` : path) as Route;
  };
  const submit = (event: React.FormEvent) => { event.preventDefault(); setOpen(false); router.push(href(), { scroll: false }); };
  const change = (group: number, index: number, patch: Partial<SearchCondition> | null) => setGroups((current) => current.map((items, position) =>
    position !== group ? items : patch ? items.map((item, at) => at === index ? { ...item, ...patch } : item) : items.filter((_, at) => at !== index)));
  const entries = fields.map(({ key, label: name }) => [key, name]);
  const active = Boolean(params.get("filter") || params.get("department"));

  return <div className={machine.searchWrap} ref={root}>
    <form className="user-top-search" role="search" aria-label={label} onSubmit={submit}>
      <MagnifyingGlass size={17} aria-hidden="true" />
      <input aria-label={label} placeholder="Tìm kiếm" value={q} maxLength={160} onChange={(event) => setQ(event.target.value)} />
      <button type="button" className={`icon-button ${styles.filterButton}`} data-active={active || undefined} aria-label={active ? "Bộ lọc, đang áp dụng" : "Bộ lọc"} aria-expanded={open} onClick={() => setOpen(!open)}>
        <SlidersHorizontal size={17} aria-hidden="true" />
      </button>
    </form>
    {open && <form className={`${machine.filters} ${styles.searchPanel}`} onSubmit={submit}>
      <header><h2>Tìm kiếm</h2><button className="icon-button" type="button" aria-label="Đóng bộ lọc" onClick={() => setOpen(false)}><X size={19} aria-hidden="true" /></button></header>
      <div className={machine.filterBody}>
        <label className={machine.field}><span>Từ khóa</span><input placeholder="Từ khóa" maxLength={160} value={q} onChange={(event) => setQ(event.target.value)} /></label>
        {month && <div className={`${machine.condition} ${styles.condition}`}>
          <div className={machine.conditionHeader}><span>Tháng</span><span className={styles.muted}>bằng</span></div>
          <FormMonthPicker label="Tháng" currentYear={Number(month.slice(0, 4))} value={period} onChange={setPeriod} />
        </div>}
        {groups.map((group, groupIndex) => <div className={machine.filterGroup} key={groupIndex}>
          {group.map((condition, index) => {
            const field = fields.find(({ key }) => key === condition.field)!;
            const operators = operatorsOf(field);
            const text = typeof condition.value === "string" ? condition.value : "";
            const between = condition.op === "between";
            const input = (value: string, name: string, onChange: (value: string) => void) => field.kind === "date"
              ? <FormDatePicker floating ariaLabel={name} placeholder="dd/mm/yyyy" value={value} onValueChange={onChange} />
              : <input className={machine.conditionInput} aria-label={name} type={field.kind === "number" ? "number" : "text"} maxLength={400} value={value} onChange={(event) => onChange(event.target.value)} />;
            return <div className={machine.condition} key={`${condition.field}-${index}`}>
              <div className={machine.conditionHeader}>
                <ChoiceMenu label={field.label} entries={entries} searchable onSelect={(key) => change(groupIndex, index, { value: undefined, to: undefined, ...start(key) })} />
                <ChoiceMenu label={operators.find(([op]) => op === condition.op)?.[1] ?? condition.op} entries={operators} selected={condition.op}
                  onSelect={(op) => change(groupIndex, index, { op, ...(field.kind === "date" ? { value: undefined, to: undefined } : {}) })} />
                <button type="button" className={machine.removeCondition} aria-label={`Xóa điều kiện ${field.label}`} onClick={() => change(groupIndex, index, null)}><X size={16} aria-hidden="true" /></button>
              </div>
              {condition.op === "before_today" || condition.op === "after_today"
                ? <RelativeDayInput before={condition.op === "before_today"} value={condition.value} onChange={(value) => change(groupIndex, index, { value })} />
                : NO_VALUE.test(condition.op) ? null
                  : field.kind === "set"
                    ? <MultiChoice label={field.label} value={[condition.value ?? []].flat()} options={field.options ?? []} onChange={(value) => change(groupIndex, index, { value })} />
                    : <div className={between ? machine.pair : undefined}>
                      {input(text, `Giá trị ${field.label}`, (value) => change(groupIndex, index, { value }))}
                      {between && input(condition.to ?? "", `Đến ${field.label}`, (to) => change(groupIndex, index, { to }))}
                    </div>}
            </div>;
          })}
          <div className={machine.groupActions}>
            <ChoiceMenu label="+ Điều kiện" entries={entries} searchable onSelect={(key) => setGroups((current) => current.map((items, at) => at === groupIndex ? [...items, start(key)] : items))} />
            <button type="button" onClick={() => setGroups((current) => [...current, []])}>Hoặc</button>
            {groupIndex > 0 && <button type="button" onClick={() => setGroups((current) => current.filter((_, at) => at !== groupIndex))}>Xóa</button>}
          </div>
        </div>)}
      </div>
      <footer>
        <button type="submit" className="primary-button">TÌM KIẾM</button>
        <button type="button" className="primary-button" onClick={() => setSaving(true)}>LƯU VÀO LỐI TẮT</button>
      </footer>
    </form>}
    {saving && <SaveShortcut href={href()} scope={`/api/user-preferences/${shortcuts}`} event={SHORTCUT_EVENT} onClose={() => setSaving(false)} />}
  </div>;
}

// Saved searches of one page; nothing shows until the account has saved one.
export function ShiftShortcuts({ scope, path }: { scope: string; path: string }) {
  const [items, setItems] = useState<Shortcut[]>([]);
  useEffect(() => {
    let live = true;
    const load = () => void fetch(`/api/user-preferences/${scope}`).then((response) => response.ok ? response.json() : null).then((data: { value?: unknown } | null) => {
      if (live && Array.isArray(data?.value)) setItems((data.value as Shortcut[]).filter((item) =>
        typeof item?.name === "string" && typeof item?.href === "string" && (item.href === path || item.href.startsWith(`${path}?`))));
    }).catch(() => {});
    load();
    window.addEventListener(SHORTCUT_EVENT, load);
    return () => { live = false; window.removeEventListener(SHORTCUT_EVENT, load); };
  }, [scope, path]);
  if (!items.length) return null;
  return <PlanningMenu label="Lối tắt" icon={<List size={15} aria-hidden="true" />}>
    {items.map((item) => <Link key={item.name} href={item.href as Route}>{item.name}</Link>)}
  </PlanningMenu>;
}
