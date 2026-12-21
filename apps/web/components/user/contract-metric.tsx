"use client";

import { createPortal } from "react-dom";
import { useState, useEffect } from "react";
import { X, User } from "@/lib/icons";
import {
  metricNames,
  metricKeys,
  defaultRules,
  presetSource,
  type Appearance as MetricConfig,
  type Rule,
  type Scope
} from "@/lib/contract-preferences";
import { getInsuranceData, saveMovement, type InsuranceData, type ContractMetrics } from "@/lib/contract-actions";
import s from "./contract-metric.module.css";

const colors = ["#297aff", "#ff5353", "#15bb83", "#f8af31", "#865de7", "#12adc5"];
const colorFor = (id: string) => (id.startsWith("insurance") ? colors[2] : colors[metricKeys.indexOf(id) % 4]);
const defaultKind = (id: string) => (metricKeys.indexOf(id) >= 6 ? "number" : id === "gender" ? "pie" : "bar");
export function Preview({ id }: { id: string }) {
  const kind = defaultKind(id);
  return (
    <span className={s.sample} aria-hidden="true">
      {kind === "number" ? (
        <User size={34} color={colorFor(id)} />
      ) : kind === "pie" ? (
        <i className={s.pie} />
      ) : (
        [42, 64, 51, 30, 57].map((height, i) => <i key={i} style={{ height, background: colors[i] }} />)
      )}
    </span>
  );
}

export function ContractMetric({
  id,
  widget,
  config,
  data
}: {
  id: string;
  widget: string;
  config?: MetricConfig;
  data?: ContractMetrics | null;
}) {
  const value = data?.[widget];
  const chart = typeof value === "object" ? Object.entries(value).sort((a, b) => b[1] - a[1]) : [];
  const total = typeof value === "number" ? value : chart.reduce((n, [, v]) => n + v, 0);
  const kind = config?.kind ?? defaultKind(id);
  const color = config?.color ?? colorFor(id);
  const slices = chart.map(([, count], i) => {
    const from = chart.slice(0, i).reduce((sum, [, n]) => sum + n, 0);
    return (i ? colors[i % colors.length] : color) + " " + (100 * from) / total + "% " + (100 * (from + count)) / total + "%";
  });
  const layout = config?.layout ?? 2;
  const label = (
    <div>
      <strong>{config?.label || metricNames[id]}</strong>
      {config?.description && <small>{config.description}</small>}
    </div>
  );
  const digits = config?.digits ?? 0;
  return (
    <section
      className={s.card}
      style={{ background: config?.background, border: config?.border === false ? "none" : undefined, textAlign: config?.align }}
    >
      {(kind !== "number" || value === undefined) && label}
      {value === undefined ? (
        <span role="status">{data === undefined ? "Đang tải…" : data === null ? "Không tải được dữ liệu" : "Không có quyền xem"}</span>
      ) : kind === "number" ? (
        <div className={s.count} style={{ color, justifyContent: config?.align ?? "left" }}>
          {layout >= 2 && (
            <span>
              <User size={52} />
            </span>
          )}
          <div style={{ flexDirection: layout === 0 || layout === 3 ? "column-reverse" : "column" }}>
            {label}
            <b>{total.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: config?.digits ?? 3 })}</b>
          </div>
        </div>
      ) : !total ? (
        <span>Không có dữ liệu</span>
      ) : (
        <>
          {kind === "pie" && <div className={s.pie} style={{ background: "conic-gradient(" + slices.join(",") + ")" }} />}
          <div className={s.chart}>
            {chart.map(([name, count], i) => (
              <div key={name}>
                <span title={name}>{name}</span>
                <i
                  style={{
                    background: i ? colors[i % colors.length] : color,
                    width: kind === "pie" ? "10px" : (100 * count) / chart[0][1] + "%"
                  }}
                />
                <b>{count}</b>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

const labels: Record<string, string> = {
  code: "Mã HĐ",
  employee: "Nhân sự",
  level: "Cấp bậc",
  hours: "Giờ làm việc",
  employeeCode: "Mã nhân sự",
  name: "Tên nhân sự",
  type: "Tên hợp đồng",
  workMode: "Hình thức hợp đồng",
  department: "Phòng ban",
  position: "Vị trí",
  jobTitle: "Chức vụ",
  workplace: "Nơi làm việc",
  start: "Hiệu lực từ ngày",
  end: "Đến ngày",
  signer: "Người ký",
  signed: "Ngày ký",
  terminated: "Ngày thanh lý",
  reason: "Lý do thanh lý",
  status: "Tình trạng",
  created: "Ngày tạo",
  creator: "Người tạo",
  parent: "Hợp đồng cha",
  employeeStatus: "Trạng thái nhân sự",
  appendix: "Phụ lục hợp đồng",
  note: "Mô tả",
  authorization: "Giấy uỷ quyền số",
  currency: "Mã tiền tệ",
  rate: "Tỷ giá",
  files: "Số lượng file đính kèm",
  joined: "Ngày vào làm",
  left: "Ngày nghỉ việc",
  gender: "Giới tính",
  education: "Trình độ học vấn",
  working: "Đang làm việc",
  effective: "Ngày hiệu lực",
  direction: "Biến động",
  decided: "Ngày quyết định",
  kind: "Loại quyết định",
  today: "Ngày hiện tại"
};
const common = ["employee", "employeeCode", "name", "department", "position", "jobTitle", "employeeStatus", "created"];
const columns = {
  contract: Object.keys(labels).slice(0, Object.keys(labels).indexOf("joined")).concat("today"),
  insurance: [...common, "direction", "effective", "today"],
  staff: [...common, "joined", "left", "gender", "education", "working", "today"],
  decision: [...common, "decided", "kind", "today"]
};
const sources = { contract: "Hợp đồng lao động", staff: "Hồ sơ nhân sự", decision: "Quyết định", insurance: "Hồ sơ Bảo hiểm" };
const dates = ["start", "end", "signed", "terminated", "created", "joined", "left", "effective", "decided", "today"];
const dateOps = {
  eq: "bằng",
  before: "trước ngày",
  after: "sau ngày",
  between: "trong khoảng",
  beforeToday: "trước hiện tại",
  today: "là hôm nay",
  afterToday: "sau ngày hiện tại",
  lastWeek: "trong tuần trước",
  week: "trong tuần hiện tại",
  nextWeek: "trong tuần sau",
  lastMonth: "trong tháng trước",
  month: "trong tháng hiện tại",
  nextMonth: "trong tháng sau",
  lastYear: "trong năm trước",
  year: "trong năm hiện tại",
  nextYear: "trong năm sau",
  soon: "trong 45 ngày tới",
  empty: "trống",
  filled: "không trống"
};
const textOps = {
  contains: "chứa cụm từ",
  excludes: "không chứa cụm từ",
  eq: "bằng",
  neq: "khác",
  in: "thuộc",
  notIn: "không thuộc",
  empty: "trống",
  filled: "không trống"
};
const options: Record<string, string[]> = {
  direction: ["Tăng", "Giảm"],
  working: ["Có", "Không"],
  gender: ["Nam", "Nữ"],
  status: ["Đang hiệu lực", "Hết hiệu lực", "Chờ hiệu lực", "Đã thanh lý", "Đã gia hạn"],
  employeeStatus: ["Đang làm việc", "Đang tiếp nhận", "Đang nghỉ việc", "Đã nghỉ việc"]
};
const needsDate = (r: Rule) => dates.includes(r.field) && ["eq", "before", "after", "between"].includes(r.op);
const valid = (r: Rule) => {
  if (dates.includes(r.field)) {
    const [a, b] = r.value.split(",");
    return !needsDate(r) || Boolean(a && (r.op !== "between" || (b && a <= b)));
  }
  return ["empty", "filled"].includes(r.op) || !!r.value.trim();
};
function RuleEditor({ rule, change, remove }: { rule: Rule; change: (r: Rule) => void; remove: () => void }) {
  const { field, op, value } = rule;
  const label = labels[field];
  const date = dates.includes(field);
  const preset = date && !needsDate(rule) && !["empty", "filled"].includes(op);
  const [a, b] = value.split(",");
  const set = (value: string) => change({ ...rule, value });
  return (
    <div className={s.rule}>
      <div>
        <span>{label}</span>
        <select aria-label={"Toán tử " + label} value={op} onChange={(e) => change({ ...rule, op: e.target.value, value: "" })}>
          {Object.entries(date ? dateOps : textOps).map(([key, name]) => (
            <option key={key} value={key}>
              {key === "month" && op === "month" ? "trong" : name}
            </option>
          ))}
        </select>
        <button type="button" aria-label={"Xóa điều kiện " + label} onClick={remove}>
          <X size={14} />
        </button>
      </div>
      {["empty", "filled"].includes(op) ? null : preset ? (
        <select aria-label={"Kỳ " + label} value={op} onChange={(e) => change({ ...rule, op: e.target.value, value: "" })}>
          {Object.entries(dateOps)
            .filter(([k]) => !["eq", "before", "after", "between", "empty", "filled"].includes(k))
            .map(([key, v]) => (
              <option value={key} key={key}>
                {v.replace(/^trong /, "").replace(/^./, (c) => c.toUpperCase())}
              </option>
            ))}
        </select>
      ) : date ? (
        <>
          <input
            type="date"
            aria-label={label}
            value={a || ""}
            onChange={(e) => set(e.target.value + (op === "between" ? "," + (b || "") : ""))}
          />
          {op === "between" && (
            <input type="date" aria-label={"Đến " + label} min={a} value={b || ""} onChange={(e) => set(a + "," + e.target.value)} />
          )}
        </>
      ) : options[field] && ["eq", "neq"].includes(op) ? (
        <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
          <option value="">Chọn {label.toLowerCase()}</option>
          {options[field].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      ) : (
        <input
          aria-label={label}
          maxLength={240}
          value={value}
          placeholder={["in", "notIn"].includes(op) ? "Phân tách bằng dấu phẩy" : "Từ khóa"}
          onChange={(e) => set(e.target.value)}
        />
      )}
    </div>
  );
}
function Conditions({
  source,
  groups,
  update
}: {
  source: Scope;
  groups: { rules: Rule[] }[];
  update: (items: { rules: Rule[] }[]) => void;
}) {
  const shown = groups.length ? groups : [{ rules: [] }];
  return (
    <div className={s.conditions}>
      Điều kiện lọc
      {shown.map(({ rules }, i) => {
        const write = (rules: Rule[]) => update(shown.map((g, j) => (j === i ? { rules } : g)));
        return (
          <div key={i}>
            {i > 0 && <b>Hoặc</b>}
            <div className={s.group}>
              {rules.map((r, k) => (
                <RuleEditor
                  key={k}
                  rule={r}
                  change={(v) => write(rules.map((entry, j) => (j === k ? v : entry)))}
                  remove={() =>
                    rules.length === 1 ? update(shown.filter((_, j) => j !== i)) : write(rules.filter((_, j) => j !== k))
                  }
                />
              ))}
              <div className={s.add}>
                <select
                  aria-label={"Thêm điều kiện nhóm " + (i + 1)}
                  disabled={rules.length >= 12}
                  value=""
                  onChange={(e) => {
                    const field = e.target.value;
                    if (field)
                      write([
                        ...rules,
                        { field, op: dates.includes(field) ? "month" : options[field] ? "eq" : "contains", value: "" }
                      ]);
                  }}
                >
                  <option value="">+ Điều kiện</option>
                  {columns[source].map((key) => (
                    <option key={key} value={key}>
                      {labels[key]}
                    </option>
                  ))}
                </select>
                {i === shown.length - 1 && (
                  <button
                    type="button"
                    disabled={shown.length >= 8 || !rules.length}
                    onClick={() => update([...shown, { rules: [] }])}
                  >
                    Hoặc
                  </button>
                )}
                {shown.length > 1 && (
                  <button type="button" aria-label={"Xóa nhóm " + (i + 1)} onClick={() => update(shown.filter((_, k) => i !== k))}>
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
function InsuranceRegister({ id, refresh }: { id: string; refresh: () => void }) {
  const [data, setData] = useState<InsuranceData>();
  const [q, search] = useState("");
  const [who, choose] = useState("");
  const [date, pick] = useState("");
  const [kind, setKind] = useState(id === "insuranceDown" ? "decrease" : "increase");
  const [message, say] = useState("");
  const [busy, toggle] = useState(false);
  const [remove, ask] = useState("");
  const [tick, reset] = useState(0);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(
      () =>
        void getInsuranceData(q).then((r) => {
          if (live) {
            if (r.ok) setData(r.data);
            else say(r.error);
          }
        }),
      180
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, tick]);
  const submit = async () => {
    toggle(true);
    say("");
    try {
      const result = await saveMovement(remove || { employeeId: who, kind, effectiveDate: date });
      if (!result.ok) {
        say(result.error);
        return;
      }
      say(remove ? "Đã xóa biến động." : "Đã ghi nhận biến động.");
      ask("");
      reset((n) => n + 1);
      refresh();
    } finally {
      toggle(false);
    }
  };
  return (
    <details className={s.register}>
      <summary>Biến động bảo hiểm nội bộ</summary>
      <p>Ghi nhận vào sổ nội bộ ngay khi lưu. Không gửi hồ sơ đến 1‑IVAN.</p>
      <label>
        Tìm nhân sự
        <input
          value={q}
          maxLength={100}
          placeholder="Mã NV, họ và tên"
          onChange={(e) => {
            search(e.target.value);
            choose("");
            ask("");
            setData(undefined);
            say("");
          }}
        />
      </label>
      <label>
        Nhân sự
        <select value={who} onChange={(e) => choose(e.target.value)}>
          <option value="">Chọn nhân sự</option>
          {data?.employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.code} - {e.fullName}
            </option>
          ))}
        </select>
      </label>
      <label>
        Nghiệp vụ
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="increase">Báo tăng</option>
          <option value="decrease">Báo giảm</option>
        </select>
      </label>
      <label>
        Ngày hiệu lực
        <input type="date" value={date} onChange={(e) => pick(e.target.value)} />
      </label>
      <button type="button" disabled={busy || !who || !date || !!remove} onClick={submit}>
        Lưu biến động
      </button>
      <p role="status">{message}</p>
      {data?.movements.map((m) => (
        <div className={s.row} key={m.id}>
          <span>
            {m.employee.code} · {m.kind === "increase" ? "Tăng" : "Giảm"} ·{" "}
            {m.effectiveDate.slice(0, 10).split("-").reverse().join("/")}
          </span>
          {remove === m.id ? (
            <>
              <button type="button" disabled={busy} onClick={submit}>
                Xác nhận xóa
              </button>
              <button type="button" onClick={() => ask("")}>
                Hủy
              </button>
            </>
          ) : (
            <button type="button" disabled={busy} onClick={() => ask(m.id)}>
              Xóa
            </button>
          )}
        </div>
      ))}
      {data && data.movements.length === 50 && <p>Hiển thị 50 biến động gần nhất. Tìm theo mã để thu hẹp danh sách.</p>}
    </details>
  );
}
export function MetricQuickFilter({ fields, apply }: { fields: string[]; apply: (rules: Rule[]) => void }) {
  const [terms, set] = useState<Record<string, string>>({});
  const [active, mark] = useState(false);
  return (
    <details className={s.quick}>
      <summary>Bộ lọc menu{active ? " •" : ""}</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const rules = fields
            .filter((f) => terms[f]?.trim())
            .map((field) => ({ field, op: dates.includes(field) || options[field] ? "eq" : "contains", value: terms[field].trim() }));
          mark(!!rules.length);
          apply(rules);
        }}
      >
        {fields.map((f) => (
          <label key={f}>
            {labels[f]}
            {options[f] ? (
              <select value={terms[f] ?? ""} onChange={(e) => set({ ...terms, [f]: e.target.value })}>
                <option value="">Tất cả</option>
                {options[f].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            ) : (
              <input
                type={dates.includes(f) ? "date" : "text"}
                value={terms[f] ?? ""}
                onChange={(e) => set({ ...terms, [f]: e.target.value })}
                maxLength={240}
              />
            )}
          </label>
        ))}
        <button type="submit">Áp dụng</button>
        <button
          type="button"
          onClick={() => {
            set({});
            mark(false);
            apply([]);
          }}
        >
          Xóa lọc
        </button>
      </form>
    </details>
  );
}
export function MetricSettings({
  id,
  config,
  save,
  close,
  canRegister,
  refresh
}: {
  id: string;
  config?: MetricConfig;
  save: (value: MetricConfig) => void;
  close: () => void;
  canRegister: boolean;
  refresh: () => void;
}) {
  const [tab, select] = useState(0);
  const [value, set] = useState<MetricConfig>(
    () => config ?? { label: metricNames[id], description: "", color: colorFor(id), kind: defaultKind(id) }
  );
  const patch = (next: Partial<MetricConfig>) => set((v) => ({ ...v, ...next }));
  const source = value.source ?? presetSource(id);
  const rules = defaultRules(id);
  const groups = value.groups ?? (rules.length ? [{ rules }] : []);
  const mode = value.mode ?? (id === "expiring" ? "distinct" : "count");
  const numeric = !["count", "distinct"].includes(mode);
  const validGroups = groups.every((g) => g.rules.length && g.rules.every(valid));
  const number = defaultKind(id) === "number";
  return createPortal(
    <div
      className={s.overlay}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section className={s.settings} role="dialog" aria-modal="true" aria-label="Thống kê số liệu">
        <header>
          Thống kê số liệu
          <button type="button" aria-label="Đóng" onClick={close}>
            <X size={16} />
          </button>
        </header>
        <nav>
          {["Dữ Liệu", "Giao Diện", "Nguồn Dữ Liệu"].map((name, i) => (
            <button key={name} type="button" aria-pressed={i === tab} onClick={() => select(i)}>
              {name}
            </button>
          ))}
        </nav>
        <div className={s.body}>
          {tab === 0 ? (
            <>
              <label>
                Nhãn
                <input maxLength={120} value={value.label} onChange={(e) => patch({ label: e.target.value })} />
              </label>
              <label>
                Mô tả
                <input maxLength={240} value={value.description} onChange={(e) => patch({ description: e.target.value })} />
              </label>
              <details open>
                <summary>Bộ lọc dữ liệu</summary>
                <label>
                  Đối tượng
                  <select
                    value={source}
                    disabled={!number}
                    onChange={(e) =>
                      patch({ source: e.target.value as Scope, groups: [], mode: "count", column: undefined, menuFields: [] })
                    }
                  >
                    {Object.entries(sources).map(([k, n]) => (
                      <option value={k} key={k}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <Conditions source={source} groups={groups} update={(groups) => patch({ groups })} />
                <label>
                  Cách thống kê
                  <select
                    value={mode}
                    onChange={(e) =>
                      patch({
                        mode: e.target.value as MetricConfig["mode"],
                        column: e.target.value === "count" ? undefined : e.target.value === "distinct" ? "employee" : "files"
                      })
                    }
                  >
                    <option value="count">Đếm số bản ghi</option>
                    <option value="distinct">Đếm số bản ghi duy nhất</option>
                    {number && source === "contract" && (
                      <>
                        <option value="sum">Tính tổng giá trị</option>
                        <option value="max">Giá trị lớn nhất</option>
                        <option value="min">Giá trị bé nhất</option>
                        <option value="average">Trung bình cộng</option>
                      </>
                    )}
                  </select>
                </label>
                <label>
                  Trường tính toán
                  <select
                    value={mode === "count" ? "" : (value.column ?? "employee")}
                    disabled={mode === "count"}
                    onChange={(e) => patch({ column: e.target.value as MetricConfig["column"] })}
                  >
                    {mode === "count" ? (
                      <option value="">Trường tính toán</option>
                    ) : numeric ? (
                      <>
                        <option value="files">Số lượng file đính kèm</option>
                        <option value="hours">Giờ làm việc</option>
                        <option value="rate">Tỷ giá</option>
                      </>
                    ) : (
                      <>
                        <option value="employee">Nhân sự</option>
                        {source === "contract" && (
                          <>
                            <option value="signer">Người ký</option>
                            <option value="parent">Hợp đồng cha</option>
                            <option value="files">Số lượng file đính kèm</option>
                          </>
                        )}
                      </>
                    )}
                  </select>
                </label>
                <label>
                  Bộ lọc menu
                  <select
                    value=""
                    disabled={(value.menuFields?.length ?? 0) >= 12}
                    onChange={(e) => {
                      if (e.target.value) patch({ menuFields: [...(value.menuFields ?? []), e.target.value] });
                    }}
                  >
                    <option value="">Chọn trường</option>
                    {columns[source]
                      .filter((f) => !value.menuFields?.includes(f))
                      .map((f) => (
                        <option key={f} value={f}>
                          {labels[f]}
                        </option>
                      ))}
                  </select>
                </label>
                <div className={s.chips}>
                  {value.menuFields?.map((f) => (
                    <button type="button" key={f} onClick={() => patch({ menuFields: value.menuFields?.filter((k) => k !== f) })}>
                      {labels[f]} <X size={12} />
                    </button>
                  ))}
                </div>
              </details>
              {source === "insurance" && canRegister && <InsuranceRegister id={id} refresh={refresh} />}
            </>
          ) : tab === 2 ? (
            <>
              <strong>Nguồn dữ liệu thống kê</strong>
              {["Tất cả dữ liệu cá nhân", "Tất cả dữ liệu cá nhân tạo"].map((n, i) => (
                <label key={n} className={s.radio}>
                  <input type="radio" name="mine" checked={!!value.mine === !!i} onChange={() => patch({ mine: !!i })} />
                  {n}
                </label>
              ))}
            </>
          ) : (
            <>
              {!number && (
                <label>
                  Kiểu hiển thị
                  <select value={value.kind} onChange={(e) => patch({ kind: e.target.value as MetricConfig["kind"] })}>
                    <option value="bar">Biểu đồ cột</option>
                    <option value="pie">Biểu đồ tròn</option>
                    <option value="number">Số liệu</option>
                  </select>
                </label>
              )}
              {value.kind === "number" && (
                <>
                  <strong>Bố cục</strong>
                  <div className={s.layouts}>
                    {["123 · Nhãn", "Nhãn · 123", "◉ Nhãn 123", "◉ 123 Nhãn"].map((n, i) => (
                      <button key={n} type="button" aria-pressed={(value.layout ?? 2) === i} onClick={() => patch({ layout: i })}>
                        {n}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <strong>Ô chứa</strong>
              <label className={s.radio}>
                <input type="checkbox" checked={value.border ?? true} onChange={(e) => patch({ border: e.target.checked })} />
                Đường viền
              </label>
              <label>
                Màu nền
                <input type="color" value={value.background ?? "#ffffff"} onChange={(e) => patch({ background: e.target.value })} />
              </label>
              <label>
                Căn chỉnh
                <select value={value.align ?? "left"} onChange={(e) => patch({ align: e.target.value as MetricConfig["align"] })}>
                  <option value="left">Trái</option>
                  <option value="center">Giữa</option>
                  <option value="right">Phải</option>
                </select>
              </label>
              <label>
                Màu sắc
                <input type="color" value={value.color} onChange={(e) => patch({ color: e.target.value })} />
              </label>
              {value.kind === "number" && (
                <label>
                  Định dạng
                  <select value={value.digits ?? 0} onChange={(e) => patch({ digits: Number(e.target.value) })}>
                    {[0, 1, 2, 3].map((d) => (
                      <option key={d} value={d}>
                        {(123678).toFixed(d)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </>
          )}
        </div>
        <footer>
          {!validGroups && <small>Hoàn tất điều kiện lọc hoặc xóa nhóm trống.</small>}
          <button type="button" disabled={!value.label.trim() || !validGroups} onClick={() => save(value)}>
            CẬP NHẬT
          </button>
        </footer>
      </section>
    </div>,
    document.body
  );
}
