"use client";
import { useState } from "react";
import { CaretDown, Clock, FileText } from "@/lib/icons";
import { FormSwitch } from "@/components/ui/form-controls";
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
export function ResendForm({ initial }: { initial: MailResendSettings & { history: ResendHistory } }) {
  const [value, set] = useState<MailResendSettings>({
    enabled: initial.enabled,
    attempts: initial.attempts,
    delay: initial.delay,
    hours: initial.hours,
    batch: initial.batch,
  });
  const [history, view] = useState<ResendHistory>(),
    [filter, search] = useState("");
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
      return;
    }
    wait(true);
    try {
      notify(
        (
          await saveResendSettings(
            missing
              ? {
                  enabled: false,
                  attempts: value.attempts || initial.attempts,
                  delay: value.delay || initial.delay,
                  hours: value.hours || initial.hours,
                  batch: value.batch || initial.batch,
                }
              : value,
          )
        ).message,
      );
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
              search("");
              try {
                view((await mailResendSettings()).history);
              } catch {
                notify("Không thể tải lịch sử hoạt động.");
              }
            }}
          >
            <Clock size={15} /> Lịch sử hoạt động
          </button>
          {history && (
            <Modal title="Tự động gửi lại" close={() => view(undefined)}>
              <div className={css.resendHistory}>
                {!!history.length && (
                  <input
                    type="search"
                    placeholder="Tìm kiếm"
                    aria-label="Tìm kiếm lịch sử"
                    value={filter}
                    onChange={(e) => search(e.target.value)}
                  />
                )}
                {!history.length && (
                  <p>
                    <FileText size={30} />
                    Không có lịch sử hoạt động nào
                  </p>
                )}
                {history
                  .filter((r) => (r.by + " " + stamp(r.date)).toLowerCase().includes(filter.toLowerCase()))
                  .map(({ by, date, value }, index) => (
                    <p key={index}>
                      <strong>{by}</strong> · {stamp(date)}
                      <br />
                      {value.enabled ? "Bật" : "Tắt"} tự động gửi lại
                      {value.enabled
                        ? " · " +
                          value.attempts +
                          " lần · " +
                          value.delay +
                          " phút · " +
                          value.hours +
                          " giờ · " +
                          value.batch +
                          " email"
                        : ""}
                    </p>
                  ))}
              </div>
            </Modal>
          )}
        </div>
        <div className={css.resendPage}>
          <details open>
            <summary>
              Thiết lập chung
              <CaretDown size={16} />
            </summary>
            <div className={css.resendIntro}>
              <div>
                Tự động gửi lại email lỗi
                <i>
                  Khi bật, hệ thống tự gửi lại email mới bị lỗi còn đủ điều kiện. Xem lý do trong{" "}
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
