"use client";

import { useRequestFormRules } from "./request-form-rules";
import { RequestDateField, RequestTimeField } from "./request-date-time-fields";
import { CollapseButton } from "./collapse-button";
import { RequestSelectField, RequestTextArea } from "./request-fields";

import { useState } from "react";
import { RequestFormFooter, RequestFormHeading, today, useRequestSave } from "@/components/user/request-form-parts";
import { Plus, X } from "@/lib/icons";
import { BUSINESS_TRIP_TYPES, formatMoney, type BusinessTripPayload, type RequestDetail } from "@/lib/request-format";

type Row = { key: number; fromDate: string; toDate: string; fromTime: string; toTime: string };
type ChargeRow = { key: number; name: string; amount: string };

function chargeAmount(value: string) {
  const digits = value.trim().replace(/[.,\s]/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : NaN;
}

// LV-22: business trip. Working days away count as worked on the timesheet once approved.
export function BusinessTripRequestCreateBoard({ request, loadError }: { request?: RequestDetail | null; loadError?: string }) {
  const initial = request?.payload as Partial<BusinessTripPayload> | undefined;
  const [rows, setRows] = useState<Row[]>(
    initial?.ranges?.length
      ? initial.ranges.map((range, index) => ({ key: index, fromDate: range.fromDate, toDate: range.toDate, fromTime: range.fromTime ?? "", toTime: range.toTime ?? "" }))
      : [{ key: 0, fromDate: today(), toDate: today(), fromTime: "", toTime: "" }]
  );
  const [address, setAddress] = useState(initial?.address ?? "");
  const [tripReason, setTripReason] = useState(initial?.tripReason ?? "");
  const [attendanceLocation, setAttendanceLocation] = useState(initial?.attendanceLocation ?? "");
  const [closeRequested, setCloseRequested] = useState(initial?.attendanceCloseRequested ?? false);
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [travelType, setTravelType] = useState(initial?.travelType ?? (request ? "" : "domestic"));
  const [purpose, setPurpose] = useState(initial?.purpose ?? "");
  const [transport, setTransport] = useState(initial?.transport ?? "");
  const [charges, setCharges] = useState<ChargeRow[]>(() => {
    if (initial?.charges?.length) return initial.charges.map(({ name, amount }, key) => ({ key, name, amount: String(amount) }));
    return initial?.estimatedCost !== null && initial?.estimatedCost !== undefined
      ? [{ key: 0, name: "Chi phí dự kiến", amount: String(initial.estimatedCost) }]
      : [{ key: 0, name: "", amount: "" }];
  });
  const { save, saving, error, setError, attachments } = useRequestSave("business_trip", request, loadError);

  const update = (key: number, patch: Partial<Row>) =>
    setRows((current) =>
      current.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, ...patch };
        if (patch.fromDate && next.toDate < patch.fromDate) next.toDate = patch.fromDate;
        return next;
      })
    );

  const { descriptionRequired } = useRequestFormRules("business_trip");

  const send = (submit: boolean) => {
    if (!destination.trim()) return setError("Hãy nhập nơi công tác.");
    const items = charges.filter(({ name, amount }) => name.trim() || amount.trim())
      .map(({ name, amount }) => ({ name: name.trim(), amount: chargeAmount(amount) }));
    if (items.some(({ name, amount }) => !name || !Number.isSafeInteger(amount))) return setError("Nhập tên và số tiền nguyên (VND) cho từng phụ phí.");
    save(
      {
        ranges: rows.map((row) => ({ fromDate: row.fromDate, toDate: row.toDate, fromTime: row.fromTime || undefined, toTime: row.toTime || undefined })),
        travelType: travelType || undefined,
        destination: destination.trim(), address: address.trim() || undefined, tripReason: tripReason.trim() || undefined, attendanceLocation: attendanceLocation.trim() || undefined, attendanceCloseRequested: closeRequested,
        purpose: purpose.trim(),
        transport: transport.trim() || undefined,
        charges: items.length ? items : undefined
      },
      submit
    );
  };

  const chargeTotal = charges.reduce((sum, { amount }) => sum + (chargeAmount(amount) || 0), 0);

  return (
    <main className="leave-create-page" aria-label={request ? `Sửa đơn ${request.code}` : "Tạo mới đơn công tác"}>
      <form
        className="leave-create-form"
        onSubmit={(event) => {
          event.preventDefault();
          send(true);
        }}
      >
        <section className="leave-create-section leave-create-section--compact" aria-labelledby="trip-general-title">
          <RequestFormHeading id="trip-general-title" request={request} />

          {rows.map((row, index) => (
            <div className="leave-create-grid request-trip-range" key={row.key}>
              <fieldset>
                <legend>Từ <strong>*</strong></legend>
                <RequestTimeField label="Giờ đi" value={row.fromTime} onValueChange={(value) => update(row.key, { fromTime: value })} ariaLabel={`Giờ đi, khoảng ${index + 1}`} />
                <RequestDateField label="Ngày đi" value={row.fromDate} onValueChange={(value) => update(row.key, { fromDate: value })} ariaLabel={`Ngày đi, khoảng ${index + 1}`} required />
              </fieldset>
              <fieldset>
                <legend>Đến <strong>*</strong></legend>
                <RequestTimeField label="Giờ về" value={row.toTime} onValueChange={(value) => update(row.key, { toTime: value })} ariaLabel={`Giờ về, khoảng ${index + 1}`} />
                <RequestDateField label="Ngày về" value={row.toDate} min={row.fromDate} onValueChange={(value) => update(row.key, { toDate: value })} ariaLabel={`Ngày về, khoảng ${index + 1}`} required />
              </fieldset>
              <button className="icon-button leave-row-remove" type="button" aria-label={`Xoá khoảng công tác ${index + 1}`} disabled={rows.length === 1} onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}>
                <X size={18} weight="duotone" aria-hidden="true" />
              </button>
            </div>
          ))}
          <button
            className="leave-add-time"
            type="button"
            aria-label="Thêm khoảng công tác"
            disabled={rows.length >= 5}
            onClick={() => setRows((current) => [...current, { key: Math.max(...current.map((row) => row.key)) + 1, fromDate: today(), toDate: today(), fromTime: "", toTime: "" }])}
          >
            <Plus size={18} weight="duotone" aria-hidden="true" />
          </button>
          <RequestSelectField label="Hình thức công tác" outlined value={travelType}
            options={Object.entries(BUSINESS_TRIP_TYPES).map(([value, label]) => ({ value, label }))}
            placeholder="Chọn hình thức công tác"
            onValueChange={(value) => setTravelType(value === "international" ? "international" : "domestic")}
          />
          <div className="leave-create-grid leave-create-grid--pair">
            <label className="leave-field request-outline-field">
              <span>
                Địa điểm công tác <strong>*</strong>
              </span>
              <input value={destination} onChange={(event) => setDestination(event.target.value)} maxLength={300} placeholder="Ví dụ: Chi nhánh Đà Nẵng" aria-label="Địa điểm công tác" required />
            </label>
            <label className="leave-field request-outline-field">
              <span>Địa chỉ</span>
              <input value={address} onChange={(event) => setAddress(event.target.value)} maxLength={300} aria-label="Địa chỉ công tác" />
            </label>
          </div>
          <div className="leave-create-grid leave-create-grid--pair">
            <RequestSelectField label="Lý do công tác" outlined creatable options={[]} placeholder="Chọn lý do" value={tripReason} onValueChange={setTripReason} />
            <RequestSelectField label="Yêu cầu chốt" value={closeRequested ? "yes" : "no"} outlined placeholder="Chọn yêu cầu chốt" options={[{ value: "no", label: "Không" }, { value: "yes", label: "Có" }]} onValueChange={(value) => setCloseRequested(value === "yes")} />
          </div>
          <RequestSelectField label="Phương tiện công tác" outlined creatable maxLength={200} options={[]} placeholder="Chọn phương tiện" value={transport} onValueChange={setTransport} />
          <RequestSelectField label="Địa điểm chấm công" outlined creatable maxLength={300} options={[]} placeholder="Chọn địa điểm chấm công" value={attendanceLocation} onValueChange={setAttendanceLocation} />
        </section>

        <section className="leave-create-section leave-create-section--compact" aria-labelledby="trip-cost-title">
          <header className="leave-create-section-header">
            <CollapseButton className="leave-create-collapse" label="Phụ phí công tác" />
            <h2 id="trip-cost-title">Phụ phí công tác</h2>
          </header>
          {charges.map((item, index) => (
            <div className="leave-create-grid request-charge-row" key={item.key}>
              <label className="leave-field">
                <span>Tên phụ phí</span>
                <input value={item.name} aria-label={`Tên phụ phí ${index + 1}`} maxLength={200} placeholder="Ví dụ: Chi phí đi lại" onChange={(event) => {
                  const name = event.currentTarget.value;
                  setCharges((current) => current.map((row) => row.key === item.key ? { ...row, name } : row));
                }} />
              </label>
              <label className="leave-field">
                <span>Số tiền (VND)</span>
                <input value={item.amount} aria-label={`Số tiền phụ phí ${index + 1}`} inputMode="numeric" maxLength={18} placeholder="0" onChange={(event) => {
                  const amount = event.currentTarget.value;
                  setCharges((current) => current.map((row) => row.key === item.key ? { ...row, amount } : row));
                }} />
              </label>
              <button type="button" className="icon-button leave-row-remove" aria-label={`Bỏ phụ phí ${index + 1}`} disabled={charges.length === 1} onClick={() => setCharges((current) => current.filter(({ key }) => key !== item.key))}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          ))}
          <div className="request-charge-actions">
            <button type="button" className="leave-add-time" aria-label="Thêm phụ phí" disabled={charges.length >= 30} onClick={() =>
              setCharges((current) => [...current, { key: Math.max(...current.map(({ key }) => key)) + 1, name: "", amount: "" }])
            }><Plus size={18} aria-hidden="true" /></button>
            <output>Tổng phụ phí <strong>{formatMoney(chargeTotal)}</strong></output>
          </div>
          <RequestTextArea label="Mô tả" placeholder="Nhập mô tả" value={purpose} onValueChange={setPurpose} required={descriptionRequired} />
        </section>

        <RequestFormFooter attachments={attachments} saving={saving} onDraft={() => send(false)} request={request} error={error} />
      </form>
    </main>
  );
}
