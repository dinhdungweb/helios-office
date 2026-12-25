"use client";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { CaretDown, Plus, X } from "@/lib/icons";
import { FormSelect, FormDatePicker, FormCheckbox } from "@/components/ui/form-controls";
import { FormTimePicker } from "@/components/ui/form-time-picker";
import { Keywords } from "../user/contract-template-catalog";
import { WarningEmail, type MailHandle } from "./warning-email";
import { saveWarning } from "@/lib/contract-warning-actions";
import {
  warningsPath,
  type Choice,
  type Choices,
  type WarningInput,
  type WarningRecord,
  type WarningSetting,
  type Term,
  type Criterion
} from "@/lib/contract-warnings";
import css from "./warning.module.css";

const dates = {
  startDate: "Hiệu lực từ ngày",
  endDate: "Đến ngày",
  signedDate: "Ngày ký",
  terminatedAt: "Ngày thanh lý",
  createdAt: "Ngày tạo"
};
const fields = {
  employeeId: "Nhân sự",
  jobLevelId: "Cấp bậc",
  managerId: "Người quản lý trực tiếp",
  name: "Tên hợp đồng",
  contractTypeId: "Hình thức hợp đồng",
  departmentId: "Phòng ban",
  positionId: "Vị trí",
  jobTitleId: "Chức vụ",
  workplaceId: "Nơi làm việc",
  startDate: dates.startDate,
  endDate: dates.endDate,
  signerId: "Người ký",
  signedDate: dates.signedDate,
  terminatedAt: dates.terminatedAt,
  terminationReason: "Lý do thôi việc",
  status: "Tình trạng",
  createdAt: dates.createdAt,
  createdById: "Người tạo",
  renewedFromId: "Hợp đồng cha",
  employeeStatus: "Trạng thái nhân sự",
  appendix: "Phụ lục hợp đồng",
  currentContract: "Hợp đồng hiện tại của nhân sự",
  fileCount: "Số lượng file đính kèm",
  currencyCode: "Mã tiền tệ",
  exchangeRate: "Tỷ giá"
};
const empty = { empty: "rỗng", present: "khác rỗng" };
const compare = {
  gt: "lớn hơn",
  gte: "lớn hơn hoặc bằng",
  lt: "nhỏ hơn",
  lte: "nhỏ hơn hoặc bằng",
  ne: "khác",
  eq: "bằng",
  between: "thuộc khoảng",
  ...empty
};
const auto = {
  today: "NGÀY HIỆN TẠI",
  first: "ĐẦU THÁNG",
  last: "CUỐI THÁNG",
  start: "NGÀY BẮT ĐẦU",
  finish: "NGÀY KẾT THÚC"
};
const tabs = ["Điều kiện lọc", "Cảnh báo trên danh sách", "Cảnh báo qua thông báo", "Cảnh báo qua email"];
const keywords = {
  personnel_name: "Tên nhân sự",
  personnel_code: "Mã NV",
  code: "Mã HĐ",
  name: "Tên hợp đồng",
  date_start: "Hiệu lực từ ngày",
  date_finish: "Đến ngày",
  date_sign: "Ngày ký",
  department_name: "Phòng ban"
};
const choices = (obj: Record<string, string>) => Object.entries(obj).map(([id, name]) => ({ id, name }));
const blank = (): Criterion => ({ fn: "", field: "", op: "", values: [], offset: 0, unit: "day" });
const setting = (): WarningSetting => ({
  groups: [{ all: [blank()] }],
  color: "",
  background: "",
  inApp: { recipients: [], body: "" },
  email: { recipients: [], body: "" }
});
const palette =
  "000000 434343 666666 999999 b7b7b7 cccccc d9d9d9 efefef f3f3f3 ffffff b71c1c e64a19 ff8f00 827717 388e3c 00838f 1565c0 3949ab 6a1b9a 880e4f d32f2f f4511e ffb300 908a1e 43a047 0097a7 1e88e5 3f51b5 8e24aa ad1457 f44336 ff7043 ffc107 9e9d24 4caf50 00acc1 2196f3 5c6bc0 ab47bc c2185b e57373 ffab91 ffd54f cddc39 81c784 4dd0e1 64b5f6 9fa8da ce93d8 f06292 f4c7c3 ffccbc ffecb3 f0f4c3 c8e6c9 b2ebf2 bbdefb c5cae9 e1bee7 f8bbd0".split(
    " "
  );

function Select({
  label,
  value,
  options,
  clear,
  change
}: {
  label: string;
  clear?: () => void;
  value: string;
  options: Record<string, string>;
  change: (v: string) => void;
}) {
  const control = (
    <FormSelect
      ariaLabel={label}
      menuLabel={label}
      placeholder={label}
      options={Object.entries(options).map(([value, label]) => ({ value, label }))}
      value={value}
      onValueChange={change}
    />
  );
  if (!value || !clear) return control;
  return (
    <div className={css.selected}>
      {control}
      <button type="button" aria-label={`Xóa hết: ${label}`} title="Xóa hết" onClick={clear}>
        <X size={16} />
      </button>
    </div>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={css.field}>
      <span>
        {label.replace(" *", "")}
        {label.endsWith("*") && <b> *</b>}
      </span>
      {children}
    </div>
  );
}
function Many({
  label,
  options,
  values,
  change
}: {
  label: string;
  options: Choice[];
  values: string[];
  change: (v: string[]) => void;
}) {
  const [q, search] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const selected = values.map((id) => ({ id, name: options.find((o) => o.id === id)?.name || id }));
  const hidden = selected
    .slice(0, -1)
    .map((o) => o.name)
    .join(", ");
  const toggle = (id: string) => change(values.includes(id) ? values.filter((v) => v !== id) : [...values, id]);
  return (
    <div className={css.many}>
      {hidden && (
        <button
          className={css.count}
          type="button"
          title={hidden}
          aria-label={`Xem thêm ${values.length - 1} lựa chọn`}
          onClick={() => input.current?.focus()}
        >
          {values.length - 1}+
        </button>
      )}
      {selected.slice(-1).map(({ id, name }) => (
        <button type="button" key={id} title={name} onClick={() => toggle(id)}>
          <span>{name}</span>
          <X size={13} />
        </button>
      ))}
      {values.length > 0 && (
        <button
          type="button"
          className={css.clear}
          title="Xóa hết"
          aria-label={`Xóa hết: ${label}`}
          onClick={() => {
            change([]);
            search("");
          }}
        >
          <X size={16} />
        </button>
      )}
      <input
        ref={input}
        aria-label={label}
        value={q}
        placeholder={values.length ? "" : label}
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") e.currentTarget.blur();
        }}
      />
      <div>
        {options
          .filter((o) => o.name.toLowerCase().includes(q.toLowerCase()))
          .map((o) => (
            <div key={o.id} onMouseDown={(e) => e.preventDefault()}>
              <FormCheckbox
                label={o.name}
                checked={values.includes(o.id)}
                onChange={() => {
                  toggle(o.id);
                  search("");
                }}
              />
            </div>
          ))}
      </div>
    </div>
  );
}
function Color({ label, value, change }: { label: string; value: string; change: (v: string) => void }) {
  const [open, set] = useState(false);
  const apply = (v: string) => {
    change(v);
    set(false);
  };
  return (
    <Field label={label}>
      <div
        className={css.color}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) set(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") set(false);
        }}
      >
        <button aria-label={label} onClick={() => set(!open)}>
          <span style={{ background: value || undefined }} />
          <CaretDown size={15} />
        </button>
        {open && (
          <section>
            <button onClick={() => apply("")}>Để trống</button>
            <button onClick={() => apply("transparent")}>Trong suốt</button>
            <label>
              Nhập tay{" "}
              <input
                type="color"
                value={value.startsWith("#") ? value : "#000000"}
                onChange={(e) => change(e.target.value)}
              />
            </label>
            <div>
              {palette.map((v) => (
                <button
                  key={v}
                  aria-label={"#" + v}
                  title={"#" + v}
                  style={{ background: "#" + v }}
                  onClick={() => apply("#" + v)}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </Field>
  );
}
const numbers = { exchangeRate: "Tỷ giá", fileCount: "Số lượng file đính kèm" };
const functions = { ROUND: "Làm tròn số", MONTH: "Lấy ra tháng của giá trị ngày", YEAR: "Lấy ra năm của giá trị ngày" };
function FunctionPicker({ value, change }: { value?: string; change: (s: string) => void }) {
  const [open, toggle] = useState(false);
  return (
    <span
      className={css.fn}
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
      }}
    >
      <button type="button" aria-label="Hàm" aria-expanded={open} onClick={() => toggle(!open)}>
        {value || "F"} {!value && <CaretDown size={15} />}
      </button>
      {value && (
        <button aria-label="Xóa hàm" onClick={() => change("")}>
          ×
        </button>
      )}
      {open && (
        <span className={css.fnMenu}>
          {Object.entries(functions).map(([k, label]) => (
            <button
              type="button"
              key={k}
              onClick={() => {
                change(k);
                toggle(false);
              }}
            >
              <b>{k}</b>
              {label}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
function formulas(c: Criterion) {
  return Array.from({ length: c.op === "between" ? 2 : 1 }, (_, i) => {
    const terms: Term[] = [{ sign: "+", value: c.values[i] ?? "" }];
    if (!c.fn && Object.hasOwn(dates, c.field) && c.offset)
      terms.push({ sign: c.offset < 0 ? "-" : "+", value: String(Math.abs(c.offset)), unit: c.unit });
    return c.formulas?.[i] ?? { terms };
  });
}
function FormulaInput({ terms, change, date }: { terms: Term[]; change: (t: Term[]) => void; date: boolean }) {
  const [menu, show] = useState<number | null>(null);
  const set = (i: number, v: Term) => {
    change(terms.map((old, j) => (i === j ? v : old)));
    show(null);
  };
  const add = (i: number) => {
    const next = [...terms];
    next.splice(i + 1, 0, { sign: "+", value: "" });
    change(next);
    show(null);
  };
  const remove = (i: number) => {
    const next = terms.filter((_, j) => j !== i);
    if (!next.length || (date && !i)) next.unshift({ value: "", sign: "+" });
    change(next.map((t, j) => (j ? t : { ...t, sign: "+" })));
    show(null);
  };
  return (
    <section className={css.formula}>
      {terms.map((t, i) => {
        const offset =
          (date ||
            !!t.unit ||
            (!terms[0].fn &&
              (Object.hasOwn(auto, terms[0].value) ||
                Object.hasOwn(dates, terms[0].value) ||
                /^\d{4}-/.test(terms[0].value)))) &&
          i > 0;
        const day =
          date ||
          t.fn === "MONTH" ||
          t.fn === "YEAR" ||
          Object.hasOwn(auto, t.value) ||
          Object.hasOwn(dates, t.value) ||
          /^\d{4}-/.test(t.value);
        const fixed = t.value === "fixed" || /^\d{4}-/.test(t.value);
        const update = (patch: Partial<Term>) => set(i, { ...t, ...patch });
        const reset = () => set(i, { sign: t.sign, value: "" });
        return (
          <div
            className={css.term}
            key={i}
            tabIndex={-1}
            onKeyDown={(e) => {
              if (e.key === "Escape") show(null);
            }}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) show(null);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.currentTarget.focus();
              show(i);
            }}
          >
            {i > 0 && (
              <span className={css.sign}>
                <Select
                  label="Phép tính"
                  clear={() => remove(i)}
                  value={t.sign}
                  options={{ "+": "+", "-": "−" }}
                  change={(sign) => update({ sign })}
                />
              </span>
            )}
            {offset ? (
              t.unit === "range" ? (
                <>
                  từ{" "}
                  <FormDatePicker
                    ariaLabel="Từ ngày"
                    placeholder="dd/mm/yyyy"
                    value={t.value}
                    onValueChange={(value) => update({ value })}
                  />
                  đến{" "}
                  <FormDatePicker
                    ariaLabel="Đến ngày"
                    placeholder="dd/mm/yyyy"
                    value={t.until || ""}
                    onValueChange={(until) => update({ until })}
                  />
                </>
              ) : t.unit ? (
                <>
                  <input
                    type="number"
                    aria-label="Số lượng"
                    min={1}
                    max={99999}
                    value={t.value}
                    onChange={(e) => update({ value: e.target.value })}
                  />
                  <span className={css.unit}>
                    <Select
                      label="Đơn vị"
                      clear={reset}
                      value={t.unit}
                      options={{ hour: "giờ", day: "ngày", month: "tháng", year: "năm" }}
                      change={(unit) => update({ unit })}
                    />
                  </span>
                </>
              ) : (
                <Select
                  label="Trường, giá trị, ..."
                  value=""
                  options={{ range: "Khoảng thời gian", day: "+/- ngày, tháng, năm" }}
                  change={(unit) => update({ unit, value: unit === "day" ? "1" : "" })}
                />
              )
            ) : (
              <>
                {!date && (!day || !!t.fn) && (
                  <FunctionPicker
                    value={t.fn}
                    change={(fn) => update({ fn, value: day && fn !== "ROUND" ? t.value : "" })}
                  />
                )}
                {day ? (
                  fixed ? (
                    <span className={css.fixed}>
                      <FormDatePicker
                        ariaLabel="Thời gian cố định"
                        placeholder="dd/mm/yyyy"
                        value={t.value === "fixed" ? "" : t.value}
                        onValueChange={(value) => update({ value })}
                      />
                      <button onClick={reset}>×</button>
                    </span>
                  ) : Object.hasOwn(auto, t.value) ? (
                    <Select
                      label="Thời gian tự động"
                      clear={reset}
                      value={t.value}
                      options={auto}
                      change={(value) => update({ value })}
                    />
                  ) : (
                    <Select
                      label="Trường, giá trị, ..."
                      clear={reset}
                      value={t.value}
                      options={{ today: "Thời gian tự động", fixed: "Thời gian cố định", ...dates }}
                      change={(value) => update({ value })}
                    />
                  )
                ) : t.value === "number" || /^-?\d/.test(t.value) ? (
                  <input
                    aria-label="Chọn cụ thể"
                    type="number"
                    step="any"
                    value={t.value === "number" ? "" : t.value}
                    onChange={(e) => update({ value: e.target.value || "number" })}
                  />
                ) : (
                  <Select
                    label="Trường, giá trị, ..."
                    clear={reset}
                    value={t.value}
                    options={{ number: "Chọn cụ thể", ...numbers }}
                    change={(value) => update({ value })}
                  />
                )}
              </>
            )}
            <button
              aria-label="Tùy chọn toán hạng"
              title="Tùy chọn toán hạng"
              className={css.more}
              onClick={() => show(menu === i ? null : i)}
            >
              ⋮
            </button>
            {menu === i && (
              <div className={css.fnMenu}>
                <button onClick={reset}>Chọn lại toán hạng</button>
                <button disabled={terms.length >= 32} onClick={() => add(i)}>
                  Thêm phép tính
                </button>
                <button onClick={() => remove(i)}>Xóa toán hạng</button>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
function Condition({
  c,
  options,
  change,
  remove
}: {
  c: Criterion;
  options: Choices;
  change: (patch: Partial<Criterion>) => void;
  remove: () => void;
}) {
  const date = !c.fn && Object.hasOwn(dates, c.field),
    numeric = !!c.fn || Object.hasOwn(numbers, c.field);
  const parts = formulas(c);
  return (
    <div className={css.condition}>
      <div className={css.functionField}>
        <FunctionPicker
          value={c.fn}
          change={(fn) => {
            const compatible = !fn || Object.hasOwn(fn === "ROUND" ? numbers : dates, c.field);
            const values =
              compatible &&
              (fn ||
                !Object.hasOwn(dates, c.field) ||
                c.values.every((v) => Object.hasOwn(dates, v) || Object.hasOwn(auto, v) || /^\d{4}-/.test(v)))
                ? c.values
                : [];
            const next = parts.map(({ terms }) => ({
              terms: terms.map((t, i) => (!i && t.fn === c.fn && c.fn && c.fn !== "ROUND" ? { ...t, fn } : t))
            }));
            change({
              fn,
              field: compatible ? c.field : "",
              values,
              formulas: compatible && values.length ? next : undefined,
              offset: 0
            });
          }}
        />
        <Select
          label="Chọn trường"
          clear={() => change({ ...blank(), formulas: undefined, fn: c.fn || "" })}
          value={c.field}
          options={c.fn === "ROUND" ? numbers : c.fn ? dates : fields}
          change={(field) => change({ ...blank(), formulas: undefined, fn: c.fn || "", field })}
        />
      </div>
      <div>
        <Select
          label="So sánh"
          clear={() => change({ op: "" })}
          value={c.op}
          options={date || numeric ? compare : { in: "thuộc", out: "không thuộc", ...empty }}
          change={(op) =>
            change({
              op,
              values: Object.hasOwn(empty, op)
                ? []
                : date || numeric
                  ? c.values.slice(0, op === "between" ? 2 : 1)
                  : c.values,
              formulas: Object.hasOwn(empty, op) ? undefined : c.formulas?.slice(0, op === "between" ? 2 : 1)
            })
          }
        />
      </div>
      {!Object.hasOwn(empty, c.op) &&
        (date || numeric ? (
          parts.map(({ terms }, i) => (
            <FormulaInput
              key={i}
              terms={terms}
              date={date}
              change={(updated) => {
                const formulas = parts.map((p, j) => (i === j ? { terms: updated } : p));
                change({ formulas, values: formulas.map((p) => p.terms[0].value), offset: 0 });
              }}
            />
          ))
        ) : options[c.field] ? (
          <Many label="Chọn cụ thể" options={options[c.field]} values={c.values} change={(values) => change({ values })} />
        ) : (
          <input
            placeholder="Trường, giá trị, ..."
            value={c.values.join(", ")}
            onChange={(e) => change({ values: e.target.value.split(",").map((x) => x.trimStart()) })}
          />
        ))}
      <button aria-label="Xóa điều kiện" onClick={remove}>
        <X size={15} />
      </button>
    </div>
  );
}
export function WarningEditor({
  current,
  edit,
  choices: catalog,
  canList
}: {
  canList: boolean;
  current?: WarningRecord;
  edit: boolean;
  choices: Choices;
}) {
  const [data, set] = useState<WarningInput>(() =>
    current
      ? {
          title: current.title,
          description: current.description,
          from: current.from,
          until: current.until,
          settings: current.settings,
          version: edit ? current.version : undefined
        }
      : { title: "", description: "", from: "", until: "", settings: [setting()] }
  );
  const [target, setTarget] = useState(current ? "contract" : "");
  const [index, select] = useState(0),
    [tab, show] = useState(0),
    [error, fail] = useState(""),
    [busy, start] = useTransition();
  const mail = useRef<MailHandle>(null);
  const plain = useRef<HTMLTextAreaElement>(null);
  const [keyDialog, openKeys] = useState(false);
  const listPath = canList ? warningsPath : "/user";

  const router = useRouter(),
    s = data.settings[index] ?? setting(),
    channel = tab === 2 ? "inApp" : "email",
    message = s[channel];
  const options = {
    ...catalog,
    managerId: catalog.employeeId,
    signerId: catalog.employeeId,
    createdById: catalog.employeeId,
    status: choices({
      not_started: "Chưa hiệu lực",
      active: "Đang hiệu lực",
      expired: "Hết hiệu lực",
      terminated: "Đã thanh lý",
      superseded: "Đã thay thế"
    }),
    employeeStatus: choices({
      active: "Đang làm việc",
      onboarding: "Tiếp nhận",
      offboarding: "Đang nghỉ việc",
      resigned: "Đã nghỉ việc"
    }),
    terminationReason: choices({
      resignation: "Nghỉ việc",
      new_contract: "Hợp đồng mới",
      termination_decision: "Quyết định thôi việc"
    }),
    currentContract: choices({ yes: "Có", no: "Không" }),
    appendix: choices({ yes: "Có", no: "Không" })
  };
  const update = (patch: Partial<WarningSetting>) =>
    set({ ...data, settings: data.settings.map((item, i) => (i === index ? { ...item, ...patch } : item)) });
  const changeGroup = (g: number, all: Criterion[]) => {
    const groups = s.groups.flatMap((group, i) => (g !== i ? [group] : all.length ? [{ all }] : []));
    update({ groups: groups.length ? groups : [{ all: [blank()] }] });
  };
  const save = () => {
    if (!data.title.trim()) return fail("Vui lòng nhập tiêu đề.");
    if (!target) return fail("Vui lòng chọn đối tượng.");
    if (!data.settings.length) return fail("Vui lòng thêm cài đặt.");
    if (data.from && data.until && data.from > data.until) return fail("Giờ kết thúc phải sau giờ bắt đầu.");
    for (const [i, item] of data.settings.entries()) {
      if (
        item.groups.some((g) =>
          g.all.some(
            (c) =>
              !c.field ||
              !c.op ||
              (!Object.hasOwn(empty, c.op) &&
                (!c.values.length ||
                  c.values.includes("fixed") ||
                  c.formulas?.some((f) =>
                    f.terms.some(
                      (t) => !t.value || ["fixed", "number"].includes(t.value) || (t.unit === "range" && !t.until)
                    )
                  ) ||
                  c.values.some((v) => !v.trim()) ||
                  (c.op === "between" && c.values.length !== 2)))
          )
        )
      ) {
        select(i);
        show(0);
        return fail("Vui lòng nhập đủ điều kiện lọc.");
      }
      for (const t of ["inApp", "email"] as const)
        if (item[t].body.length > 4000 || (item[t].recipients.length && !item[t].body.trim())) {
          select(i);
          show(t === "inApp" ? 2 : 3);
          return fail(
            item[t].body.length > 4000
              ? "Nội dung vượt quá 4.000 ký tự kể cả định dạng."
              : "Vui lòng nhập nội dung cảnh báo."
          );
        }
    }
    fail("");
    start(async () => {
      const r = await saveWarning(edit && current ? current.id : null, data);
      if (!r.ok) fail(r.error);
      else {
        router.push(listPath as Route);
        router.refresh();
      }
    });
  };
  return (
    <main className={css.editor}>
      <article>
        <details open>
          <summary>
            <CaretDown size={15} /> Cài đặt chung
          </summary>
          <Field label="Tiêu đề *">
            <input
              aria-label="Tiêu đề"
              maxLength={200}
              required
              placeholder="Tên cảnh báo"
              value={data.title}
              onChange={(e) => set({ ...data, title: e.target.value })}
            />
          </Field>
          <Field label="Đối tượng *">
            <Select
              label="Đối tượng"
              value={target}
              options={{ contract: "Hợp đồng lao động" }}
              change={(value) => {
                if (!value || target === value) return;
                setTarget(value);
                select(0);
                show(0);
                set({ ...data, settings: [] });
              }}
            />
          </Field>
          <div className={css.time}>
            <span>Thời gian nhận thông báo</span>
            {(["from", "until"] as const).map((k) => (
              <Field key={k} label={k === "from" ? "Từ" : "Đến"}>
                <FormTimePicker
                  ariaLabel={k === "from" ? "Từ" : "Đến"}
                  value={data[k]}
                  onValueChange={(v) => set({ ...data, [k]: v })}
                />
              </Field>
            ))}
          </div>
          <Field label="Mô tả">
            <textarea
              aria-label="Mô tả"
              maxLength={4000}
              placeholder="Cảnh báo có nội dung gì..."
              value={data.description}
              onChange={(e) => set({ ...data, description: e.target.value })}
            />
          </Field>
        </details>
        <nav className={css.settings}>
          {data.settings.map((_, i) => (
            <div key={i} data-active={index === i}>
              <button onClick={() => select(i)}>Cài đặt {i + 1}</button>
              <button
                aria-label={"Xóa cài đặt " + (i + 1)}
                onClick={() => {
                  set({
                    ...data,
                    settings: data.settings.filter((_, j) => i !== j)
                  });
                  select(0);
                }}
              >
                ×
              </button>
            </div>
          ))}
          <button
            aria-label="Thêm cài đặt"
            disabled={data.settings.length >= 10}
            onClick={() => {
              set({ ...data, settings: [...data.settings, setting()] });
              select(data.settings.length);
              show(0);
            }}
          >
            <Plus size={18} />
          </button>
        </nav>
        {!!data.settings.length && (
          <>
            <nav className={css.tabs}>
              {tabs.map((t, i) => (
                <button aria-pressed={i === tab} key={t} onClick={() => show(i)}>
                  {t}
                </button>
              ))}
              <button disabled title="Chưa kết nối" className={css.ai}>
                1AI FORM
              </button>
            </nav>
            <section key={index + "-" + tab} className={css.body}>
              {!tab ? (
                <>
                  {s.groups.map(({ all }, g) => (
                    <div key={g} className={css.group}>
                      <button className={css.removeGroup} aria-label="Xóa nhóm" onClick={() => changeGroup(g, [])}>
                        <X size={16} />
                      </button>
                      <i>Đồng thời thỏa mãn các điều kiện sau</i>
                      {all.map((c, i) => (
                        <Condition
                          key={i}
                          c={c}
                          options={options}
                          change={(patch) =>
                            changeGroup(
                              g,
                              all.map((row, j) => (j === i ? { ...row, ...patch } : row))
                            )
                          }
                          remove={() =>
                            changeGroup(
                              g,
                              all.filter((_, j) => i !== j)
                            )
                          }
                        />
                      ))}
                      <button
                        className={css.plus}
                        aria-label="Thêm điều kiện"
                        disabled={all.length >= 25}
                        onClick={() => changeGroup(g, [...all, blank()])}
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  ))}
                  <button
                    className={css.plus}
                    aria-label="Thêm nhóm hoặc"
                    disabled={s.groups.length >= 12}
                    onClick={() => update({ groups: [...s.groups, { all: [blank()] }] })}
                  >
                    <Plus size={16} />
                  </button>
                </>
              ) : tab === 1 ? (
                <>
                  <Color label="Màu chữ trên danh sách" value={s.color} change={(color) => update({ color })} />
                  <Color
                    label="Màu nền trên danh sách"
                    value={s.background}
                    change={(background) => update({ background })}
                  />
                </>
              ) : (
                <>
                  <Field label="Người nhận">
                    <Many
                      label="Người nhận"
                      options={[
                        ...choices({
                          creator: "Người tạo hợp đồng lao động",
                          owner: "Người hưởng hợp đồng lao động",
                          manager: "Người quản lý trực tiếp nhân sự lao động",
                          head: "Quản lý phòng ban"
                        }),
                        ...catalog.recipients
                      ]}
                      values={message.recipients}
                      change={(recipients) => update({ [channel]: { ...message, recipients } })}
                    />
                  </Field>
                  <p>
                    Nội dung trích dẫn thông tin (
                    <button className={css.keyword} onClick={() => openKeys(true)}>
                      Từ khóa
                    </button>
                    )
                  </p>
                  {tab === 2 ? (
                    <textarea
                      ref={plain}
                      aria-label="Nội dung"
                      value={message.body}
                      maxLength={4000}
                      onChange={(e) => update({ inApp: { ...message, body: e.target.value } })}
                    />
                  ) : (
                    <WarningEmail
                      ref={mail}
                      openKeys={() => openKeys(true)}
                      value={message.body}
                      onChange={(body) => update({ email: { ...message, body } })}
                    />
                  )}
                  {keyDialog && (
                    <Keywords
                      data={{
                        fields: {
                          ...Object.fromEntries((catalog.keywordOptions ?? []).map((o) => [o.id, o.name])),
                          ...keywords
                        }
                      }}
                      close={() => openKeys(false)}
                      insert={(token) => {
                        if (tab === 3) mail.current?.insert(token);
                        else if (plain.current) {
                          const el = plain.current;
                          el.setRangeText(token, el.selectionStart, el.selectionEnd, "end");
                          update({ inApp: { ...message, body: el.value } });
                          el.focus();
                        }
                      }}
                    />
                  )}
                </>
              )}
            </section>
          </>
        )}
      </article>
      <footer>
        <button className="primary-button" disabled={busy} onClick={save}>
          CẬP NHẬT
        </button>
        <a href={listPath}>HỦY BỎ</a>
        {error && <span role="alert">{error}</span>}
      </footer>
    </main>
  );
}
