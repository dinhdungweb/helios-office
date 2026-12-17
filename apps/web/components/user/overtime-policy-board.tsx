"use client";

import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { FormSelect, FormSwitch } from "@/components/ui/form-controls";
import { ArrowSquareOut } from "@/lib/icons";
import { saveOvertimePolicyAction } from "@/lib/request-actions";
import type { LeaveType, OvertimePunchMode, OvertimeSettings } from "@/lib/request-format";
import css from "./employment-reasons.module.css";

// Names and explanations follow 1Office → Đơn từ → Cài đặt chung → Đơn làm thêm.
const punchModes: { value: OvertimePunchMode; label: string }[] = [
  { value: "default_yes", label: "Có chốt vân tay" },
  { value: "default_no", label: "Không cần chốt vân tay" },
  { value: "always", label: "Chốt bắt buộc phải có" },
  { value: "never", label: "Chốt không bắt buộc có" },
  { value: "by_reason", label: "Chốt vân tay theo lý do làm thêm" }
];
const punchHint = `VD: Khi chọn "Có chốt vân tay" thì mặc định đơn khi tạo mới, trường "Chốt" sẽ là "Có" và có thể thay đổi thành "Không"
Khi chọn "Không cần chốt vân tay" thì mặc định đơn khi tạo mới, trường "Chốt" sẽ là "Không" và có thể thay đổi thành "Có"
Khi chọn "Chốt bắt buộc phải có" thì mặc định đơn khi tạo mới, trường "Chốt" sẽ là "Có" và không thể thay đổi trường này
Khi chọn "Chốt không bắt buộc có" thì mặc định đơn khi tạo mới, trường "Chốt" sẽ là "Không" và không thể thay đổi trường này
Khi chọn "Chốt vân tay theo lý do làm thêm" thì bắt buộc phải chọn lý do làm thêm khi tạo đơn, trạng thái chốt được áp dụng tự động theo cấu hình của từng lý do`;
const limitFields = [
  { key: "year", label: "Giờ trong năm", max: 8784 }, { key: "month", label: "Giờ trong tháng", max: 744 },
  { key: "week", label: "Giờ trong tuần", max: 168 }, { key: "day", label: "Giờ/ngày", max: 24 }
] as const;

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <div className="system-settings-row"><div><span className="system-settings-label">{label}</span>{hint && <p>{hint}</p>}</div>{children}</div>;
}

export function OvertimePolicyBoard({ initial, leaveTypes, loadError }: { initial: OvertimeSettings | null; leaveTypes: LeaveType[]; loadError?: string }) {
  const [rules, setRules] = useState(initial?.rules ?? { punchMode: "default_no" as const, reasonRequired: false });
  const [enabled, setEnabled] = useState(Boolean(initial?.policy));
  const [leaveTypeId, setLeaveTypeId] = useState(initial?.policy?.leaveTypeId ?? "");
  const [minutesPerDay, setMinutesPerDay] = useState(String(initial?.policy?.minutesPerDay ?? ""));
  const [hours, setHours] = useState(() => Object.fromEntries(limitFields.map(({ key }) =>
    [key, initial?.limits[key] ? String(Math.round(initial.limits[key]! / 60 * 10000) / 10000) : ""])));
  const [saving, startSaving] = useTransition();
  const [message, setMessage] = useState(loadError ? { ok: false, text: loadError } : null);
  const save = () => {
    if (enabled && !leaveTypeId) return setMessage({ ok: false, text: "Hãy chọn quỹ nghỉ bù." });
    // Limits are kept in minutes.
    const limits = Object.fromEntries(limitFields.flatMap(({ key }) => hours[key] ? [[key, Math.round(Number(hours[key]) * 60)]] : []));
    startSaving(async () => {
      const result = await saveOvertimePolicyAction(enabled ? { leaveTypeId, minutesPerDay: Number(minutesPerDay) } : null, limits, rules);
      setMessage(result.ok ? { ok: true, text: "Cập nhật thành công." } : { ok: false, text: result.error });
    });
  };
  return (
    <form className="system-settings-form is-short" aria-busy={saving} onSubmit={event => { event.preventDefault(); save(); }}>
      <div className="system-settings-content">
        <section className={`system-settings-card ${css.general}`} aria-labelledby="overtime-settings">
          <header><h2 id="overtime-settings">Đơn làm thêm</h2></header>
          <Row label="Bắt buộc chọn lý do khi tạo đơn làm thêm" hint="Khi bật cài đặt này, nhân sự phải chọn lý do cho từng khoảng thời gian làm thêm.">
            <FormSwitch className="system-settings-switch" label={<span className="sr-only">Bắt buộc chọn lý do khi tạo đơn làm thêm</span>}
              checked={rules.reasonRequired || rules.punchMode === "by_reason"} disabled={rules.punchMode === "by_reason"}
              onChange={event => setRules({ ...rules, reasonRequired: event.target.checked })} />
          </Row>
          <Row label="Đơn làm thêm yêu cầu chốt" hint={punchHint}>
            <FormSelect floating registeredOnly ariaLabel="Đơn làm thêm yêu cầu chốt" menuLabel="Đơn làm thêm yêu cầu chốt" placeholder="Chọn" value={rules.punchMode} options={punchModes}
              onValueChange={value => setRules({ ...rules, punchMode: value as OvertimePunchMode })} />
          </Row>
          <div className={css.limitRow}>
            <div><span className="system-settings-label">Số giờ tối đa nhân viên được phép làm thêm</span>
              <p>Cài đặt này cho phép bạn thiết lập số giờ tối đa nhân viên được phép làm thêm trong ngày, tuần, tháng hoặc năm.</p></div>
            <div className={css.limits}>{limitFields.map(({ key, label, max }) => <label key={key}><span>{label}</span>
              <input type="number" min={0.01} max={max} step="any" placeholder="Số giờ" value={hours[key]} onChange={event => setHours({ ...hours, [key]: event.target.value })} /></label>)}</div>
          </div>
          <Row label="Cho phép chọn nghỉ bù" hint="Khi bật, đơn làm thêm và đơn tăng ca chọn được kiểu Nghỉ bù. Thời gian được duyệt cộng vào quỹ nghỉ bù.">
            <FormSwitch className="system-settings-switch" label={<span className="sr-only">Cho phép chọn nghỉ bù</span>} checked={enabled} onChange={event => setEnabled(event.target.checked)} />
          </Row>
          {enabled && <>
            <Row label="Quỹ nghỉ bù" hint="Loại nghỉ có theo dõi quỹ, nhận số ngày quy đổi từ làm thêm.">
              <FormSelect floating registeredOnly ariaLabel="Quỹ nghỉ bù" menuLabel="Quỹ nghỉ bù" placeholder="Chọn loại nghỉ" value={leaveTypeId}
                options={leaveTypes.map(type => ({ value: type.id, label: type.name }))} onValueChange={setLeaveTypeId} />
            </Row>
            <Row label="Số phút làm thêm để được một ngày nghỉ bù">
              <input aria-label="Số phút làm thêm để được một ngày nghỉ bù" type="number" min={1} max={1440} required value={minutesPerDay} onChange={event => setMinutesPerDay(event.target.value)} />
            </Row>
          </>}
          <Row label="Lý do làm thêm">
            <Link className="icon-button" style={{ justifySelf: "end" }} href="/user/requests/settings/overtime-reasons" aria-label="Mở danh mục Lý do làm thêm"><ArrowSquareOut size={18} /></Link>
          </Row>
        </section>
      </div>
      <footer className="system-settings-submit-bar">
        <button className="primary-button" disabled={saving || Boolean(loadError)}>{saving ? "ĐANG LƯU…" : "CẬP NHẬT"}</button>
        {message && <span role={message.ok ? "status" : "alert"} className={message.ok ? undefined : css.error}>{message.text}</span>}
      </footer>
    </form>
  );
}
