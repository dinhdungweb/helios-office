"use client";
import { useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { FormDatePicker } from "@/components/ui/form-controls";
import { SlidersHorizontal, Plus } from "@/lib/icons";
import { DaysOffModal, RowActions } from "./days-off-ui";
import s from "./days-off.module.css";
import f from "./days-off-form.module.css";

export type Criteria = Record<string, string | string[]>;
export function matches(filters: Criteria, values: Record<string, string>, query: string) {
  const checks = Object.entries(values).flatMap(([key, text]) => {
    const v = filters[key];
    if (!v?.length) return [];
    return [
      Array.isArray(v)
        ? v.includes(text)
        : key === "end"
          ? text === v
          : text.toLocaleLowerCase("vi").includes(v.trim().toLocaleLowerCase("vi")),
    ];
  });
  if (query.trim()) checks.push(values.search.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi")));
  return !checks.length || (filters.logic === "or" ? checks.some(Boolean) : checks.every(Boolean));
}
type Field = { key: string; title: string; options?: string[] };
// `target`: the list to search, from a page that has none of its own.
export function DaysOffSearch({ fields, q = "", storage, target }: { fields: Field[]; q?: string; storage: string; target?: string }) {
  const router = useRouter(),
    current = usePathname(),
    path = target ?? current,
    params = useSearchParams();
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(q),
    [filters, set] = useState<Criteria>({});
  const [shortcut, save] = useState(""),
    [message, notify] = useState("");
  const key = "leave-filter/" + storage + path;
  function show() {
    setQuery(q);
    set(readCriteria(params.get("filter") ?? ""));
    setOpen(true);
    notify("");
    try {
      save(localStorage.getItem(key) ?? "");
    } catch {
      save("");
    }
  }
  function apply(bookmark = false) {
    const p = new URLSearchParams(target ? undefined : params);
    p.delete("add");
    p.delete("filter");
    p.delete("q");
    if (query.trim()) p.set("q", query.trim());
    if (Object.entries(filters).some(([k, v]) => k !== "logic" && v.length)) p.set("filter", JSON.stringify(filters));
    if (bookmark) {
      try {
        localStorage.setItem(key, p.toString());
        save(p.toString());
        notify("Đã lưu lối tắt trên trình duyệt này.");
      } catch {
        notify("Không thể lưu lối tắt.");
      }
    } else {
      router.push((path + "?" + p.toString()) as import("next").Route);
      setOpen(false);
    }
  }
  return (
    <>
      <form role="search" action={target} className={"user-top-search " + f.search}>
        {(target ? [] : ["year", "month", "tab"]).map(
          (k) => params.has(k) && <input key={k} type="hidden" name={k} value={params.get(k) ?? ""} />,
        )}
        <input key={q} type="search" aria-label="Tìm kiếm" placeholder="Tìm kiếm" name="q" defaultValue={q} />
        <button
          type="button"
          className={"icon-button " + (params.has("filter") ? s.accent : "")}
          aria-label="Tìm kiếm nâng cao"
          onClick={show}
        >
          <SlidersHorizontal size={17} />
        </button>
      </form>
      {open && (
        <DaysOffModal title="Tìm kiếm" close={() => setOpen(false)}>
          <form
            className={f.filter}
            onSubmit={(e) => {
              e.preventDefault();
              apply();
            }}
          >
            {shortcut && (
              <button
                type="button"
                className={f.remove}
                onClick={() => {
                  const p = new URLSearchParams(shortcut);
                  setQuery(p.get("q") ?? "");
                  set(readCriteria(p.get("filter") ?? ""));
                }}
              >
                Dùng lối tắt đã lưu
              </button>
            )}
            <label>
              Từ khóa
              <input className={f.input} value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            {fields.map(({ key, title, options }) => (
              <div key={key}>
                {title} <small>{options ? "(thuộc)" : key === "end" ? "(bằng)" : "(chứa cụm từ)"}</small>
                {options ? (
                  <AssignmentMultiSelect
                    label={title}
                    value={Array.isArray(filters[key]) ? filters[key] : []}
                    options={Array.from(new Set(options.filter(Boolean)))
                      .sort()
                      .map((value) => ({ value, label: value }))}
                    onChange={(v) => set({ ...filters, [key]: v })}
                  />
                ) : key === "end" ? (
                  <FormDatePicker
                    floating
                    ariaLabel={title}
                    placeholder="dd/mm/yyyy"
                    value={String(filters[key] ?? "")}
                    onValueChange={(v) => set({ ...filters, [key]: v })}
                  />
                ) : (
                  <input
                    className={f.input}
                    aria-label={title}
                    value={filters[key] ?? ""}
                    onChange={(e) => set({ ...filters, [key]: e.target.value })}
                  />
                )}
              </div>
            ))}
            <div>
              Điều kiện{" "}
              {["or", "and"].map((v) => (
                <label key={v}>
                  <input
                    type="radio"
                    name="logic"
                    checked={(filters.logic ?? "and") === v}
                    onChange={() => set({ ...filters, logic: v })}
                  />
                  {v === "or" ? "Hoặc" : "Và"}
                </label>
              ))}
            </div>
            {message && <span role="status">{message}</span>}
            <footer className={s.footer}>
              <button type="submit">TÌM KIẾM</button>
              <button type="button" onClick={() => apply(true)}>
                LƯU VÀO LỐI TẮT
              </button>
              <button
                type="button"
                onClick={() => {
                  set({});
                  setQuery("");
                }}
              >
                Đặt lại
              </button>
            </footer>
          </form>
        </DaysOffModal>
      )}
    </>
  );
}
export function readCriteria(value: string): Criteria {
  try {
    const obj = JSON.parse(value);
    return Object.fromEntries(
      Object.entries(obj).filter(
        ([, v]) => typeof v === "string" || (Array.isArray(v) && v.every((x) => typeof x === "string")),
      ),
    ) as Criteria;
  } catch {
    return {};
  }
}
export function DaysOffQuick({ holiday, compensation }: { holiday: boolean; compensation: boolean }) {
  const [pos, move] = useState<{ x: number; y: number } | null>(null);
  return (
    <>
      <button
        className="icon-button user-quick-create"
        aria-label="Tạo mới"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          move({ x: r.left, y: r.bottom });
        }}
      >
        <Plus size={16} />
      </button>
      {pos && (
        <RowActions {...pos} close={() => move(null)}>
          {holiday && <a href="/user/attendance/holidays?mode=new">Quản lý ngày nghỉ</a>}
          {compensation && <a href="/user/attendance/compensatory?add=1">Bảng tổng hợp nghỉ bù</a>}
        </RowActions>
      )}
    </>
  );
}
