"use client";

import { useState } from "react";
import { CollapseButton } from "@/components/user/collapse-button";
import { RequestFormFooter, today, useRequestSave } from "@/components/user/request-form-parts";
import { Plus, X } from "@/lib/icons";
import type { BusinessTripPayload, RequestDetail } from "@/lib/request-format";

type Row = { key: number; fromDate: string; toDate: string; fromTime: string; toTime: string };

// LV-22: business trip. Working days away count as worked on the timesheet once approved.
export function BusinessTripRequestCreateBoard({ request, loadError }: { request?: RequestDetail | null; loadError?: string }) {
  const initial = request?.payload as Partial<BusinessTripPayload> | undefined;
  const [rows, setRows] = useState<Row[]>(
    initial?.ranges?.length
      ? initial.ranges.map((range, index) => ({ key: index, fromDate: range.fromDate, toDate: range.toDate, fromTime: range.fromTime ?? "", toTime: range.toTime ?? "" }))
      : [{ key: 0, fromDate: today(), toDate: today(), fromTime: "", toTime: "" }]
  );
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [purpose, setPurpose] = useState(initial?.purpose ?? "");
  const [transport, setTransport] = useState(initial?.transport ?? "");
  const [cost, setCost] = useState(initial?.estimatedCost ? String(initial.estimatedCost) : "");
  const { save, saving, error, setError } = useRequestSave("business_trip", request, loadError);

  const update = (key: number, patch: Partial<Row>) =>
    setRows((current) =>
      current.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, ...patch };
        if (patch.fromDate && next.toDate < patch.fromDate) next.toDate = patch.fromDate;
        return next;
      })
    );

  const send = (submit: boolean) => {
    if (!destination.trim() || !purpose.trim()) return setError("Hãy nhập nơi công tác và mục đích chuyến đi.");
    const estimatedCost = cost.trim() ? Number(cost.replace(/[.,\s]/g, "")) : undefined;
    if (estimatedCost !== undefined && (!Number.isInteger(estimatedCost) || estimatedCost < 0)) return setError("Chi phí dự kiến phải là số tiền (VND).");
    save(
      {
        ranges: rows.map((row) => ({ fromDate: row.fromDate, toDate: row.toDate, fromTime: row.fromTime || undefined, toTime: row.toTime || undefined })),
        destination: destination.trim(),
        purpose: purpose.trim(),
        transport: transport.trim() || undefined,
        estimatedCost
      },
      submit
    );
  };

  return (
    <main className="leave-create-page" aria-label={request ? `Sửa đơn ${request.code}` : "Tạo mới đơn công tác"}>
      <form
        className="leave-create-form"
        onSubmit={(event) => {
          event.preventDefault();
          send(true);
        }}
      >
        <section className="leave-create-section" aria-labelledby="trip-general-title">
          <header className="leave-create-section-header">
            <CollapseButton className="leave-create-collapse" label="Thông tin chung" />
            <h2 id="trip-general-title">{request ? `Đơn ${request.code}` : "Thông tin chung"}</h2>
          </header>

          <div className="leave-create-grid leave-create-grid--summary">
            <label className="leave-field leave-field--wide">
              <span>
                Nơi công tác <strong>*</strong>
              </span>
              <input value={destination} onChange={(event) => setDestination(event.target.value)} maxLength={300} placeholder="Ví dụ: Chi nhánh Đà Nẵng" aria-label="Nơi công tác" required />
            </label>
            <label className="leave-field">
              <span>Phương tiện</span>
              <input value={transport} onChange={(event) => setTransport(event.target.value)} maxLength={200} placeholder="Máy bay, ô tô công ty…" aria-label="Phương tiện" />
            </label>
            <label className="leave-field">
              <span>Chi phí dự kiến (VND)</span>
              <input value={cost} onChange={(event) => setCost(event.target.value)} inputMode="numeric" placeholder="0" aria-label="Chi phí dự kiến" />
            </label>
          </div>

          {rows.map((row, index) => (
            <div className="leave-create-grid leave-create-grid--time" key={row.key}>
              <label className="leave-field">
                <span>
                  Ngày đi <strong>*</strong>
                </span>
                <input type="date" value={row.fromDate} onChange={(event) => update(row.key, { fromDate: event.target.value })} aria-label={`Ngày đi, khoảng ${index + 1}`} required />
              </label>
              <label className="leave-field">
                <span>Giờ đi</span>
                <input type="time" value={row.fromTime} onChange={(event) => update(row.key, { fromTime: event.target.value })} aria-label={`Giờ đi, khoảng ${index + 1}`} />
              </label>
              <label className="leave-field">
                <span>
                  Ngày về <strong>*</strong>
                </span>
                <input type="date" value={row.toDate} min={row.fromDate} onChange={(event) => update(row.key, { toDate: event.target.value })} aria-label={`Ngày về, khoảng ${index + 1}`} required />
              </label>
              <label className="leave-field">
                <span>Giờ về</span>
                <input type="time" value={row.toTime} onChange={(event) => update(row.key, { toTime: event.target.value })} aria-label={`Giờ về, khoảng ${index + 1}`} />
              </label>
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
          <p className="leave-type-hint">Để trống giờ là đi / về cả ngày. Chỉ những ngày có ca làm việc được tính công tác; ngày được duyệt tính là đi làm.</p>

          <label className="leave-field leave-description">
            <span>
              Mục đích <strong>*</strong>
            </span>
            <textarea value={purpose} onChange={(event) => setPurpose(event.target.value)} maxLength={5000} placeholder="Nội dung công việc khi công tác" aria-label="Mục đích công tác" required />
          </label>
        </section>

        <RequestFormFooter saving={saving} onDraft={() => send(false)} request={request} error={error} />
      </form>
    </main>
  );
}
