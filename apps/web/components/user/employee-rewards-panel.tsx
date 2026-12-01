"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { FormField, FormInput, FormTextarea, ModalDialog } from "@/components/ui/primitives";
import { CollapseButton } from "@/components/user/collapse-button";
import { formatDay } from "@/lib/employee-records";
import { createEmployeeRewardAction } from "@/lib/employee-rewards-actions";
import { rewardForms, rewardPayments, type EmployeeRewardsResult } from "@/lib/employee-rewards";
import { Medal, Plus } from "@/lib/icons";

const forms = Object.entries(rewardForms).map(([value, label]) => ({ value, label }));
const payments = Object.entries(rewardPayments).map(([value, label]) => ({
  value, label, description: value === "payroll" ? "Ghi nhận cách thanh toán dự kiến trong hồ sơ." : undefined
}));
const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });

function RewardDialog({ employeeId, employeeName, canSetAmount, onClose }: {
  employeeId: string;
  employeeName: string;
  canSetAmount: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const close = () => { if (!pending) onClose(); };
  const [today] = useState(() => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()));

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    start(async () => {
      const result = await createEmployeeRewardAction(employeeId, form);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
      onClose();
    });
  }

  return (
    <ModalDialog title="Thêm khen thưởng" className="employee-reward-dialog" ref={dialogRef} onCloseRequest={close}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.querySelector(".form-control[aria-expanded='true']")) event.preventDefault();
      }}
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <form className="account-dialog-form" onSubmit={submit}>
        <p className="password-dialog-target">Đối tượng được khen thưởng · {employeeName}</p>
        <div className="employee-reward-fields">
          <FormField label="Số quyết định" wide>
            <FormInput name="decisionNumber" required maxLength={80} disabled={pending} />
          </FormField>
          <FormField label="Ngày quyết định">
            <FormDatePicker name="decisionDate" placeholder="Chọn ngày quyết định" floating required defaultValue={today} disabled={pending} />
          </FormField>
          <FormField label="Ngày hiệu lực">
            <FormDatePicker name="effectiveDate" placeholder="Chọn ngày hiệu lực" floating required defaultValue={today} disabled={pending} />
          </FormField>
          <FormField label="Cấp ra quyết định">
            <FormInput name="issuingAuthority" maxLength={120} disabled={pending} />
          </FormField>
          <FormField label="Hình thức">
            <FormSelect name="form" ariaLabel="Hình thức" menuLabel="Hình thức khen thưởng" options={forms}
              placeholder="Chọn hình thức" floating required disabled={pending} />
          </FormField>
          {canSetAmount && (
            <>
              <FormField label="Tiền thưởng (₫)">
                <FormInput inputMode="numeric" name="amount" maxLength={16} disabled={pending} />
              </FormField>
              <FormField label="Kiểu thanh toán">
                <FormSelect name="payment" ariaLabel="Kiểu thanh toán" menuLabel="Kiểu thanh toán" options={[{ value: "", label: "Chưa chọn" }, ...payments]}
                  placeholder="Chọn kiểu thanh toán" floating disabled={pending} />
              </FormField>
            </>
          )}
          <FormField label="Lý do" wide>
            <FormTextarea name="reason" maxLength={1000} rows={3} disabled={pending} />
          </FormField>
        </div>
        {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
        <div className="account-dialog-actions">
          <button type="button" className="secondary-button" onClick={close} disabled={pending}>Hủy bỏ</button>
          <button type="submit" className="primary-button" disabled={pending}>{pending ? "Đang lưu…" : "Cập nhật"}</button>
        </div>
      </form>
    </ModalDialog>
  );
}

export function EmployeeRewardsPanel({ employeeId, employeeName, result }: {
  employeeId: string;
  employeeName: string;
  result: EmployeeRewardsResult;
}) {
  const [open, setOpen] = useState(false);
  const data = result.ok ? result.data : null;

  return (
    <section className="employee-profile-panel" aria-labelledby="profile-rewards-title">
      <header className="employee-profile-panel-header">
        <h2 id="profile-rewards-title">Khen thưởng</h2>
        <div className="employee-profile-panel-actions">
          {data?.permissions.canAdd && (
            <button type="button" className="secondary-button" aria-label="Thêm khen thưởng" aria-haspopup="dialog" onClick={() => setOpen(true)}>
              <Plus size={16} aria-hidden="true" /> Thêm
            </button>
          )}
          <CollapseButton label="Khen thưởng" />
        </div>
      </header>
      <div className="profile-discipline-body">
        {!result.ok ? <p className="account-dialog-error" role="alert">{result.error}</p> : null}
        {data && data.entries.length === 0 ? <p className="profile-rewards-empty">Chưa có khen thưởng.</p> : null}
        {data && data.entries.length > 0 ? (
          <ul className="profile-discipline-list profile-rewards-list">
            {data.entries.map((entry) => (
              <li className="profile-discipline-item" key={entry.id}>
                <span className="profile-discipline-icon"><Medal size={22} aria-hidden="true" /></span>
                <div>
                  <h3>{rewardForms[entry.form]} · {entry.decisionNumber}</h3>
                  <p>Quyết định ngày {formatDay(entry.decisionDate)} · Hiệu lực {formatDay(entry.effectiveDate)}</p>
                  {entry.issuingAuthority ? <p>{entry.issuingAuthority}</p> : null}
                  {entry.reason ? <p>{entry.reason}</p> : null}
                  {data.permissions.canViewAmount && entry.amount !== null ? (
                    <p>{vnd.format(entry.amount)}{entry.payment ? ` · ${rewardPayments[entry.payment]}` : ""}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {open && data?.permissions.canAdd ? (
        <RewardDialog employeeId={employeeId} employeeName={employeeName} canSetAmount={data.permissions.canSetAmount} onClose={() => setOpen(false)} />
      ) : null}
    </section>
  );
}
