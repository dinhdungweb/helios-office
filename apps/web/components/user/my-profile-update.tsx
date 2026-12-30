"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { uploadPersonnelFile } from "@/lib/personnel-file-actions";
import { newRecordRow } from "@/lib/personnel-record-drafts";
import { PersonalUpload } from "./personal-upload";
import { PersonalProfileHistory } from "./personal-profile-history";
import { RELATION_LABEL } from "@/lib/employee-records";
import css from "./personal-profile.module.css";
import type { EmployeeRecords } from "@/lib/employee-records";
import type { MyProfileData } from "@/lib/my-profile-api";
import { requestMyProfileChange, saveMyContact } from "@/lib/my-profile-actions";
import { PencilSimple, CaretDown, CaretRight, X } from "@/lib/icons";

const fields = [
  ["fullName", "Họ và tên"],
  ["birthDate", "Ngày sinh"],
  ["gender", "Giới tính"],
  ["maritalStatus", "Hôn nhân"],
  ["birthPlace", "Nơi sinh"],
  ["hometown", "Nguyên quán"],
  ["permanentAddress", "Địa chỉ thường trú"],
  ["nationality", "Quốc tịch"],
  ["ethnicity", "Dân tộc"],
  ["religion", "Tôn giáo"],
  ["departmentId", "Phòng ban"],
  ["positionId", "Vị trí"],
  ["jobTitleId", "Chức danh"],
  ["taxCode", "Mã số thuế"],
  ["socialInsuranceNumber", "Số BHXH"],
  ["documentNumber", "Số giấy tờ"],
  ["bankAccountNumber", "Số tài khoản ngân hàng"],
  ["bloodPressure", "Huyết áp"],
  ["heartRate", "Nhịp tim"],
  ["bloodType", "Nhóm máu"],
  ["height", "Chiều cao"],
  ["weight", "Cân nặng"],
] as const;

const genderOptions = [
  { value: "female", label: "Nữ" },
  { value: "male", label: "Nam" },
  { value: "other", label: "Khác" },
];
const maritalOptions = [
  { value: "single", label: "Độc thân" },
  { value: "married", label: "Đã kết hôn" },
  { value: "divorced", label: "Ly hôn" },
  { value: "other", label: "Khác" },
];

const sections = [
  ["general", "Thông tin chung"],
  ["nationalId", "Thông tin CMT/CC/CCCD"],
  ["relative", "Thông tin gia đình & người phụ thuộc"],
  ["education", "Quá trình học tập"],
  ["other", "Thông tin khác"],
] as const;
type Section = (typeof sections)[number][0];
const contacts = ["phone", "currentAddress", "personalEmail"];
type Field = [string, string, number?];
const inputs: Record<Exclude<Section, "other">, Field[]> = {
  general: [
    ["phone", "Điện thoại", 32],
    ["hometown", "Nguyên quán"],
    ["permanentAddress", "Thường trú"],
    ["currentAddress", "Chỗ ở hiện nay"],
    ["bloodPressure", "Huyết áp"],
    ["heartRate", "Nhịp tim"],
    ["bloodType", "Nhóm máu"],
    ["height", "Chiều cao"],
    ["weight", "Cân nặng"],
    ["personalEmail", "Email cá nhân", 254],
  ],
  nationalId: [
    ["number", "Số CMT/CC/CCCD", 40],
    ["issuedDate", "Ngày cấp"],
    ["issuedPlace", "Nơi cấp", 300],
  ],
  relative: [
    ["relation", "Quan hệ"],
    ["fullName", "Họ và tên", 200],
    ["birthDate", "Ngày sinh"],
    ["phone", "Điện thoại", 30],
    ["identityNumber", "CMT/CC/CCCD", 40],
    ["taxCode", "Mã số thuế", 40],
    ["permanentAddress", "Thường trú", 512],
    ["temporaryAddress", "Tạm trú", 512],
    ["currentAddress", "Chỗ ở hiện nay", 512],
    ["isDependent", "Người phụ thuộc"],
    ["dependentFrom", "Giảm trừ từ ngày"],
    ["dependentTo", "Đến ngày"],
    ["note", "Ghi chú", 1000],
  ],
  education: [
    ["fromDate", "Từ ngày"],
    ["toDate", "Đến ngày"],
    ["mode", "Hình thức đào tạo", 100],
    ["major", "Chuyên ngành", 200],
    ["level", "Trình độ học vấn", 100],
    ["institution", "Nơi đào tạo", 300],
  ],
};
const dates = ["issuedDate", "birthDate", "dependentFrom", "dependentTo", "fromDate", "toDate"];
function ProfileInputs({
  section,
  records,
  profile,
}: {
  section: Exclude<Section, "other">;
  records: EmployeeRecords;
  profile?: Record<string, unknown> | null;
}) {
  const [id, setId] = useState("");
  const entries =
    section === "relative"
      ? records.relatives
          .filter((r) => ![r.identityNumber, r.taxCode].some((n) => n?.masked && !n.value))
          .map((r) => ({
            ...r,
            label: r.fullName,
            identityNumber: r.identityNumber?.value,
            taxCode: r.taxCode?.value,
          }))
      : section === "education"
        ? records.qualifications
            .filter((q) => q.kind === "education")
            .map((q) => ({
              ...q,
              label: q.name,
              mode: newRecordRow(q.id, q, "education").values.mode,
              level: q.level || (![q.major, q.institution].includes(q.name) ? q.name : ""),
            }))
        : section === "nationalId"
          ? records.identity.documents
              .filter((d) => d.kind === "national_id" && d.number.value)
              .map((d) => ({ ...d, label: d.number.masked || "CCCD", number: d.number.value }))
          : [];
  const row: Record<string, unknown> | undefined | null =
    section === "general" ? profile : entries.find((r) => r.id === id);
  return (
    <>
      {entries.length > 0 && (
        <FormSelect
          floating
          ariaLabel="Bản ghi"
          menuLabel="Bản ghi"
          placeholder="Bản ghi"
          defaultValue="new"
          onValueChange={(v) => setId(v === "new" ? "" : v)}
          options={[{ value: "new", label: "Thêm mới" }, ...entries.map((r) => ({ value: r.id, label: r.label }))]}
        />
      )}
      <input type="hidden" name="recordId" value={id} />
      {inputs[section].map(([name, label, max = 500]) => {
        const initial = String(row?.[name] ?? "");
        const key = id + "-" + name;
        if (name === "mode") {
          const modes = ["Chính quy", "Tại chức", "Liên thông", "Văn bằng 2", "Từ xa", "Ngắn hạn"];
          if (initial && !modes.includes(initial)) modes.push(initial);
          return (
            <FormSelect
              floating
              name={name}
              key={key}
              ariaLabel={label}
              placeholder={label}
              menuLabel={label}
              defaultValue={initial}
              options={modes.map((label) => ({ label }))}
            />
          );
        }
        if (name === "relation")
          return (
            <FormSelect
              floating
              name={name}
              key={key}
              ariaLabel={label}
              placeholder={label}
              menuLabel={label}
              required
              defaultValue={initial}
              options={Object.entries(RELATION_LABEL).map(([value, label]) => ({ value, label }))}
            />
          );
        if (name === "isDependent")
          return (
            <label className={css.checkbox} key={key}>
              <input type="checkbox" name={name} defaultChecked={Boolean(row?.[name])} />
              {label}
            </label>
          );
        if (dates.includes(name))
          return (
            <FormDatePicker
              floating
              key={key}
              ariaLabel={label}
              name={name}
              defaultValue={initial.slice(0, 10)}
              placeholder={label}
              yearRange={{ from: 1900, to: new Date().getFullYear() + 15 }}
            />
          );
        const required = ["fullName", "number"].includes(name);
        return (
          <label className={css.control} key={key}>
            <span>
              {label}
              {required && <b> *</b>}
            </span>
            <input
              type={name === "personalEmail" ? "email" : name === "phone" ? "tel" : "text"}
              maxLength={max}
              defaultValue={initial}
              required={required}
              name={name}
            />
          </label>
        );
      })}
      {section === "education" && (
        <label key={id + "-attachment"} className={css.control}>
          <span>Đính kèm (tối đa 5 MB)</span>
          <input type="file" name="proof" />
          {!!row?.attachmentFileName && (
            <small>Đang lưu {String(row.attachmentFileName)}. Chọn tệp để thay thế.</small>
          )}
        </label>
      )}
    </>
  );
}
export function MyProfileUpdate({
  employeeId,
  profile,
  records,
  options,
}: {
  employeeId: string;
  profile?: Record<string, unknown> | null;
  records: EmployeeRecords;
  options: MyProfileData["options"];
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [opening, setOpening] = useState(0);
  const [mode, setMode] = useState<Section>("general");
  const [tab, setTab] = useState(0);
  const [field, setField] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ requestId?: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const scalar = (key: string) => String(profile?.[key] ?? "").trim();
  const recordOptions =
    field === "documentNumber"
      ? records.identity.documents.map((r) => ({ value: r.id, label: r.number.masked ?? "Giấy tờ" }))
      : field === "bankAccountNumber"
        ? records.bankAccounts.map((r) => ({
            value: r.id,
            label: r.bankName + " · " + (r.accountNumber.masked ?? "--"),
          }))
        : null;
  const catalog =
    field === "departmentId"
      ? options.departments
      : field === "positionId"
        ? options.positions
        : field === "jobTitleId"
          ? options.jobTitles
          : null;
  const choices = catalog
    ? catalog.map((item) => ({ value: item.id, label: item.name }))
    : field === "gender"
      ? genderOptions
      : field === "maritalStatus"
        ? maritalOptions
        : null;
  function open() {
    setOpening((n) => n + 1);
    setMode("general");
    setTab(0);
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
    const reason = read("reason");
    let target = field;
    let value = read("value");
    let contact: Record<string, string> | undefined;
    if (mode === "general") {
      const changed = inputs.general.map(([k]) => k).filter((k) => read(k) !== scalar(k));
      if (!changed.length) return setError("Chưa có thông tin nào thay đổi.");
      if (changed.every((k) => contacts.includes(k)))
        contact = Object.fromEntries(changed.map((k) => [k, read(k)]));
      else if (changed.length > 1)
        return setError("Vui lòng lưu thông tin liên hệ riêng và gửi từng trường cần duyệt để theo dõi kết quả.");
      else {
        target = changed[0];
        value = read(target);
      }
    } else if (mode !== "other") {
      target = mode;
      if (mode === "education" && !["level", "major", "institution"].some((k) => read(k)))
        return setError("Hãy nhập trình độ học vấn, chuyên ngành hoặc nơi đào tạo.");
      if (mode === "relative" && !read("relation")) return setError("Hãy chọn quan hệ.");
      value = JSON.stringify(
        Object.fromEntries(inputs[mode].map(([k]) => [k, k === "isDependent" ? form.has(k) : read(k)])),
      );
    } else if (!target || !value || (recordOptions && !read("recordId")))
      return setError("Hãy chọn đủ thông tin cần cập nhật.");
    if (!contact && !reason) return setError("Hãy nhập lý do cập nhật để gửi duyệt.");
    setError("");
    startTransition(async () => {
      try {
        const proof = form.get("proof");
        if (mode === "education" && proof instanceof File && proof.name) {
          const file = await uploadPersonnelFile(employeeId, "employee_certificate", proof);
          if (!file.ok) return setError(file.error);
          value = JSON.stringify({ ...JSON.parse(value), attachmentFileId: file.id });
        }
        const response = contact
          ? await saveMyContact(contact)
          : await requestMyProfileChange({
              field: target,
              value,
              reason,
              recordId: read("recordId") || undefined,
            });
        if (!response.ok) return setError(response.error);
        setResult(contact ? {} : { requestId: response.id });
        router.refresh();
      } catch {
        setError("Không lưu được thông tin. Vui lòng thử lại.");
      }
    });
  }
  return (
    <>
      <div className="employee-profile-actions">
        <button type="button" aria-haspopup="dialog" onClick={open}>
          <PencilSimple size={15} weight="duotone" aria-hidden="true" />
          Cập nhật
        </button>
        <PersonalUpload employeeId={employeeId} />
      </div>
      <dialog
        className={css.drawer}
        aria-label="Cập nhật hồ sơ"
        ref={dialog}
        onClose={() => {
          setOpening(0);
          setTab(0);
        }}
        onCancel={(event) => {
          if (pending || event.currentTarget.querySelector(".form-control[aria-expanded='true']"))
            event.preventDefault();
        }}
      >
        <nav className={css.tabs} aria-label="Cập nhật hồ sơ">
          {["Thông tin", "Thông tin chờ duyệt", "Lịch sử"].map((label, i) => (
            <button
              key={label}
              type="button"
              aria-pressed={tab === i}
              disabled={pending}
              onClick={() => setTab(i)}
            >
              {label}
            </button>
          ))}
          <button type="button" disabled={pending} aria-label="Đóng" onClick={close}>
            <X size={18} />
          </button>
        </nav>
        {opening > 0 && (
          <form key={opening} className={css.form} hidden={tab !== 0} onSubmit={submit}>
            <div className={css.body}>
              {result ? (
                <div className={css.card}>
                  <p role="status" className={css.empty}>
                    {result.requestId ? "Đã gửi đề nghị cập nhật hồ sơ." : "Đã lưu thông tin liên hệ."}
                    {result.requestId && (
                      <>
                        {" "}
                        <a href={"/user/requests/detail?id=" + encodeURIComponent(result.requestId)}>
                          Xem đề nghị
                        </a>
                      </>
                    )}
                  </p>
                </div>
              ) : (
                sections.map(([key, title]) => (
                  <section className={css.card} key={key}>
                    <button
                      className={css.heading}
                      type="button"
                      aria-expanded={mode === key}
                      disabled={pending}
                      onClick={() => {
                        setMode(key);
                        setError("");
                      }}
                    >
                      {mode === key ? <CaretDown size={14} /> : <CaretRight size={14} />}
                      {title}
                    </button>
                    <fieldset className={css.fields} hidden={mode !== key} disabled={pending || mode !== key}>
                      {key === "general" && (
                        <small>
                          Điện thoại, email cá nhân và chỗ ở hiện nay được lưu trực tiếp. Các trường khác cần gửi
                          duyệt từng trường.
                        </small>
                      )}
                      {key === "other" ? (
                        <>
                          <FormSelect
                            floating
                            ariaLabel="Thông tin cần sửa"
                            menuLabel="Thông tin cần sửa"
                            placeholder="Thông tin cần sửa"
                            onValueChange={setField}
                            options={fields
                              .filter(
                                ([k]) =>
                                  !inputs.general.some(([n]) => k === n) &&
                                  (k !== "documentNumber" || records.identity.documents.length) &&
                                  (k !== "bankAccountNumber" || records.bankAccounts.length),
                              )
                              .map(([value, label]) => ({ value, label }))}
                          />
                          {field && (
                            <div key={field} className={css.subfields}>
                              {recordOptions && (
                                <FormSelect
                                  floating
                                  ariaLabel="Hồ sơ cần sửa"
                                  menuLabel="Hồ sơ cần sửa"
                                  name="recordId"
                                  placeholder="Chọn giấy tờ hoặc tài khoản"
                                  options={recordOptions}
                                  required
                                />
                              )}
                              {field === "birthDate" ? (
                                <FormDatePicker
                                  floating
                                  name="value"
                                  defaultValue={scalar("birthDate").slice(0, 10)}
                                  placeholder="Ngày sinh"
                                  required
                                  yearRange={{ from: 1900, to: new Date().getFullYear() }}
                                />
                              ) : choices ? (
                                <FormSelect
                                  floating
                                  ariaLabel="Giá trị đề nghị"
                                  menuLabel="Giá trị đề nghị"
                                  name="value"
                                  placeholder="Giá trị đề nghị"
                                  options={choices}
                                  required
                                />
                              ) : (
                                <label className={css.control}>
                                  <span>Giá trị đề nghị</span>
                                  <input name="value" maxLength={500} required />
                                </label>
                              )}
                            </div>
                          )}
                        </>
                      ) : (
                        <ProfileInputs section={key} records={records} profile={profile} />
                      )}
                      <label className={css.control}>
                        <span>Lý do cập nhật {key === "general" ? "(nếu cần duyệt)" : "*"}</span>
                        <textarea name="reason" rows={2} maxLength={1000} required={key !== "general"} />
                      </label>
                    </fieldset>
                  </section>
                ))
              )}
            </div>
            {error && (
              <p role="alert" className={css.error}>
                {error}
              </p>
            )}
            <footer className={css.actions}>
              {!result && (
                <button className="primary-button" type="submit" disabled={pending}>
                  {pending ? "Đang lưu…" : "Cập nhật"}
                </button>
              )}
              <button className="secondary-button" type="button" disabled={pending} onClick={close}>
                {result ? "Đóng" : "Hủy bỏ"}
              </button>
            </footer>
          </form>
        )}
        {tab !== 0 && (
          <div className={css.body}>
            <PersonalProfileHistory key={tab} pending={tab === 1} />
          </div>
        )}
      </dialog>
    </>
  );
}
