"use client";

import { useEffect, useRef, useState } from "react";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { FormTimePicker } from "@/components/ui/form-time-picker";
import { ModalDialog } from "@/components/ui/primitives";
import { handPunchesAction, type PunchList } from "@/lib/attendance-actions";
import { Plus, X } from "@/lib/icons";
import css from "./hand-punch-dialog.module.css";

const directions = [
  { value: "", label: "Loại chốt" },
  { value: "in", label: "Vào" },
  { value: "out", label: "Ra" },
];
const sources: Record<string, string> = {
  hand: "Chấm bằng tay",
  machine: "Máy chấm công",
  app: "App",
  web: "Web",
  import: "Import",
};
const empty = () => ({
  id: crypto.randomUUID(),
  source: "hand",
  time: "",
  direction: "",
});

type Day = { date: string; previousIds: string[]; rows: PunchList["punches"] };
function editableDay(data: PunchList): Day {
  return {
    date: data.date,
    previousIds: data.punches.map((p) => p.id),
    rows: data.punches.length ? data.punches : [empty()],
  };
}
const displayDate = (date: string) => date.split("-").reverse().join("/");

export function HandPunchDialog({
  employeeId,
  date,
  locked,
  onClose,
  onSaved,
}: {
  employeeId: string;
  date: string;
  locked: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<PunchList>();
  const [days, setDays] = useState<Day[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [warning, setWarning] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
    let cancelled = false;
    void handPunchesAction(employeeId, date)
      .then((result) => {
        if (cancelled) return;
        if (!result.ok) return setError(result.error);
        setData(result.data);
        setDays([editableDay(result.data)]);
      })
      .catch(() => {
        if (!cancelled) setError("Không tải được chốt vân tay.");
      });
    return () => {
      cancelled = true;
    };
  }, [employeeId, date]);

  const updateRows = (day: Day, rows: Day["rows"]) =>
    setDays((items) =>
      items.map((item) => (item.date === day.date ? { ...item, rows } : item)),
    );
  const change = (
    day: Day,
    id: string,
    patch: { time?: string; direction?: string },
  ) =>
    updateRows(
      day,
      day.rows.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );

  async function addDate(value: string) {
    if (!value || busy) return;
    if (days.some((day) => day.date === value))
      return setError("Ngày chấm bị trùng.");
    setError("");
    setBusy(true);
    try {
      const result = await handPunchesAction(employeeId, value);
      if (!result.ok) return setError(result.error);
      const day = editableDay(result.data);
      setDays((items) => [...items, day]);
      setChoosing(false);
    } catch {
      setError("Không tải được chốt vân tay.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!data || busy || choosing || warning) return;
    const payload = days.map(({ date, previousIds, rows }) => ({
      date,
      previousIds,
      punches: rows
        .filter((row) => row.source === "hand")
        .map(({ time, direction }) => ({ time, direction })),
    }));
    for (const [index, day] of payload.entries()) {
      const prefix = displayDate(day.date) + " · ";
      if (day.punches.some((p) => !p.time))
        return setError(prefix + "Nhập thời gian hoặc bỏ dòng trống.");
      if (
        day.punches.some(
          (p) => days[index].rows.filter((r) => r.time === p.time).length > 1,
        )
      )
        return setError(prefix + "Giờ chấm bị trùng.");
    }
    setBusy(true);
    setError("");
    try {
      const [first, ...additionalDays] = payload;
      const result = await handPunchesAction(employeeId, date, {
        previousIds: first.previousIds,
        punches: first.punches,
        ...(additionalDays.length ? { additionalDays } : {}),
      });
      if (!result.ok) return setError(result.error);
      if (result.data.warning) return setWarning(result.data.warning);
      onSaved();
    } catch {
      setError("Không xác nhận được kết quả. Mở lại để kiểm tra chốt.");
    } finally {
      setBusy(false);
    }
  }

  const dismiss = warning ? onSaved : onClose;
  return (
    <ModalDialog
      ref={dialog}
      className={css.dialog}
      title={
        data
          ? `Chốt vân tay nhân sự ${data.employee.code} - ${data.employee.fullName}`
          : "Chốt vân tay nhân sự"
      }
      onCloseRequest={() => {
        if (!busy) dismiss();
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) dismiss();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className={css.content}>
          {locked && (
            <p>
              Chốt tay sẽ được lưu. Báo cáo công ăn giữ số đã chốt đến khi mở
              chốt bảng công.
            </p>
          )}
          {!data && !error && <p role="status">Đang tải chốt vân tay…</p>}
          {warning ? (
            <p role="alert">{warning}</p>
          ) : (
            <>
              {days.map((day, dayIndex) => {
                const { rows } = day;
                return (
                  <section
                    className={css.day}
                    key={day.date}
                    aria-label={"Ngày " + displayDate(day.date)}
                  >
                    <div className={css.dateRow}>
                      <label className="account-dialog-field">
                        <span>Ngày</span>
                        <input readOnly value={displayDate(day.date)} />
                      </label>
                      {dayIndex > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={"Bỏ ngày " + displayDate(day.date)}
                          onClick={() => {
                            setDays((items) =>
                              items.filter((item) => item.date !== day.date),
                            );
                            setError("");
                          }}
                        >
                          <X size={16} />
                        </button>
                      )}
                    </div>
                    {rows.map((row, index) => {
                      const manual = row.source === "hand";
                      const label = "Thời gian " + (index + 1);
                      return (
                        <div key={row.id} className={css.row}>
                          <div className="account-dialog-field">
                            <span>Thời gian</span>
                            {manual && !busy ? (
                              <FormTimePicker
                                ariaLabel={label}
                                value={row.time}
                                onValueChange={(time) =>
                                  change(day, row.id, { time })
                                }
                              />
                            ) : (
                              <input
                                aria-label={label}
                                value={row.time}
                                disabled
                              />
                            )}
                          </div>
                          <div className="account-dialog-field">
                            <span>Loại chốt</span>
                            <FormSelect
                              floating
                              menuLabel="Chọn loại chốt"
                              ariaLabel={"Loại chốt " + (index + 1)}
                              placeholder="Loại chốt"
                              options={directions}
                              disabled={!manual || busy}
                              value={row.direction}
                              onValueChange={(direction) =>
                                change(day, row.id, { direction })
                              }
                            />
                          </div>
                          <label className="account-dialog-field">
                            <span>Loại</span>
                            <input
                              disabled
                              value={sources[row.source] ?? row.source}
                            />
                          </label>
                          {manual && (
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={"Bỏ chốt " + (index + 1)}
                              onClick={() =>
                                updateRows(
                                  day,
                                  rows.filter((p) => p.id !== row.id),
                                )
                              }
                            >
                              <X size={16} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {data && (
                      <button
                        type="button"
                        className={css.add}
                        disabled={busy}
                        aria-label={"Thêm chốt ngày " + displayDate(day.date)}
                        onClick={() => updateRows(day, [...rows, empty()])}
                      >
                        <Plus size={16} />
                      </button>
                    )}
                  </section>
                );
              })}
              {choosing ? (
                <div className={css.dateRow}>
                  <div className="account-dialog-field">
                    <span>Ngày</span>
                    <FormDatePicker
                      ariaLabel="Chọn ngày chấm"
                      value=""
                      floating
                      placeholder="dd/mm/yyyy"
                      disabled={busy}
                      onValueChange={(value) => void addDate(value)}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label="Bỏ ngày trống"
                    onClick={() => {
                      setChoosing(false);
                      setError("");
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              ) : (
                data &&
                days.length < 31 && (
                  <button
                    type="button"
                    className={css.addDay}
                    disabled={busy}
                    onClick={() => {
                      setChoosing(true);
                      setError("");
                    }}
                  >
                    <Plus size={16} /> Thêm ngày
                  </button>
                )
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <footer className="account-dialog-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={dismiss}
            disabled={busy}
          >
            {warning ? "ĐÓNG" : "HỦY BỎ"}
          </button>
          {!warning && (
            <button
              type="submit"
              className="primary-button"
              disabled={busy || !data || choosing}
            >
              {busy ? "ĐANG XỬ LÝ…" : "CẬP NHẬT"}
            </button>
          )}
        </footer>
      </form>
    </ModalDialog>
  );
}
