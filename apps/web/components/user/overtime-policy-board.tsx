"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { saveOvertimePolicyAction } from "@/lib/request-actions";
import type { LeaveType, OvertimeCompensationPolicy, OvertimeLimits } from "@/lib/request-format";
import { RequestSelectField } from "./request-fields";

const limitFields = [
  { key: "day", label: "Theo ngày", max: 1440 }, { key: "week", label: "Theo tuần", max: 10080 },
  { key: "month", label: "Theo tháng", max: 44640 }, { key: "year", label: "Theo năm", max: 527040 }
] as const;

export function OvertimePolicyBoard({ initial, initialLimits, leaveTypes, loadError }: { initial: OvertimeCompensationPolicy | null; initialLimits: OvertimeLimits; leaveTypes: LeaveType[]; loadError?: string }) {
  const [enabled, setEnabled] = useState(Boolean(initial));
  const [leaveTypeId, setLeaveTypeId] = useState(initial?.leaveTypeId ?? "");
  const [minutesPerDay, setMinutesPerDay] = useState(initial ? String(initial.minutesPerDay) : "");
  const [limits, setLimits] = useState(initialLimits);
  const [saving, startSaving] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(loadError ? { ok: false, text: loadError } : null);
  return (
    <main className="leave-create-page">
      <form className="leave-create-form" onSubmit={(event) => {
        event.preventDefault();
        if (enabled && !leaveTypeId) return setMessage({ ok: false, text: "Hãy chọn quỹ nghỉ bù." });
        startSaving(async () => {
          const result = await saveOvertimePolicyAction(enabled ? { leaveTypeId, minutesPerDay: Number(minutesPerDay) } : null, limits);
          setMessage(result.ok ? { ok: true, text: "Đã lưu cấu hình làm thêm." } : { ok: false, text: result.error });
        });
      }}>
        <section className="leave-create-section leave-create-section--compact">
          <h2>Hạn mức làm thêm</h2>
          <p className="request-limit-note">Nhập hạn mức tính bằng phút. Để trống nếu công ty chưa áp dụng.</p>
          <div className="leave-create-grid leave-create-grid--pair">
            {limitFields.map(({ key, label, max }) => (
              <label className="leave-field" key={key}>
                <span>{label} (phút)</span>
                <input type="number" min={1} max={max} value={limits[key] ?? ""} onChange={(event) => {
                  const value = event.currentTarget.value;
                  setLimits((current) => ({ ...current, [key]: value ? Number(value) : undefined }));
                }} />
              </label>
            ))}
          </div>
          <h2>Nghỉ bù</h2>
          <label className="request-targets-multiple">
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.currentTarget.checked)} />
            Cho phép chọn nghỉ bù trên đơn làm thêm và tăng ca
          </label>
          {enabled && <>
            <RequestSelectField label="Quỹ nghỉ bù" required value={leaveTypeId} onValueChange={setLeaveTypeId} placeholder="Chọn loại nghỉ có theo dõi quỹ"
              options={leaveTypes.map((type) => ({ value: type.id, label: type.name }))} />
            <label className="leave-field"><span>Số phút làm thêm để được một ngày nghỉ bù <strong>*</strong></span>
              <input type="number" min={1} max={1440} value={minutesPerDay} required onChange={(event) => setMinutesPerDay(event.currentTarget.value)} />
            </label>
          </>}
          {message && <p role={message.ok ? "status" : "alert"} className={message.ok ? "leave-preview" : "leave-save-error"}>{message.text}</p>}
        </section>
        <footer className="leave-create-actionbar request-form-actionbar">
          <button className="primary-button" type="submit" disabled={saving || Boolean(loadError)}>Lưu cấu hình</button>
          <Link className="secondary-button" href="/user/requests/new?type=overtime">Về đơn làm thêm</Link>
        </footer>
      </form>
    </main>
  );
}
