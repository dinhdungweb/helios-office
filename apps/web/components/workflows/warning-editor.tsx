"use client";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { CaretDown, Plus, X } from "@/lib/icons";
import { FormSelect, FormDatePicker, FormCheckbox } from "@/components/ui/form-controls";
import { FormTimePicker } from "@/components/ui/form-time-picker";
import { RichNoteEditor } from "@/components/ui/rich-note-editor";
import { saveWarning } from "@/lib/contract-warning-actions";
import {
  warningsPath,
  type Choice,
  type Choices,
  type WarningInput,
  type WarningRecord,
  type WarningSetting,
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
  employeeStatus: "Trạng thái nhân sự",
  appendix: "Phụ lục hợp đồng",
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
const auto = { today: "NGÀY HIỆN TẠI", first: "ĐẦU THÁNG", last: "CUỐI THÁNG" };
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
  change
}: {
  label: string;
  value: string;
  options: Record<string, string>;
  change: (v: string) => void;
}) {
  return (
    <FormSelect
      ariaLabel={label}
      menuLabel={label}
      placeholder={label}
      options={Object.entries(options).map(([value, label]) => ({ value, label }))}
      value={value}
      onValueChange={change}
    />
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
  const toggle = (id: string) => change(values.includes(id) ? values.filter((v) => v !== id) : [...values, id]);
  return (
    <div className={css.many}>
      {values.map((id) => (
        <button type="button" key={id} onClick={() => toggle(id)}>
          {options.find((o) => o.id === id)?.name || id} ×
        </button>
      ))}
      <input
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
              <input type="color" value={value.startsWith("#") ? value : "#000000"} onChange={(e) => change(e.target.value)} />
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
    numeric = !!c.fn || c.field === "exchangeRate",
    hasValue = !Object.hasOwn(empty, c.op);
  const [menu, toggle] = useState(false);
  const set = (i: number, v: string) => {
    const values = [...c.values];
    values[i] = v;
    change({ values });
  };
  return (
    <div className={css.condition}>
      <div className={css.functionField}>
        <Select
          label="F"
          value={c.fn || ""}
          options={{ "": "F", ROUND: "ROUND", MONTH: "MONTH", YEAR: "YEAR" }}
          change={(fn) =>
            change({ ...blank(), fn, field: fn === "ROUND" ? "exchangeRate" : Object.hasOwn(dates, c.field) ? c.field : "" })
          }
        />
        <Select
          label="Chọn trường"
          value={c.field}
          options={c.fn === "ROUND" ? { exchangeRate: fields.exchangeRate } : c.fn ? dates : fields}
          change={(field) => change({ ...blank(), fn: c.fn || "", field })}
        />
      </div>
      <div>
        <Select
          label="So sánh"
          value={c.op}
          options={date || numeric ? compare : { in: "thuộc", out: "không thuộc", ...empty }}
          change={(op) => change({ op, values: c.values.slice(0, op === "between" ? 2 : 1) })}
        />
      </div>
      {hasValue &&
        (date || numeric ? (
          Array.from({ length: c.op === "between" ? 2 : 1 }, (_, i) => {
            const v = c.values[i] || "",
              fixed = v === "fixed" || /^\d{4}-/.test(v);
            return (
              <div
                className={c.offset ? css.shortDate : undefined}
                key={i}
                onContextMenu={(e) => {
                  if (date) {
                    e.preventDefault();
                    toggle(true);
                  }
                }}
              >
                {date ? (
                  fixed ? (
                    <div className={css.fixed}>
                      <FormDatePicker
                        placeholder="dd/mm/yyyy"
                        ariaLabel="Thời gian cố định"
                        value={v === "fixed" ? "" : v}
                        onValueChange={(d) => set(i, d)}
                      />
                      <button onClick={() => set(i, "")}>×</button>
                    </div>
                  ) : (
                    <Select
                      label="Trường, giá trị, ..."
                      value={v}
                      options={{ ...auto, fixed: "Thời gian cố định", ...dates }}
                      change={(v) => set(i, v)}
                    />
                  )
                ) : (
                  <input type="number" aria-label={c.fn || "Tỷ giá"} value={v} onChange={(e) => set(i, e.target.value)} />
                )}
              </div>
            );
          })
        ) : options[c.field] ? (
          <Many label="Chọn cụ thể" options={options[c.field]} values={c.values} change={(values) => change({ values })} />
        ) : (
          <input
            placeholder="Trường, giá trị, ..."
            value={c.values.join(", ")}
            onChange={(e) => change({ values: e.target.value.split(",").map((x) => x.trimStart()) })}
          />
        ))}
      {date && hasValue && (
        <section
          className={css.math}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
          }}
        >
          {c.offset !== 0 ? (
            <>
              <button aria-label="Đổi dấu" onClick={() => change({ offset: -c.offset })}>
                {c.offset < 0 ? "−" : "+"}
              </button>
              <input
                aria-label="Số lượng"
                type="number"
                min={1}
                max={99999}
                value={Math.abs(c.offset)}
                onChange={(e) => change({ offset: Math.sign(c.offset) * Number(e.target.value) })}
              />
              <Select
                label="Đơn vị"
                value={c.unit}
                options={{ day: "ngày", month: "tháng", year: "năm" }}
                change={(unit) => change({ unit })}
              />
              <button aria-label="Xóa phép tính" onClick={() => change({ offset: 0 })}>
                ×
              </button>
            </>
          ) : (
            <button aria-label="Thêm phép tính" title="Thêm phép tính" onClick={() => toggle(!menu)}>
              +
            </button>
          )}
          {menu && (
            <div className={css.popup}>
              <button
                onClick={() => {
                  change({ values: [], offset: 0 });
                  toggle(false);
                }}
              >
                Chọn lại toán hạng
              </button>
              <button
                onClick={() => {
                  change({ offset: 1 });
                  toggle(false);
                }}
              >
                Thêm phép tính (+/- ngày, tháng, năm)
              </button>
              <button
                onClick={() => {
                  change({ values: [], offset: 0 });
                  toggle(false);
                }}
              >
                Xóa toán hạng
              </button>
            </div>
          )}
        </section>
      )}
      <button aria-label="Xóa điều kiện" onClick={remove}>
        <X size={15} />
      </button>
    </div>
  );
}
export function WarningEditor({ current, edit, choices: catalog }: { current?: WarningRecord; edit: boolean; choices: Choices }) {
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
  const [index, select] = useState(0),
    [tab, show] = useState(0),
    [error, fail] = useState(""),
    [busy, start] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter(),
    s = data.settings[index],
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
        if (item[t].recipients.length && !item[t].body.trim()) {
          select(i);
          show(t === "inApp" ? 2 : 3);
          return fail("Vui lòng nhập nội dung cảnh báo.");
        }
    }
    fail("");
    start(async () => {
      const r = await saveWarning(edit && current ? current.id : null, data);
      if (!r.ok) fail(r.error);
      else {
        router.push(warningsPath as Route);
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
            <Select label="Đối tượng" value="contract" options={{ contract: "Hợp đồng lao động" }} change={() => {}} />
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
                  set({ ...data, settings: data.settings.length === 1 ? [setting()] : data.settings.filter((_, j) => i !== j) });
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
              <Color label="Màu nền trên danh sách" value={s.background} change={(background) => update({ background })} />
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
                <button className={css.keyword} onClick={() => dialog.current?.showModal()}>
                  Từ khóa
                </button>
                )
              </p>
              {tab === 2 ? (
                <textarea
                  aria-label="Nội dung"
                  value={message.body}
                  maxLength={4000}
                  onChange={(e) => update({ inApp: { ...message, body: e.target.value } })}
                />
              ) : (
                <RichNoteEditor
                  label="Nội dung"
                  value={message.body}
                  onChange={(body) => update({ email: { ...message, body } })}
                />
              )}
              <dialog className={css.dialog} ref={dialog}>
                <strong>Từ khóa</strong>
                <button aria-label="Đóng" onClick={() => dialog.current?.close()}>
                  ×
                </button>
                {Object.entries(keywords).map(([k, v]) => (
                  <button
                    key={k}
                    onClick={() => {
                      const token = "{" + k + "}";
                      const body =
                        tab === 3 && message.body.endsWith("</p>")
                          ? message.body.slice(0, -4) + token + "</p>"
                          : message.body + token;
                      update({ [channel]: { ...message, body } });
                      dialog.current?.close();
                    }}
                  >
                    {v} <code>{"{" + k + "}"}</code>
                  </button>
                ))}
              </dialog>
            </>
          )}
        </section>
      </article>
      <footer>
        <button className="primary-button" disabled={busy} onClick={save}>
          CẬP NHẬT
        </button>
        <a href={warningsPath}>HỦY BỎ</a>
        {error && <span role="alert">{error}</span>}
      </footer>
    </main>
  );
}
