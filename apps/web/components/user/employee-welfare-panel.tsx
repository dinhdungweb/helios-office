"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { FormField, FormInput, ModalDialog, ResponsiveTable } from "@/components/ui/primitives";
import { CollapseButton } from "@/components/user/collapse-button";
import { formatDay } from "@/lib/employee-records";
import { assignEmployeeWelfareAction } from "@/lib/employee-welfare-actions";
import { welfareMethodLabel, welfareMethods, type EmployeeWelfare, type EmployeeWelfareResult } from "@/lib/employee-welfare";
import { Plus } from "@/lib/icons";

const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const methodOptions = Object.entries(welfareMethods).map(([value, label]) => ({ value, label }));

function WelfareDialog({ employeeId, data, onClose }: { employeeId: string; data: EmployeeWelfare; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [source, setSource] = useState(data.benefits.length ? "benefit" : "package");
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [today] = useState(() => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()));
  const benefit = data.benefits.find((item) => item.id === selected);
  const pkg = data.packages.find((item) => item.id === selected);
  const close = () => { if (!pending) onClose(); };

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    start(async () => {
      const result = await assignEmployeeWelfareAction(employeeId, form);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
      onClose();
    });
  }

  return (
    <ModalDialog title="Gán phúc lợi" className="employee-welfare-dialog" ref={dialog} onCloseRequest={close}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.querySelector(".form-control[aria-expanded='true']")) event.preventDefault();
      }}
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <form className="account-dialog-form" onSubmit={submit}>
        <div className="employee-welfare-fields">
          <FormField label="Ngày hưởng">
            <FormDatePicker name="effectiveDate" placeholder="Chọn ngày hưởng" defaultValue={today} floating required disabled={pending} />
          </FormField>
          {data.benefits.length > 0 && data.packages.length > 0 ? (
            <FormField label="Loại phúc lợi">
              <FormSelect ariaLabel="Loại phúc lợi" menuLabel="Loại phúc lợi" defaultValue={source}
                options={[{ value: "benefit", label: "Phúc lợi lẻ" }, { value: "package", label: "Gói phúc lợi" }]}
                onValueChange={(value) => { setSource(value); setSelected(""); setError(""); }}
                placeholder="Chọn loại phúc lợi" floating disabled={pending} />
            </FormField>
          ) : null}
          {source === "benefit" ? (
            <>
              <FormField label="Tên phúc lợi" wide>
                <FormSelect name="benefitId" ariaLabel="Tên phúc lợi" menuLabel="Tên phúc lợi" placeholder="Chọn phúc lợi"
                  options={data.benefits.map(({ id, name }) => ({ value: id, label: name }))}
                  onValueChange={setSelected} floating required disabled={pending} />
              </FormField>
              {data.permissions.canSetAmount && <FormField label="Số tiền (₫)">
                <FormInput key={selected} name="amount" inputMode="numeric" maxLength={16} placeholder="Theo danh mục"
                  defaultValue={benefit?.amount ?? ""} disabled={pending} />
              </FormField>}
              <FormField label="Hình thức">
                <FormSelect name="paymentMethod" ariaLabel="Hình thức" menuLabel="Hình thức hưởng phúc lợi" placeholder="Chọn hình thức"
                  options={methodOptions} floating required disabled={pending} />
              </FormField>
            </>
          ) : (
            <FormField label="Gói phúc lợi" wide>
              <FormSelect name="packageId" ariaLabel="Gói phúc lợi" menuLabel="Gói phúc lợi" placeholder="Chọn gói phúc lợi"
                options={data.packages.map(({ id, name }) => ({ value: id, label: name }))}
                onValueChange={setSelected} floating required disabled={pending} />
            </FormField>
          )}
        </div>
        {source === "package" && pkg ? (
          <div className="employee-welfare-package-preview">
            {pkg.startDate ? <span>Từ {formatDay(pkg.startDate)} </span> : null}
            {pkg.endDate ? <span>Đến {formatDay(pkg.endDate)}</span> : null}
            <ul>
              {pkg.items.map((item) => (
                <li key={item.benefitId}>{item.benefitName}{item.amount === null ? "" : ` · ${vnd.format(item.amount)}`}{item.paymentMethod ? ` · ${welfareMethodLabel(item.paymentMethod)}` : ""}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {error && <p className="account-dialog-error" role="alert">{error}</p>}
        <div className="account-dialog-actions">
          <button type="button" className="secondary-button" disabled={pending} onClick={close}>Hủy bỏ</button>
          <button type="submit" className="primary-button" disabled={pending}>{pending ? "Đang lưu…" : "Cập nhật"}</button>
        </div>
      </form>
    </ModalDialog>
  );
}

export function EmployeeWelfarePanel({ employeeId, result }: { employeeId: string; result: EmployeeWelfareResult }) {
  const [open, setOpen] = useState(false);
  const data = result.ok ? result.data : null;
  const canAssign = Boolean(data?.permissions.canAssign && (data.benefits.length || data.packages.length));

  useEffect(() => {
    const url = new URL(location.href);
    if (canAssign && url.searchParams.get("welfare") === "1") {
      const frame = requestAnimationFrame(() => {
        setOpen(true);
        url.searchParams.delete("welfare");
        history.replaceState(null, "", url);
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [canAssign]);
  return (
    <section className="employee-profile-panel" aria-labelledby="profile-welfare-title">
      <header className="employee-profile-panel-header">
        <h2 id="profile-welfare-title">Chế độ phúc lợi</h2>
        <div className="employee-profile-panel-actions">
          {data?.permissions.canAssign && (
            <button type="button" className="secondary-button" aria-haspopup="dialog" aria-label="Gán phúc lợi"
              disabled={!canAssign} onClick={() => setOpen(true)}><Plus size={16} aria-hidden="true" /> Thêm</button>
          )}
          <CollapseButton label="Chế độ phúc lợi" />
        </div>
      </header>
      {!result.ok && <p className="employee-welfare-message account-dialog-error" role="alert">{result.error}</p>}
      {data?.permissions.canAssign && !canAssign && <p className="employee-welfare-message">Danh mục chưa có phúc lợi hoặc gói đang áp dụng.</p>}
      {data && data.entries.length === 0 && <p className="employee-welfare-message">Chưa có chế độ phúc lợi.</p>}
      {data && data.entries.length > 0 ? (
        <ResponsiveTable label="Bảng chế độ phúc lợi" className="profile-contract-table-shell">
          <table className="profile-contract-table employee-welfare-table">
            <thead><tr>
              <th scope="col">Ngày hưởng</th><th scope="col">Tên phúc lợi</th>
              {data.permissions.canViewAmount && <th scope="col">Số tiền</th>}<th scope="col">Hình thức</th>
            </tr></thead>
            <tbody>{data.entries.map((entry) => (
              <tr key={entry.id}>
                <td>{formatDay(entry.effectiveDate)}</td>
                <td><strong>{entry.benefitName}</strong>{entry.packageName ? <small>{entry.packageName}</small> : null}</td>
                {data.permissions.canViewAmount && <td>{entry.amount === null ? "—" : vnd.format(entry.amount)}</td>}
                <td>{welfareMethodLabel(entry.paymentMethod)}</td>
              </tr>
            ))}</tbody>
          </table>
        </ResponsiveTable>
      ) : null}
      {open && data && canAssign && <WelfareDialog employeeId={employeeId} data={data} onClose={() => setOpen(false)} />}
    </section>
  );
}
