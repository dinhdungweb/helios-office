"use client";

import { Fragment, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import type { EmployeeRecords } from "@/lib/employee-records";
import type { MyProfileData } from "@/lib/my-profile-api";
import { requestMyProfileChange, saveMyContact } from "@/lib/my-profile-actions";
import { PencilSimple } from "@/lib/icons";

const fields = [
  ["fullName", "Họ và tên"], ["birthDate", "Ngày sinh"], ["gender", "Giới tính"],
  ["maritalStatus", "Hôn nhân"], ["birthPlace", "Nơi sinh"], ["hometown", "Nguyên quán"],
  ["permanentAddress", "Địa chỉ thường trú"], ["nationality", "Quốc tịch"],
  ["ethnicity", "Dân tộc"], ["religion", "Tôn giáo"], ["departmentId", "Phòng ban"],
  ["positionId", "Vị trí"], ["jobTitleId", "Chức danh"], ["taxCode", "Mã số thuế"],
  ["socialInsuranceNumber", "Số BHXH"], ["documentNumber", "Số giấy tờ"],
  ["bankAccountNumber", "Số tài khoản ngân hàng"]
] as const;

const genderOptions = [
  { value: "female", label: "Nữ" }, { value: "male", label: "Nam" }, { value: "other", label: "Khác" }
];
const maritalOptions = [
  { value: "single", label: "Độc thân" }, { value: "married", label: "Đã kết hôn" },
  { value: "divorced", label: "Ly hôn" }, { value: "other", label: "Khác" }
];

export function MyProfileUpdate({ profile, records, options }: {
  profile?: Record<string, unknown> | null;
  records: EmployeeRecords;
  options: MyProfileData["options"];
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [opening, setOpening] = useState(0);
  const [mode, setMode] = useState("contact");
  const [field, setField] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ requestId?: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const scalar = (key: string) => String(profile?.[key] ?? "");
  const recordOptions = field === "documentNumber"
    ? records.identity.documents.map((record) => ({ value: record.id, label: `${record.kind} · ${record.number.masked ?? "—"}` }))
    : field === "bankAccountNumber"
      ? records.bankAccounts.map((record) => ({ value: record.id, label: `${record.bankName} · ${record.accountNumber.masked ?? "—"}` }))
      : null;
  const catalog = field === "departmentId" ? options.departments
    : field === "positionId" ? options.positions : field === "jobTitleId" ? options.jobTitles : null;
  const valueOptions = catalog ? catalog.map((item) => ({ value: item.id, label: item.name }))
    : field === "gender" ? genderOptions : field === "maritalStatus" ? maritalOptions : null;

  function open() {
    setOpening((current) => current + 1);
    setMode("contact");
    setField("");
    setError("");
    setResult(null);
    dialog.current?.showModal();
  }

  function close() {
    if (!pending) dialog.current?.close();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "").trim();
    setError("");
    if (mode === "change" && (!field || (recordOptions && !read("recordId")) || ((valueOptions || field === "birthDate") && !read("value")))) {
      setError("Hãy chọn đầy đủ thông tin cần cập nhật.");
      return;
    }
    if (mode === "contact" && ["phone", "personalEmail", "currentAddress"].every((key) => read(key) === scalar(key).trim())) {
      setError("Chưa có thông tin liên hệ nào thay đổi.");
      return;
    }
    startTransition(async () => {
      const response = mode === "contact"
        ? await saveMyContact(Object.fromEntries(["phone", "personalEmail", "currentAddress"]
          .filter((key) => read(key) !== scalar(key).trim()).map((key) => [key, read(key)])))
        : await requestMyProfileChange({ field, value: read("value"), reason: read("reason"), recordId: read("recordId") || undefined });
      if (!response.ok) {
        setError(response.error);
        return;
      }
      setResult(mode === "contact" ? {} : { requestId: response.id });
      router.refresh();
    });
  }

  return (
    <>
      <div className="employee-profile-actions">
        <button type="button" aria-haspopup="dialog" onClick={open}>
          <PencilSimple size={15} weight="duotone" aria-hidden="true" />
          Cập nhật
        </button>
      </div>
      <ModalDialog
        className="my-profile-update-dialog"
        ref={dialog}
        title="Cập nhật hồ sơ"
        onCloseRequest={close}
        onCancel={(event) => { event.preventDefault(); close(); }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && event.currentTarget.querySelector(".form-control[aria-expanded='true']")) event.preventDefault();
        }}
      >
        {result ? (
          <div className="account-dialog-form">
            <p role="status">{result.requestId ? "Đã gửi đề nghị cập nhật hồ sơ." : "Đã lưu thông tin liên hệ."}</p>
            <footer className="account-dialog-actions">
              <button className="secondary-button" type="button" onClick={close}>Đóng</button>
              {result.requestId ? <a className="primary-button" href={`/user/requests/detail?id=${encodeURIComponent(result.requestId)}`}>Xem đề nghị</a> : null}
            </footer>
          </div>
        ) : (
          <form className="account-dialog-form" key={opening} onSubmit={submit}>
            <div className="account-dialog-field">
              <span>Loại cập nhật</span>
              <FormSelect floating ariaLabel="Loại cập nhật" menuLabel="Loại cập nhật" placeholder="Chọn loại cập nhật" defaultValue="contact" disabled={pending} onValueChange={(value) => { setMode(value); setField(""); setError(""); }} options={[
                { value: "contact", label: "Thông tin liên hệ" },
                { value: "change", label: "Đề nghị cập nhật hồ sơ" }
              ]} />
            </div>
            {mode === "contact" ? (
              <Fragment key="contact">
                <label className="account-dialog-field"><span>Điện thoại</span><input name="phone" type="tel" maxLength={32} defaultValue={scalar("phone")} /></label>
                <label className="account-dialog-field"><span>Email cá nhân</span><input name="personalEmail" type="email" maxLength={254} defaultValue={scalar("personalEmail")} /></label>
                <label className="account-dialog-field"><span>Chỗ ở hiện nay</span><textarea name="currentAddress" rows={2} maxLength={500} defaultValue={scalar("currentAddress")} /></label>
              </Fragment>
            ) : (
              <Fragment key="change">
                <div className="account-dialog-field">
                  <span>Thông tin cần sửa</span>
                  <FormSelect floating ariaLabel="Thông tin cần sửa" menuLabel="Thông tin cần sửa" placeholder="Chọn thông tin" disabled={pending} onValueChange={setField}
                    options={fields.filter(([key]) => (key !== "documentNumber" || records.identity.documents.length) && (key !== "bankAccountNumber" || records.bankAccounts.length)).map(([value, label]) => ({ value, label }))} />
                </div>
                {field ? (
                  <div className="account-dialog-field" key={field}>
                    {recordOptions ? <FormSelect floating ariaLabel="Hồ sơ cần sửa" menuLabel="Hồ sơ cần sửa" name="recordId" placeholder="Chọn giấy tờ hoặc tài khoản" options={recordOptions} required /> : null}
                    <span>Giá trị đề nghị</span>
                    {field === "birthDate" ? (
                      <FormDatePicker floating name="value" defaultValue={scalar("birthDate").slice(0, 10)} placeholder="Chọn ngày sinh" required yearRange={{ from: 1900, to: new Date().getFullYear() }} />
                    ) : valueOptions ? (
                      <FormSelect floating ariaLabel="Giá trị đề nghị" menuLabel="Giá trị đề nghị" name="value" placeholder="Chọn giá trị" options={valueOptions} required />
                    ) : (
                      <input aria-label="Giá trị đề nghị" name="value" maxLength={500} required />
                    )}
                  </div>
                ) : null}
                <label className="account-dialog-field"><span>Lý do cập nhật</span><textarea name="reason" rows={2} maxLength={1000} required /></label>
              </Fragment>
            )}
            {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
            <footer className="account-dialog-actions">
              <button className="secondary-button" type="button" disabled={pending} onClick={close}>Đóng</button>
              <button className="primary-button" type="submit" disabled={pending}>{mode === "contact" ? "Lưu thông tin" : "Gửi duyệt"}</button>
            </footer>
          </form>
        )}
      </ModalDialog>
    </>
  );
}
