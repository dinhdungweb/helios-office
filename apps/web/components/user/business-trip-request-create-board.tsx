"use client";

import { useAttendanceRequest } from "./attendance-request-context";
import { useRequestFormRules } from "./request-form-rules";
import { RequestDateField, RequestTimeField } from "./request-date-time-fields";
import { CollapseButton } from "./collapse-button";
import { RequestCatalogField } from "./request-catalog-field";
import { RequestSelectField, RequestTextArea } from "./request-fields";

import { useState } from "react";
import { RequestFormFooter, RequestFormHeading, today, useDayOptions, useRequestSave } from "@/components/user/request-form-parts";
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
  const selectedDate = useAttendanceRequest()?.date ?? today();
  const initial = request?.payload as Partial<BusinessTripPayload> | undefined;
  const [rows, setRows] = useState<Row[]>(
    initial?.ranges?.length
      ? initial.ranges.map((range, index) => ({ key: index, fromDate: range.fromDate, toDate: range.toDate, fromTime: range.fromTime ?? "", toTime: range.toTime ?? "" }))
      : [{ key: 0, fromDate: selectedDate, toDate: selectedDate, fromTime: "", toTime: "" }]
  );
  const [address, setAddress] = useState(initial?.address ?? "");
  const [tripReason, setTripReason] = useState<{ id?: string; name: string; requiredPunches?: boolean } | undefined>(initial?.tripReason
    ? { id: initial.tripReasonId, name: initial.tripReason, requiredPunches: initial.attendanceCloseRequested } : undefined);
  const [revision, setRevision] = useState(0);
  const { options } = useDayOptions(rows[0].fromDate, true, revision);
  const created = { allowCreate: options?.canCreateOvertimeReason, onCreated: () => setRevision((value) => value + 1) };
  const [attendanceLocation, setAttendanceLocation] = useState(initial?.attendanceLocation ?? "");
  // The reason decides; a trip without one needs no punches. An older request keeps what it had.
  const closeRequested = tripReason ? tripReason.requiredPunches === true : Boolean(request && !initial?.tripReason && initial?.attendanceCloseRequested);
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
    if (submit && rows.some((row) => !row.fromTime || !row.toTime)) return setError("Hãy nhập đủ giờ bắt đầu và giờ kết thúc cho từng khoảng công tác.");
    if (!destination.trim()) return setError("Hãy nhập nơi công tác.");
    const items = charges.filter(({ name, amount }) => name.trim() || amount.trim())
      .map(({ name, amount }) => ({ name: name.trim(), amount: chargeAmount(amount) }));
    if (items.some(({ name, amount }) => !name || !Number.isSafeInteger(amount))) return setError("Nhập tên và số tiền nguyên (VND) cho từng phụ phí.");
    save(
      {
        ranges: rows.map((row) => ({ fromDate: row.fromDate, toDate: row.toDate, fromTime: row.fromTime || undefined, toTime: row.toTime || undefined })),
        travelType: travelType || undefined,
        destination: destination.trim(), address: address.trim() || undefined, tripReasonId: tripReason?.id, tripReason: tripReason?.name, attendanceLocation: attendanceLocation.trim() || undefined, attendanceCloseRequested: closeRequested,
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
                <RequestTimeField label="Giờ đi" required value={row.fromTime} onValueChange={(value) => update(row.key, { fromTime: value })} ariaLabel={`Giờ đi, khoảng ${index + 1}`} />
                <RequestDateField label="Ngày đi" value={row.fromDate} onValueChange={(value) => update(row.key, { fromDate: value })} ariaLabel={`Ngày đi, khoảng ${index + 1}`} required />
              </fieldset>
              <fieldset>
                <legend>Đến <strong>*</strong></legend>
                <RequestTimeField label="Giờ về" required value={row.toTime} onValueChange={(value) => update(row.key, { toTime: value })} ariaLabel={`Giờ về, khoảng ${index + 1}`} />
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
            onClick={() => setRows((current) => {
              const date = current.at(-1)?.toDate || selectedDate;
              return [...current, { key: Math.max(...current.map((row) => row.key)) + 1, fromDate: date, toDate: date, fromTime: "", toTime: "" }];
            })}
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
                Địa điểm <strong>*</strong>
              </span>
              <input value={destination} onChange={(event) => setDestination(event.target.value)} maxLength={300} placeholder="Ví dụ: Chi nhánh Đà Nẵng" aria-label="Địa điểm công tác" required />
            </label>
            <label className="leave-field request-outline-field">
              <span>Địa chỉ</span>
              <input value={address} onChange={(event) => setAddress(event.target.value)} maxLength={300} aria-label="Địa chỉ công tác" />
            </label>
          </div>
          <div className="leave-create-grid leave-create-grid--pair">
            <RequestCatalogField label="Lý do công tác" outlined limits clearable kind="trip" placeholder="Chọn lý do" choices={options?.tripReasons} current={tripReason} onChange={setTripReason} {...created} />
            <label className="leave-field leave-field--readonly request-outline-field"><span>Yêu cầu chốt</span><input readOnly value={closeRequested ? "Có" : "Không"} title="Theo Lý do công tác đã chọn." /></label>
          </div>
          <RequestCatalogField label="Phương tiện công tác" outlined clearable kind="transport" placeholder="Chọn phương tiện" choices={options?.transports} current={{ name: transport }} onChange={(item) => setTransport(item?.name ?? "")} {...created} />
          <RequestSelectField label="Địa điểm chấm công" outlined creatable maxLength={300} options={[]} placeholder="Chọn địa điểm chấm công" value={attendanceLocation} onValueChange={setAttendanceLocation} />
        </section>

        <section className="leave-create-section leave-create-section--compact" aria-labelledby="trip-cost-title">
          <header className="leave-create-section-header">
            <CollapseButton className="leave-create-collapse" label="Phụ phí công tác" />
            <h2 id="trip-cost-title">Phụ phí công tác</h2>
          </header>
          {charges.map((item, index) => (
            <div className="leave-create-grid request-charge-row" key={item.key}>
              <RequestCatalogField label="Tên phụ phí" ariaLabel={`Tên phụ phí ${index + 1}`} clearable kind="fee" placeholder="Phụ phí đi lại, phụ phí ăn trưa,…" choices={options?.fees} current={{ name: item.name }} {...created}
                onChange={(fee) => setCharges((current) => current.map((row) => row.key === item.key ? { ...row, name: fee?.name ?? "", amount: fee?.amount != null ? String(fee.amount) : row.amount } : row))} />
              <label className="leave-field">
                <span>Số tiền</span>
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
          <RequestTextArea label="Nội dung công việc" placeholder="Nhập nội dung công việc" value={purpose} onValueChange={setPurpose} required={descriptionRequired} />
        </section>

        <RequestFormFooter attachments={attachments} saving={saving} onDraft={() => send(false)} request={request} error={error} />
      </form>
    </main>
  );
}
