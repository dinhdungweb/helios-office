"use client";

import { useEffect, useRef, useState } from "react";
import { FormSelect } from "@/components/ui/form-controls";
import { FormTimePicker } from "@/components/ui/form-time-picker";
import { ModalDialog } from "@/components/ui/primitives";
import { handPunchesAction, type PunchList } from "@/lib/attendance-actions";
import { Plus, X } from "@/lib/icons";
import css from "./hand-punch-dialog.module.css";

const directions = [{ value: "", label: "Loại chốt" }, { value: "in", label: "Vào" }, { value: "out", label: "Ra" }];
const sources: Record<string, string> = { hand: "Chấm bằng tay", machine: "Máy chấm công", app: "App", web: "Web", import: "Import" };
const empty = () => ({ id: crypto.randomUUID(), source: "hand", time: "", direction: "" });

export function HandPunchDialog({ employeeId, date, locked, onClose, onSaved }: {
  employeeId: string; date: string; locked: boolean; onClose: () => void; onSaved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<PunchList>();
  const [rows, setRows] = useState<PunchList["punches"]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
    let cancelled = false;
    void handPunchesAction(employeeId, date).then(result => {
      if (cancelled) return;
      if (!result.ok) return setError(result.error);
      setData(result.data);
      setRows(result.data.punches.length ? result.data.punches : [empty()]);
    }).catch(() => { if (!cancelled) setError("Không tải được chốt vân tay."); });
    return () => { cancelled = true; };
  }, [employeeId, date]);

  const change = (id: string, patch: { time?: string; direction?: string }) =>
    setRows(items => items.map(row => row.id === id ? { ...row, ...patch } : row));

  async function save() {
    if (!data || busy) return;
    const punches = rows.filter(row => row.source === "hand").map(({ time, direction }) => ({ time, direction }));
    if (punches.some(p => !p.time)) return setError("Nhập thời gian hoặc bỏ dòng trống.");
    if (punches.some(p => rows.filter(r => r.time === p.time).length > 1))
      return setError("Giờ chấm bị trùng.");
    setBusy(true);
    setError("");
    try {
      const result = await handPunchesAction(employeeId, date, { previousIds: data.punches.map(p => p.id), punches });
      if (!result.ok) return setError(result.error);
      if (result.data.warning) {
        setData(result.data);
        setRows(result.data.punches);
        setError(result.data.warning);
        return;
      }
      onSaved();
    } catch {
      setError("Không xác nhận được kết quả. Mở lại để kiểm tra chốt.");
    } finally { setBusy(false); }
  }

  return <ModalDialog ref={dialog} className={css.dialog}
    title={data ? `Chốt vân tay nhân sự ${data.employee.code} - ${data.employee.fullName}` : "Chốt vân tay nhân sự"}
    onCloseRequest={() => { if (!busy) onClose(); }} onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <form onSubmit={event => { event.preventDefault(); void save(); }}>
      <div className={css.content}>
        <label className="account-dialog-field"><span>Ngày</span><input readOnly value={date.split("-").reverse().join("/")} /></label>
        {locked && <p>Chốt tay sẽ được lưu. Báo cáo công ăn giữ số đã chốt đến khi mở chốt bảng công.</p>}
        {!data && !error && <p role="status">Đang tải chốt vân tay…</p>}
        {rows.map((row, index) => {
          const manual = row.source === "hand";
          const label = "Thời gian " + (index + 1);
          return <div key={row.id} className={css.row}>
            <div className="account-dialog-field"><span>Thời gian</span>
              {manual && !busy ? <FormTimePicker ariaLabel={label} value={row.time} onValueChange={time => change(row.id, { time })} />
                : <input aria-label={label} value={row.time} disabled />}</div>
            <div className="account-dialog-field"><span>Loại chốt</span>
              <FormSelect menuLabel="Chọn loại chốt" ariaLabel={"Loại chốt " + (index + 1)} placeholder="Loại chốt" options={directions} disabled={!manual || busy}
                value={row.direction} onValueChange={direction => change(row.id, { direction })} /></div>
            <label className="account-dialog-field"><span>Loại</span><input disabled value={sources[row.source] ?? row.source} /></label>
            {manual && <button type="button" disabled={busy} aria-label={"Bỏ chốt " + (index + 1)}
              onClick={() => setRows(items => items.filter(p => p.id !== row.id))}><X size={16} /></button>}
          </div>;
        })}
        {data && <button type="button" className={css.add} disabled={busy} aria-label="Thêm chốt"
          onClick={() => setRows(items => [...items, empty()])}><Plus size={16} /></button>}
        {error && <p role="alert">{error}</p>}
      </div>
      <footer className="account-dialog-actions">
        <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>HỦY BỎ</button>
        <button type="submit" className="primary-button" disabled={busy || !data}>{busy ? "ĐANG LƯU…" : "CẬP NHẬT"}</button>
      </footer>
    </form>
  </ModalDialog>;
}
