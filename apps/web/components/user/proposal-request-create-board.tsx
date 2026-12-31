"use client";

import { RequestDateField } from "./request-date-time-fields";
import { RequestSelectField, RequestTextArea } from "./request-fields";

import { useState } from "react";
import { RequestFormFooter, RequestFormHeading, useRequestSave } from "@/components/user/request-form-parts";
import { Plus, X } from "@/lib/icons";
import { PROPOSAL_KIND_LABEL, formatMoney, type ProposalKind, type ProposalPayload, type RequestDetail } from "@/lib/request-format";

type Item = { key: number; name: string; quantity: string; unit: string; unitPrice: string; note: string };

const number = (value: string) => Number(value.replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
const blank = (key: number): Item => ({ key, name: "", quantity: "1", unit: "", unitPrice: "", note: "" });

// LV-23: purchase, cash advance, payment or other proposals with line items; the total decides the
// workflow branch (condition "amount").
export function ProposalRequestCreateBoard({ request, loadError }: { request?: RequestDetail | null; loadError?: string }) {
  const initial = request?.payload as Partial<ProposalPayload> | undefined;
  const [kind, setKind] = useState<ProposalKind>(initial?.kind ?? "purchase");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [items, setItems] = useState<Item[]>(
    initial?.items?.length
      ? initial.items.map((item, index) => ({ key: index, name: item.name, quantity: String(item.quantity), unit: item.unit ?? "", unitPrice: String(item.unitPrice), note: item.note ?? "" }))
      : [blank(0)]
  );
  const [neededBy, setNeededBy] = useState(initial?.neededBy ?? "");
  const [payee, setPayee] = useState(initial?.payee ?? "");
  const [paymentDetails, setPaymentDetails] = useState(initial?.paymentDetails ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const { save, saving, error, setError, attachments } = useRequestSave("proposal", request, loadError);

  const amountOf = (item: Item) => {
    const quantity = number(item.quantity);
    const price = number(item.unitPrice);
    return Number.isFinite(quantity) && Number.isFinite(price) ? Math.round(quantity * 100 * price) / 100 : 0;
  };
  const total = Math.round(items.reduce((sum, item) => sum + amountOf(item), 0));
  const update = (key: number, patch: Partial<Item>) => setItems((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  const send = (submit: boolean) => {
    if (title.trim().length < 3) return setError("Hãy nhập tiêu đề đề xuất (ít nhất 3 ký tự).");
    const filled = items.filter((item) => item.name.trim());
    if (filled.length === 0) return setError("Hãy nhập ít nhất một hạng mục.");
    const bad = filled.find((item) => !(number(item.quantity) > 0) || !(number(item.unitPrice) >= 0));
    if (bad) return setError(`Hạng mục "${bad.name}": số lượng phải lớn hơn 0 và đơn giá là số tiền.`);
    if (kind === "payment" && !payee.trim()) return setError("Đề nghị thanh toán cần ghi người / đơn vị nhận tiền.");
    save(
      {
        kind,
        title: title.trim(),
        items: filled.map((item) => ({ name: item.name.trim(), quantity: number(item.quantity), unitPrice: Math.round(number(item.unitPrice)), unit: item.unit.trim() || undefined, note: item.note.trim() || undefined })),
        neededBy: neededBy || undefined,
        payee: payee.trim() || undefined,
        paymentDetails: paymentDetails.trim() || undefined,
        description: description.trim() || undefined
      },
      submit
    );
  };

  return (
    <main className="leave-create-page" aria-label={request ? `Sửa đơn ${request.code}` : "Tạo mới đề xuất"}>
      <form
        className="leave-create-form"
        onSubmit={(event) => {
          event.preventDefault();
          send(true);
        }}
      >
        <section className="leave-create-section leave-create-section--proposal" aria-labelledby="proposal-general-title">
          <RequestFormHeading id="proposal-general-title" request={request} />

          <div className="leave-create-grid leave-create-grid--summary">
            <RequestSelectField label="Loại đề xuất" options={Object.entries(PROPOSAL_KIND_LABEL).map(([value, label]) => ({ value, label }))} placeholder="Chọn loại đề xuất" value={kind} onValueChange={(value) => setKind(value as ProposalKind)} required />
            <label className="leave-field leave-field--wide">
              <span>
                Tiêu đề <strong>*</strong>
              </span>
              <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} placeholder="Ví dụ: Mua laptop cho nhân viên mới" aria-label="Tiêu đề đề xuất" required />
            </label>
            <RequestDateField label="Cần trước ngày" value={neededBy} onValueChange={(value) => setNeededBy(value)} ariaLabel="Cần trước ngày" />
          </div>

          {kind === "payment" || kind === "purchase" ? (
            <div className="leave-create-grid leave-create-grid--summary">
              <label className="leave-field leave-field--wide">
                <span>
                  {kind === "payment" ? "Người / đơn vị nhận tiền" : "Nhà cung cấp"} {kind === "payment" ? <strong>*</strong> : null}
                </span>
                <input value={payee} onChange={(event) => setPayee(event.target.value)} maxLength={300} aria-label={kind === "payment" ? "Người nhận tiền" : "Nhà cung cấp"} />
              </label>
              <label className="leave-field leave-field--wide">
                <span>Thông tin thanh toán</span>
                <input value={paymentDetails} onChange={(event) => setPaymentDetails(event.target.value)} maxLength={500} placeholder="Số tài khoản, ngân hàng…" aria-label="Thông tin thanh toán" />
              </label>
            </div>
          ) : null}

          <div className="proposal-items-scroll">
            <table className="requests-table proposal-items-table" aria-label="Hạng mục đề xuất">
              <thead>
                <tr>
                  <th scope="col">Hạng mục *</th>
                  <th scope="col">Số lượng</th>
                  <th scope="col">Đơn vị</th>
                  <th scope="col">Đơn giá (VND)</th>
                  <th scope="col">Thành tiền</th>
                  <th scope="col">Ghi chú</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <tr key={item.key}>
                    <td data-label="Hạng mục *">
                      <input value={item.name} onChange={(event) => update(item.key, { name: event.target.value })} maxLength={300} aria-label={`Tên hạng mục ${index + 1}`} />
                    </td>
                    <td data-label="Số lượng">
                      <input value={item.quantity} onChange={(event) => update(item.key, { quantity: event.target.value })} inputMode="decimal" aria-label={`Số lượng hạng mục ${index + 1}`} />
                    </td>
                    <td data-label="Đơn vị">
                      <input value={item.unit} onChange={(event) => update(item.key, { unit: event.target.value })} maxLength={30} aria-label={`Đơn vị hạng mục ${index + 1}`} />
                    </td>
                    <td data-label="Đơn giá (VND)">
                      <input value={item.unitPrice} onChange={(event) => update(item.key, { unitPrice: event.target.value })} inputMode="numeric" aria-label={`Đơn giá hạng mục ${index + 1}`} />
                    </td>
                    <td data-label="Thành tiền">{formatMoney(amountOf(item))}</td>
                    <td data-label="Ghi chú">
                      <input value={item.note} onChange={(event) => update(item.key, { note: event.target.value })} maxLength={1000} aria-label={`Ghi chú hạng mục ${index + 1}`} />
                    </td>
                    <td>
                      <button className="icon-button" type="button" aria-label={`Xoá hạng mục ${index + 1}`} disabled={items.length === 1} onClick={() => setItems((current) => current.filter((other) => other.key !== item.key))}>
                        <X size={16} weight="duotone" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={4}>
                    Tổng cộng
                  </th>
                  <td>
                    <strong>{formatMoney(total)}</strong>
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
          <button className="leave-add-time" type="button" aria-label="Thêm hạng mục" disabled={items.length >= 50} onClick={() => setItems((current) => [...current, blank(Math.max(...current.map((item) => item.key)) + 1)])}>
            <Plus size={18} weight="duotone" aria-hidden="true" />
          </button>

          <RequestTextArea label="Mô tả / lý do" value={description} onValueChange={setDescription} placeholder="Vì sao cần, dùng cho việc gì" />
        </section>

        <RequestFormFooter attachments={attachments} saving={saving} onDraft={() => send(false)} request={request} error={error} />
      </form>
    </main>
  );
}
