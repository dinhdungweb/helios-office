"use client";
import { useState, useRef, useEffect } from "react";
import { SettingsHistoryDetail } from "../contract-history-detail";
import { ArrowSquareOut, PencilSimple, CaretDown, Clock, FileText, FunnelSimple } from "@/lib/icons";
import { FormSwitch, FormDatePicker } from "@/components/ui/form-controls";
import { Modal, Select } from "./mail-form";
import { mailResendSettings, saveResendSettings } from "./mail-actions";
import { paths, stamp, type ResendHistory, type MailResendSettings } from "./mail-types";
import css from "./mail.module.css";

const rows = [
  ["attempts", "Số lần thử tối đa", "Thử đủ số lần này mà vẫn hỏng thì dừng hẳn và ghi lý do.", [1, 2, 3, 5], "lần"],
  [
    "delay",
    "Khoảng nghỉ lần đầu",
    "Thời gian chờ trước lần gửi lại đầu tiên. Mỗi lần sau nghỉ gấp đôi lần trước.",
    [5, 15, 30, 60],
    "phút",
  ],
  [
    "hours",
    "Chỉ gửi lại email trong vòng",
    "Email cũ hơn mốc này sẽ không gửi lại, vì nội dung thường đã lạc hậu.",
    [6, 12, 24, 72],
    "giờ",
  ],
  [
    "batch",
    "Số email mỗi lượt chạy",
    "Hệ thống chạy 10 phút một lượt. Đặt cao quá có thể làm nhà cung cấp chặn vì gửi dồn.",
    [20, 50, 100, 200],
    "email",
  ],
] as const;
function changesFor({ before, value }: ResendHistory[number]) {
  const fields = [["enabled", "Tự động gửi lại email lỗi", "", [], ""], ...rows] as const;
  return fields.map(([key, label, , , unit]) => {
    const format = (settings?: MailResendSettings | null) => {
      const v = settings?.[key];
      if (v == null || (key !== "enabled" && !settings?.enabled)) return "--";
      return typeof v === "boolean" ? (v ? "Có" : "Không") : v + " " + unit;
    };
    const from = format(before),
      to = format(value);
    return { label, before: from, after: to, changed: from !== to };
  });
}
const emptyRange = { from: "", to: "", action: "" };
function ResendActivity({ initial, close }: { initial: ResendHistory; close: () => void }) {
  const [detail, inspect] = useState<ResendHistory[number]>();
  const [history, view] = useState(initial),
    [open, toggle] = useState(false),
    [applied, apply] = useState(emptyRange),
    [range, set] = useState(emptyRange);
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const panel = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function dismiss(e: PointerEvent) {
      if (e.target instanceof Node && !panel.current?.contains(e.target) && !trigger.current?.contains(e.target))
        toggle(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && !e.defaultPrevented && !panel.current?.querySelector('[aria-expanded="true"]')) {
        e.preventDefault();
        toggle(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  async function filter() {
    if (busy) return;
    if (range.from && range.to && range.from > range.to) return fail("Từ ngày phải trước hoặc bằng Đến ngày.");
    wait(true);
    try {
      const data = await mailResendSettings(range);
      view(data.history);
      apply(range);
      toggle(false);
      trigger.current?.focus();
    } catch {
      fail("Không thể tải lịch sử hoạt động.");
    } finally {
      wait(false);
    }
  }
  const actions = [
    ["create", "Tạo mới"],
    ["update", "Sửa"],
    ["delete", "Xóa"],
    ["status", "Chuyển trạng thái"],
  ] as const;
  const active = Object.values(applied).some(Boolean);
  return (
    <Modal
      title="Tự động gửi lại"
      close={close}
      headerAction={
        <button
          type="button"
          aria-label="Lọc lịch sử hoạt động"
          ref={trigger}
          className={css.activityTrigger}
          data-active={active}
          aria-expanded={open}
          onClick={() => {
            set(applied);
            fail("");
            toggle(!open);
          }}
        >
          <FunnelSimple size={16} />
        </button>
      }
    >
      {open && (
        <div className={css.activityFilter} role="group" aria-label="Lọc lịch sử hoạt động" ref={panel}>
          <div>
            {(["from", "to"] as const).map((key, i) => (
              <FormDatePicker
                key={key}
                floating
                placeholder={i ? "Đến ngày" : "Từ ngày"}
                ariaLabel={i ? "Đến ngày" : "Từ ngày"}
                value={range[key]}
                onValueChange={(v) => set({ ...range, [key]: v })}
              />
            ))}
          </div>
          <Select
            label="Tác vụ"
            value={actions.find(([key]) => key === range.action)?.[1] ?? ""}
            clearable
            options={actions.map(([, label]) => label)}
            set={(v) => set({ ...range, action: actions.find(([, label]) => label === v)?.[0] ?? "" })}
          />
          {error && <span role="alert">{error}</span>}
          <div>
            {Object.values(range).some(Boolean) && (
              <button
                type="button"
                onClick={() => {
                  set(emptyRange);
                  fail("");
                }}
              >
                Xóa lọc
              </button>
            )}
            <button type="button" disabled={busy} className={css.primary} onClick={filter}>
              Áp dụng
            </button>
          </div>
        </div>
      )}
      <div className={css.resendHistory}>
        {!history.length && (
          <p>
            <FileText size={30} />
            Không có lịch sử hoạt động nào
          </p>
        )}
        {history.map((entry, index) => {
          const changed = changesFor(entry)
            .filter((d) => d.changed)
            .map((d) => d.label);
          const summary =
            changed.slice(0, 3).join(", ") + (changed.length > 3 ? " +" + (changed.length - 3) + " trường khác" : "");
          return (
            <article key={entry.date + index} className={css.logEntry}>
              <span aria-hidden>
                <PencilSimple size={14} />
              </span>
              <div>
                <strong>{entry.by}</strong> đã sửa
                <button type="button" aria-label="Chi tiết" title="Chi tiết" onClick={() => inspect(entry)}>
                  <ArrowSquareOut size={14} />
                </button>
                <time dateTime={entry.date}>
                  <Clock size={12} />
                  {stamp(entry.date)}
                </time>
                <span aria-hidden>{entry.by.trim().slice(0, 1).toUpperCase()}</span>
                <div>{summary ? "Đổi: " + summary : "Không có thay đổi"}</div>
              </div>
            </article>
          );
        })}
      </div>
      {detail && (
        <SettingsHistoryDetail
          compact
          object="Lịch sử gửi email"
          section="Tự động gửi lại"
          entry={{
            action: "update",
            actor: detail.by,
            createdAt: detail.date,
            details: changesFor(detail),
          }}
          close={() => inspect(undefined)}
        />
      )}
    </Modal>
  );
}
export function ResendForm({ initial }: { initial: MailResendSettings & { history: ResendHistory } }) {
  const [value, set] = useState<MailResendSettings>({
    enabled: initial.enabled,
    attempts: initial.attempts,
    delay: initial.delay,
    hours: initial.hours,
    batch: initial.batch,
  });
  const saved = useRef(value);
  const form = useRef<HTMLDivElement>(null);
  const [history, view] = useState<ResendHistory>();
  const [message, notify] = useState(""),
    [busy, wait] = useState(false);
  function change(update: Partial<MailResendSettings>) {
    set({ ...value, ...update });
    notify("");
  }
  async function save() {
    if (busy) return;
    const missing = rows.find(([key]) => !value[key]);
    if (missing && value.enabled) {
      notify("Vui lòng chọn " + missing[1].toLowerCase() + ".");
      form.current?.querySelectorAll<HTMLInputElement>('[role="combobox"]')[rows.indexOf(missing)]?.focus();
      return;
    }
    wait(true);
    try {
      const result = await saveResendSettings(value.enabled ? value : { ...saved.current, enabled: false });
      if (result.ok) {
        saved.current = result.saved;
        set(result.saved);
      }
      notify(result.message);
    } catch {
      notify("Không thể cập nhật. Vui lòng thử lại.");
    } finally {
      wait(false);
    }
  }
  return (
    <main className={css.main}>
      <div className={css.resend}>
        <div>
          <button
            type="button"
            onClick={async () => {
              try {
                view((await mailResendSettings()).history);
              } catch {
                notify("Không thể tải lịch sử hoạt động.");
              }
            }}
          >
            <Clock size={15} /> Lịch sử hoạt động
          </button>
          {history && <ResendActivity initial={history} close={() => view(undefined)} />}
        </div>
        <div className={css.resendPage} ref={form}>
          <details open>
            <summary>
              Thiết lập chung
              <CaretDown size={16} />
            </summary>
            <div className={css.resendIntro}>
              <div>
                Tự động gửi lại email lỗi
                <i>
                  Khi bật, hệ thống tự gửi lại email mới bị lỗi đủ điều kiện. Lý do không gửi lại được ghi trong{" "}
                  <a href={paths.mail_histories}>Lịch sử gửi email</a>.
                </i>
              </div>
              <FormSwitch
                label=""
                aria-label="Tự động gửi lại email lỗi"
                checked={value.enabled}
                disabled={busy}
                onChange={(e) => change({ enabled: e.target.checked })}
              />
            </div>
            {value.enabled &&
              rows.map(([key, title, note, options, unit]) => (
                <div className={css.resendRow} key={key}>
                  <div>
                    {title}
                    <i>{note}</i>
                  </div>
                  <Select
                    disabled={busy}
                    label={title}
                    required
                    clearable
                    placeholder="Chọn một"
                    value={value[key] ? value[key] + " " + unit : ""}
                    options={options.map((n) => n + " " + unit)}
                    set={(v) => change({ [key]: Number.parseInt(v, 10) || 0 })}
                  />
                </div>
              ))}
          </details>
        </div>
        <footer>
          <button className={css.primary} disabled={busy} onClick={save}>
            Cập nhật
          </button>
          <span role="status">{message}</span>
        </footer>
      </div>
    </main>
  );
}
