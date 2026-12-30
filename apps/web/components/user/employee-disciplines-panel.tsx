"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { FormField, FormInput, FormTextarea, ModalDialog } from "@/components/ui/primitives";
import { CollapseButton } from "@/components/user/collapse-button";
import { disciplineExecutions, type EmployeeDisciplines, type EmployeeDisciplinesResult } from "@/lib/employee-disciplines";
import { createEmployeeDisciplineAction } from "@/lib/employee-disciplines-actions";
import { formatDay } from "@/lib/employee-records";
import { ClipboardText, Plus } from "@/lib/icons";

const executions = [{ value: "", label: "Chưa chọn" }, ...Object.entries(disciplineExecutions).map(([value, label]) => ({
  value, label, description: value === "payroll" ? "Ghi nhận hình thức trong hồ sơ." : undefined
}))];
const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });

function DisciplineDialog({ employeeId, employeeName, data, onClose }: {
  employeeId: string;
  employeeName: string;
  data: EmployeeDisciplines;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [today] = useState(() => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()));
  const close = () => { if (!pending) onClose(); };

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
      const result = await createEmployeeDisciplineAction(employeeId, form);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
      onClose();
    });
  }

  return (
    <ModalDialog title="Thêm kỷ luật" className="employee-discipline-dialog" ref={dialogRef} onCloseRequest={close}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.querySelector(".form-control[aria-expanded='true']")) event.preventDefault();
      }}
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <form className="account-dialog-form" onSubmit={submit}>
        <p className="password-dialog-target">Nhân viên kỷ luật · {employeeName}</p>
        <div className="employee-discipline-fields">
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
          <FormField label="Hình thức kỷ luật">
            <FormSelect name="penaltyId" ariaLabel="Hình thức kỷ luật" menuLabel="Hình thức kỷ luật"
              options={data.penalties.map(({ id, violation }) => ({ value: id, label: violation }))}
              placeholder="Chọn hình thức" floating required disabled={pending} />
          </FormField>
          {data.permissions.canSetCompensation ? (
            <>
              <FormField label="Mức bồi hoàn (₫)">
                <FormInput inputMode="numeric" name="compensation" maxLength={16} disabled={pending} />
              </FormField>
              <FormField label="Hình thức thực thi" helpText="Thông tin ghi nhận trong hồ sơ kỷ luật.">
                <FormSelect name="execution" ariaLabel="Hình thức thực thi" menuLabel="Hình thức thực thi"
                  options={executions} placeholder="Chọn hình thức thực thi" floating disabled={pending} />
              </FormField>
            </>
          ) : null}
          <FormField label="Lý do" wide>
            <FormTextarea name="reason" maxLength={1000} rows={3} disabled={pending} />
          </FormField>
        </div>
        {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
        <div className="account-dialog-actions">
          <button type="button" className="secondary-button" disabled={pending} onClick={close}>Hủy bỏ</button>
          <button type="submit" className="primary-button" disabled={pending}>{pending ? "Đang lưu…" : "Cập nhật"}</button>
        </div>
      </form>
    </ModalDialog>
  );
}

export function EmployeeDisciplinesPanel({ employeeId, employeeName, result }: {
  employeeId: string;
  employeeName: string;
  result: EmployeeDisciplinesResult;
}) {
  const [open, setOpen] = useState(false);
  const data = result.ok ? result.data : null;
  const canAdd = Boolean(data?.permissions.canAdd && data.penalties.length);

  return (
    <section className="employee-profile-panel" aria-labelledby="profile-disciplines-title">
      <header className="employee-profile-panel-header">
        <h2 id="profile-disciplines-title">Kỷ luật</h2>
        <div className="employee-profile-panel-actions">
          {data?.permissions.canAdd ? (
            <button type="button" className="secondary-button" aria-label="Thêm kỷ luật" aria-haspopup="dialog" disabled={!canAdd} onClick={() => setOpen(true)}>
              <Plus size={16} aria-hidden="true" /> Thêm
            </button>
          ) : null}
          <CollapseButton label="Kỷ luật" />
        </div>
      </header>
      <div className="profile-discipline-body">
        {!result.ok ? <p className="account-dialog-error" role="alert">{result.error}</p> : null}
        {data?.permissions.canAdd && !canAdd ? <p className="profile-disciplines-empty">Danh mục chưa có hình thức kỷ luật đang hoạt động.</p> : null}
        {data && data.entries.length === 0 ? <p className="profile-disciplines-empty">Chưa có kỷ luật.</p> : null}
        {data && data.entries.length > 0 ? (
          <ul className="profile-discipline-list profile-disciplines-list">
            {data.entries.map((entry) => (
              <li className="profile-discipline-item" key={entry.id}>
                <span className="profile-discipline-icon"><ClipboardText size={22} aria-hidden="true" /></span>
                <div>
                  {entry.decisionNumber.startsWith("INTERNAL:") ? <>
                    <h3>{entry.penaltyName}</h3>
                    <p>Kỷ luật nội bộ · Ngày vi phạm {formatDay(entry.effectiveDate)}</p>
                  </> : <>
                    <h3>{entry.penaltyName} · {entry.decisionNumber}</h3>
                    <p>Quyết định ngày {formatDay(entry.decisionDate)} · Hiệu lực {formatDay(entry.effectiveDate)}</p>
                  </>}
                  {entry.issuingAuthority ? <p>{entry.issuingAuthority}</p> : null}
                  {entry.reason ? <p>{entry.reason}</p> : null}
                  {data.permissions.canViewCompensation && entry.compensation !== null ? (
                    <p>{entry.decisionNumber.startsWith("INTERNAL:")?"Số tiền":"Mức bồi hoàn"} {vnd.format(entry.compensation)}{entry.execution ? ` · ${entry.decisionNumber.startsWith("INTERNAL:")&&entry.execution==="settled"?"Đã phạt":disciplineExecutions[entry.execution]}` : ""}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {open && data && canAdd ? (
        <DisciplineDialog employeeId={employeeId} employeeName={employeeName} data={data} onClose={() => setOpen(false)} />
      ) : null}
    </section>
  );
}
