"use client";
import { useEffect, useState, useRef } from "react";
import { MagnifyingGlass, SlidersHorizontal, X, CaretDown } from "@/lib/icons";
import { FormDatePicker } from "@/components/ui/form-controls";
import { type Condition, type HistoryView, historyFields as fields, historyUrl, readView } from "./history-view";
import css from "./mail.module.css";
const dates: Record<string, string> = {
  eq: "bằng",
  before: "trước ngày",
  after: "sau ngày",
  range: "trong khoảng",
  past: "trước hiện tại",
  today: "là hôm nay",
  future: "sau ngày hiện tại",
  sameDay: "bằng hôm nay",
  minute: "đúng phút",
};
for (const [unit, title] of [
  ["week", "tuần"],
  ["month", "tháng"],
  ["year", "năm"],
]) {
  for (const [i, part] of ["trước", "hiện tại", "sau"].entries()) dates[unit + (i - 1)] = "trong " + title + " " + part;
}
const membership = { eq: "thuộc", not: "không thuộc", empty: "để trống", filled: "không trống" };
const phrases = {
  contains: "chứa",
  excludes: "không chứa",
  eq: "bằng",
  not: "khác",
  empty: "để trống",
  filled: "không trống",
};
const isDate = (f: string) => f === "date" || f === "today";
const make = (field: string): Condition => ({
  field,
  op: field === "subject" ? "contains" : field === "today" ? "today" : "eq",
  value: "",
});
const initial = () => ["date", "by", "type", "status"].map(make);
const title = (key: string) => fields[key as keyof typeof fields];
const shortcutsUrl = "/api/user-preferences/mail.search.history";
type Shortcut = { name: string; view: HistoryView };
function Values({
  choices,
  value,
  update,
  label,
}: {
  choices: string[];
  value: string;
  update: (s: string) => void;
  label: string;
}) {
  const [open, toggle] = useState(false),
    [q, search] = useState("");
  const current = value.split("\n").filter(Boolean),
    root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) root.current?.querySelector("section")?.scrollIntoView({ block: "nearest" });
  }, [open]);
  const pick = (s: string) =>
    update((current.includes(s) ? current.filter((v) => v !== s) : [...current, s]).join("\n"));
  const display = (s: string) => (label === fields.status ? (s === "sent" ? "Thành công" : "Lỗi") : s);
  return (
    <div
      ref={root}
      className={css.multi}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          toggle(false);
        }
      }}
    >
      <div>
        {current.map((s) => (
          <button type="button" key={s} onClick={() => pick(s)}>
            {display(s)} <X size={12} />
          </button>
        ))}
        <input
          aria-label={label}
          autoComplete="off"
          placeholder={current.length ? "" : label === fields.by ? "Tìm kiếm" : "Chọn nhiều"}
          value={q}
          onFocus={() => toggle(true)}
          onClick={() => toggle(true)}
          onChange={(e) => {
            search(e.target.value);
            toggle(true);
          }}
        />
        <button type="button" aria-label={"Chọn " + label} onClick={() => toggle(!open)}>
          {label === fields.by ? <MagnifyingGlass size={16} /> : <CaretDown size={14} />}
        </button>
      </div>
      {open && (
        <section>
          {choices
            .filter((s) => display(s).toLocaleLowerCase("vi").includes(q.toLocaleLowerCase("vi")))
            .map((s) => (
              <button
                type="button"
                key={s}
                aria-pressed={current.includes(s)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  pick(s);
                  search("");
                }}
              >
                {display(s)}
              </button>
            ))}
        </section>
      )}
    </div>
  );
}
export function HistorySearch({ filter, raw, people }: { filter: string; raw?: string; people: string[] }) {
  const view = readView(raw),
    [q, search] = useState(view.q || ""),
    [groups, set] = useState<Condition[][]>(view.groups?.length ? view.groups : [initial()]),
    [open, toggle] = useState(false),
    [name, rename] = useState<string | null>(null),
    [saved, save] = useState<Shortcut[]>([]),
    [error, fail] = useState("");
  const root = useRef<HTMLFormElement>(null),
    [ready, loaded] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (
        !root.current?.contains(e.target as Node) &&
        !(e.target as Element)?.closest('[role="dialog"],[role="listbox"]')
      )
        toggle(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  useEffect(() => {
    fetch(shortcutsUrl, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        if (Array.isArray(d.value))
          save(d.value.filter((s: Shortcut) => typeof s?.name === "string" && s.view && typeof s.view === "object"));
        loaded(true);
      })
      .catch(() => fail("Không tải được lối tắt."));
  }, []);
  function apply(v: HistoryView) {
    if (JSON.stringify(v).length > 4000) {
      fail("Vui lòng rút gọn điều kiện.");
      return;
    }
    location.assign(historyUrl(filter, v));
  }
  function next() {
    const active = groups
      .map((g) =>
        g.filter(
          (c) =>
            c.value.trim() ||
            ["empty", "filled"].includes(c.op) ||
            (isDate(c.field) && !["eq", "before", "after", "range", "minute"].includes(c.op)),
        ),
      )
      .filter((g) => g.length);
    return { ...view, q: q.trim(), groups: active };
  }
  async function store(rows: Shortcut[]) {
    const r = await fetch(shortcutsUrl, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: rows }),
    }).catch(() => null);
    if (!r?.ok) {
      fail("Không lưu được lối tắt.");
      return;
    }
    save(rows);
    rename(null);
    fail("");
  }
  const active = !!(view.groups?.length || view.q);
  return (
    <form
      ref={root}
      className={"user-top-search " + css.historySearch}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const conditions = next().groups.flat();
        if (
          conditions.some(
            (c) =>
              c.op === "range" &&
              (!/^\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}$/.test(c.value) || c.value.slice(0, 10) > c.value.slice(11)),
          )
        ) {
          toggle(true);
          fail("Vui lòng chọn khoảng ngày hợp lệ.");
          return;
        }
        if (
          conditions.some(
            (c) =>
              c.value.length > 500 ||
              c.value.split("\n").length > 20 ||
              (c.field === "count" && !/^\d{1,6}$/.test(c.value)),
          )
        ) {
          toggle(true);
          fail("Kiểm tra lại giá trị và số lựa chọn.");
          return;
        }
        if (name !== null && open) {
          if (name.trim() && ready)
            void store([...saved.filter((s) => s.name !== name.trim()), { name: name.trim(), view: next() }]);
          return;
        }
        apply(next());
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          toggle(false);
          rename(null);
        }
      }}
    >
      <button aria-label="Tìm kiếm email" type="submit">
        <MagnifyingGlass size={18} />
      </button>
      <input
        type="search"
        aria-label="Tìm kiếm"
        placeholder="Tìm kiếm"
        maxLength={200}
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {active && (
        <a aria-label="Xóa bộ lọc" href={historyUrl(filter)}>
          <X size={14} />
        </a>
      )}
      <button
        type="button"
        aria-label="Tìm kiếm nâng cao"
        aria-expanded={open}
        data-active={active}
        onClick={() => {
          toggle(!open);
          rename(null);
        }}
      >
        <SlidersHorizontal size={18} />
      </button>
      {open && (
        <section className={css.advanced} role="dialog" aria-label="Tìm kiếm">
          <header>
            Tìm kiếm
            <button type="button" aria-label="Đóng" onClick={() => toggle(false)}>
              <X size={18} />
            </button>
          </header>
          <main>
            {saved.map((s) => (
              <div className={css.shortcut} key={s.name}>
                <button type="button" onClick={() => apply(s.view)}>
                  {s.name}
                </button>
                <button
                  type="button"
                  aria-label={"Xóa lối tắt " + s.name}
                  onClick={() => void store(saved.filter((a) => a !== s))}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            <label className={css.keyword}>
              <input
                aria-label="Nhập từ khóa"
                placeholder="Nhập từ khóa"
                value={q}
                maxLength={200}
                onChange={(e) => search(e.target.value)}
              />
              <span>Từ khóa</span>
            </label>
            {groups.map((group, g) => {
              const replace = (rows: Condition[]) => set(groups.map((a, j) => (j === g ? rows : a)));
              return (
                <div key={g}>
                  {g > 0 && (
                    <div className={css.shortcut}>
                      Hoặc
                      <button type="button" aria-label="Xóa nhóm" onClick={() => set(groups.filter((_, i) => i !== g))}>
                        <X size={16} />
                      </button>
                    </div>
                  )}
                  {group.map((r, i) => {
                    const change = (patch: Partial<Condition>) =>
                      replace(group.map((c, j) => (i === j ? { ...r, ...patch } : c)));
                    const ops = isDate(r.field)
                      ? dates
                      : r.field === "subject"
                        ? phrases
                        : r.field === "count"
                          ? { eq: "bằng" }
                          : membership;
                    const vals = r.value.split("/");
                    const choices =
                      r.field === "type"
                        ? ["Hệ thống", "Cá nhân", "Helios Office"]
                        : r.field === "status"
                          ? ["sent", "failed"]
                          : people;
                    return (
                      <div key={i + r.field} className={css.historyRule}>
                        <header>
                          {title(r.field)}
                          <select
                            aria-label={"So sánh " + title(r.field)}
                            value={r.op}
                            onChange={(e) => change({ op: e.target.value, value: "" })}
                          >
                            {Object.entries(ops).map(([k, l]) => (
                              <option key={k} value={k}>
                                {l}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            aria-label={"Xóa điều kiện " + title(r.field)}
                            onClick={() => replace(group.filter((_, j) => j !== i))}
                          >
                            <X size={14} />
                          </button>
                        </header>
                        {!["empty", "filled"].includes(r.op) &&
                          (isDate(r.field) ? (
                            r.op === "minute" ? (
                              <input
                                aria-label="Gửi lúc"
                                type="datetime-local"
                                value={r.value}
                                onChange={(e) => change({ value: e.target.value })}
                              />
                            ) : ["before", "after", "eq", "range"].includes(r.op) ? (
                              <div className={css.datePair}>
                                {(r.op === "range" ? [0, 1] : [0]).map((k) => (
                                  <FormDatePicker
                                    floating
                                    key={k}
                                    ariaLabel={k ? "Đến ngày" : "Gửi lúc"}
                                    placeholder="dd/mm/yyyy"
                                    value={vals[k] || ""}
                                    onValueChange={(v) => {
                                      vals[k] = v;
                                      change({ value: vals.join("/") });
                                    }}
                                  />
                                ))}
                              </div>
                            ) : null
                          ) : r.field === "subject" || r.field === "count" ? (
                            <input
                              aria-label={title(r.field)}
                              value={r.value}
                              maxLength={200}
                              type={r.field === "count" ? "number" : "text"}
                              onChange={(e) => change({ value: e.target.value })}
                            />
                          ) : (
                            <Values
                              label={title(r.field)}
                              choices={choices}
                              value={r.value}
                              update={(value) => change({ value })}
                            />
                          ))}
                      </div>
                    );
                  })}
                  <div className={css.ruleAdd}>
                    <select
                      aria-label="Thêm điều kiện"
                      disabled={group.length >= 10}
                      value=""
                      onChange={(e) => replace([...group, make(e.target.value)])}
                    >
                      <option value="" disabled>
                        + Điều kiện
                      </option>
                      {Object.keys(fields)
                        .filter((k) => k !== "count")
                        .map((k) => (
                          <option key={k} value={k}>
                            {title(k)}
                          </option>
                        ))}
                    </select>
                    {g === groups.length - 1 && groups.length < 8 && (
                      <button type="button" onClick={() => set([...groups, [make("date")]])}>
                        Hoặc
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </main>
          <footer>
            {error && <span role="alert">{error}</span>}
            {name !== null ? (
              <>
                <input
                  aria-label="Tên lối tắt"
                  placeholder="Tên lối tắt"
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                  maxLength={80}
                  required
                />
                <button>Lưu</button>
                <button type="button" onClick={() => rename(null)}>
                  Hủy bỏ
                </button>
              </>
            ) : (
              <>
                <button>Tìm kiếm</button>
                <button type="button" disabled={!ready} onClick={() => rename("")}>
                  Lưu vào lối tắt
                </button>
              </>
            )}
          </footer>
        </section>
      )}
    </form>
  );
}
