"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { FormInput, ModalDialog } from "@/components/ui/primitives";
import { Plus, X } from "@/lib/icons";
import { saveInternalDisciplines } from "@/lib/admin-profile-actions";
import type { EmployeeDisciplines } from "@/lib/employee-disciplines";
import css from "./admin-profile.module.css";

const methods = [
  { value: "settled", label: "Đã phạt", description: "Nhân viên đã nộp tiền phạt" },
  { value: "payroll", label: "Trừ vào lương", description: "Nhân viên chưa nộp tiền phạt, trừ vào lương" },
];
const titles = ["Ngày vi phạm", "Lỗi vi phạm", "Số tiền", "Hình thức phạt", "Ghi chú"];
export function InternalDisciplineDialog({
  employeeId,
  employeeName,
  data,
  onClose,
}: {
  employeeId: string;
  employeeName: string;
  data: EmployeeDisciplines;
  onClose: () => void;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null),
    next = useRef(1),
    batch = useRef("");
  const [keys, change] = useState([0]);
  const [busy, saving] = useState(false),
    [error, fail] = useState("");
  const [date] = useState(() =>
    new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(Date.now()),
  );
  const options = data.penalties.map(({ id, violation }) => ({ value: id, label: violation }));
  const cancel = () => {
    if (!busy) onClose();
  };
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const read = (key: string) => String(form.get(key) ?? "").trim();
    const rows = keys.map((k) => ({
      date: read("date" + k),
      penaltyId: read("penalty" + k),
      execution: read("method" + k),
      compensation: Number(read("amount" + k).replaceAll(",", "")),
      reason: read("reason" + k),
    }));
    const invalid = rows.findIndex(
      (r) =>
        !r.date || !r.penaltyId || !r.execution || !Number.isSafeInteger(r.compensation) || r.compensation < 1,
    );
    if (invalid >= 0) return fail("Kiểm tra các trường bắt buộc và số tiền ở dòng " + (invalid + 1) + ".");
    fail("");
    saving(true);
    try {
      batch.current ||= crypto.randomUUID();
      const result = await saveInternalDisciplines(employeeId, batch.current, rows);
      if (result.error) return fail(result.error);
      router.refresh();
      onClose();
    } catch {
      fail("Không xác nhận được kết quả. Kiểm tra hồ sơ trước khi nhập lại.");
    } finally {
      saving(false);
    }
  }
  return (
    <ModalDialog
      ref={dialog}
      className={css.dialog}
      title="Kỷ luật nội bộ"
      style={{ width: 1576 }}
      onCloseRequest={cancel}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <form onSubmit={submit} aria-label={"Kỷ luật nội bộ của " + employeeName}>
        <div className={css.body}>
          <div className={css.penalties}>
            <div className={css.penaltyRow}>
              {titles.map((label, i) => (
                <span key={label}>
                  {label}
                  {i < 4 && <em> *</em>}
                </span>
              ))}
            </div>
            {keys.map((key, i) => (
              <div key={key} className={css.penaltyRow}>
                <FormDatePicker
                  floating
                  name={"date" + key}
                  ariaLabel={"Ngày vi phạm " + (i + 1)}
                  defaultValue={date}
                  placeholder="dd/mm/yyyy"
                  required
                  disabled={busy}
                />
                <FormSelect
                  floating
                  name={"penalty" + key}
                  ariaLabel={"Lỗi vi phạm " + (i + 1)}
                  placeholder="Nhập lỗi vi phạm"
                  required
                  menuLabel="Lỗi vi phạm"
                  options={options}
                  creatable
                  registeredOnly
                  disabled={busy}
                />
                <FormInput
                  aria-label={"Số tiền " + (i + 1)}
                  name={"amount" + key}
                  inputMode="numeric"
                  required
                  placeholder="1,000,000"
                  maxLength={21}
                  disabled={busy}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
                    e.target.value = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
                  }}
                />
                <FormSelect
                  floating
                  name={"method" + key}
                  ariaLabel={"Hình thức phạt " + (i + 1)}
                  required
                  placeholder="Hình thức phạt"
                  menuLabel="Hình thức phạt"
                  options={methods}
                  creatable
                  registeredOnly
                  disabled={busy}
                />
                <FormInput
                  name={"reason" + key}
                  aria-label={"Ghi chú " + (i + 1)}
                  placeholder="Nhập ghi chú"
                  maxLength={1000}
                  disabled={busy}
                />
                {keys.length > 1 && (
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={"Xóa dòng " + (i + 1)}
                    onClick={() => change(keys.filter((k) => k !== key))}
                    disabled={busy}
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={busy || keys.length >= 100}
            className={css.add}
            aria-label="Thêm dòng vi phạm"
            onClick={() => change([...keys, next.current++])}
          >
            <Plus size={15} />
          </button>
          {error && <p role="alert">{error}</p>}
        </div>
        <footer className="account-dialog-actions">
          <button disabled={busy} type="submit" className="primary-button">
            Cập nhật
          </button>
          <button disabled={busy} type="button" className="secondary-button" onClick={cancel}>
            Hủy bỏ
          </button>
        </footer>
      </form>
    </ModalDialog>
  );
}
