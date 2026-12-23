"use client";

import { useEffect, useId, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { FormMonthPicker } from "@/components/ui/form-month-picker";
import { studyMonth, studyDate } from "@/lib/resume-display";
import { FormDatePicker, FormSelect, type FormSelectOption } from "@/components/ui/form-controls";
import { Button, FormInput, IconButton, ModalDialog } from "@/components/ui/primitives";
import { Plus, X } from "@/lib/icons";
import { RELATION_LABEL, type EmployeeRecords } from "@/lib/employee-records";
import { employeeRecordAction } from "@/lib/employee-records-actions";
import { uploadPersonnelFile } from "@/lib/personnel-file-actions";
import { PersonnelFileSlot } from "./personnel-file-slot";
import { PersonnelIdDialog, type PersonnelIdResult } from "./personnel-id-dialog";
import { getCertificateTypesAction } from "@/lib/certificate-types-actions";
import { VN_BANK_OPTIONS } from "@/lib/vn-banks";
import {
  canWriteGroup, newRecordRow, personnelRecordPlan, recordGroups, recordSlot,
  type PersonnelRecordDrafts, type RecordGroup, type RecordRow
} from "@/lib/personnel-record-drafts";
import { PersonnelAddressField } from "./personnel-address-field";
import { PersonnelIssuerSelect } from "./personnel-issuer-select";
import { CertificateTypeSelect } from "./certificate-type-select";
import { EducationLevelSelect } from "./education-level-select";
import { EditSection } from "./personnel-edit-fields";
import editor from "./personnel-profile-edit.module.css";
import css from "./personnel-edit-records.module.css";

export { makePersonnelRecordDrafts, validatePersonnelRecords } from "@/lib/personnel-record-drafts";

type RecordProps = {
  records: EmployeeRecords | null;
  readIdentity?: () => PersonnelIdResult;
  onScan?: (data: PersonnelIdResult) => void;
  drafts: PersonnelRecordDrafts;
  setDrafts: Dispatch<SetStateAction<PersonnelRecordDrafts>>;
};
type Field = {
  key: string;
  label: string;
  type?: "month" | "date" | "certificate" | "degree" | "upload";
  options?: FormSelectOption[];
  limit?: number;
  width?: number;
};
const yesNo = [{ value: "no", label: "Không" }, { value: "yes", label: "Có" }];
const date = (key: string, label: string): Field => ({ key, label, type: "date" });
const text = (key: string, label: string, limit = 200, width = 190): Field => ({ key, label, limit, width });
const numbers = (key: string, label: string): Field => text(key, label, 40);
const choices = (values: string[]) => values.map(label => ({ value: label, label }));
const issued = date("issuedDate", "Ngày cấp");
const expires = date("expiryDate", "Ngày hết hạn");
const place = text("issuedPlace", "Nơi cấp", 300, 240);
const fields: Record<RecordGroup, Field[]> = {
  tax: [numbers("taxCode", "Mã số thuế cá nhân"), numbers("socialInsuranceNumber", "Số sổ BHXH")],
  national_id: [numbers("number", "Số CC/CCCD/CMT"), issued, place,
    { key: "identityFrontImage", label: "Ảnh CC/CCCD/CMND mặt trước", type: "upload", width: 271 },
    { key: "identityBackImage", label: "Ảnh CC/CCCD/CMND mặt sau", type: "upload", width: 271 }],
  passport: [
    { key: "subType", label: "Loại hộ chiếu", options: choices(["Phổ thông", "Công vụ", "Ngoại giao"]) },
    numbers("number", "Số hộ chiếu"), issued, expires, place,
    { key: "passportImage", label: "Ảnh hộ chiếu", type: "upload", width: 271 }
  ],
  work_permit: [numbers("number", "Số giấy phép lao động"), issued, expires],
  visa: [numbers("number", "Số Thị Thực/Tạm trú"), issued, expires],
  bank: [
    numbers("accountNumber", "Số tài khoản"), text("accountName", "Tên tài khoản", 200, 250),
    { key: "bankName", label: "Ngân hàng", options: VN_BANK_OPTIONS, width: 276 }, text("bankBranch", "Chi nhánh")
  ],
  family: [
    { key: "relation", label: "Mối quan hệ", options: Object.entries(RELATION_LABEL).map(([value, label]) => ({ value, label })) },
    text("fullName", "Họ và tên"), date("birthDate", "Ngày sinh"), text("phone", "Điện thoại", 30),
    numbers("identityNumber", "CMT/Căn cước"), date("identityIssuedDate", "Ngày cấp"), text("identityIssuedPlace", "Nơi cấp"),
    { key: "isDependent", label: "Phụ thuộc", options: yesNo, width: 130 },
    text("permanentAddress", "Địa chỉ thường trú", 512, 160), text("temporaryAddress", "Địa chỉ tạm trú", 512, 160),
    text("currentAddress", "Địa chỉ nơi ở hiện tại", 512, 160),
    { key: "identityFrontImage", label: "Ảnh CMT/Căn cước mặt trước", type: "upload", width: 160 },
    { key: "identityBackImage", label: "Ảnh CMT/Căn cước mặt sau", type: "upload", width: 160 },
    date("dependentFrom", "Từ ngày"), date("dependentTo", "Đến ngày"), numbers("taxCode", "Mã số thuế"),
    text("note", "Ghi chú", 1000, 169), text("occupation", "Nghề nghiệp")
  ],
  education: [date("fromDate", "Từ ngày"), date("toDate", "Đến ngày"),
    { key: "mode", label: "Hình thức đào tạo", options: choices(["Chính quy", "Tại chức", "Liên thông", "Văn bằng 2", "Từ xa", "Ngắn hạn"]), width: 195 },
    text("major", "Chuyên ngành"), { key: "level", label: "Trình độ học vấn", type: "degree", width: 210 },
    text("institution", "Nơi đào tạo", 300, 276)
  ],
  experience: [date("fromDate", "Từ tháng"), date("toDate", "Đến tháng"), text("company", "Công ty", 300, 276),
    text("position", "Vị trí"), text("reference", "Người tham chiếu"), text("referencePhone", "Điện thoại", 30), text("description", "Mô tả công việc", 5000, 276)],
  certificate: [text("number", "Số hiệu chứng chỉ", 100, 118), text("institution", "Đơn vị ban hành", 300, 276),
    { key: "certificateTypeId", label: "Loại chứng chỉ", type: "certificate", width: 276 },
    text("version", "Phiên bản", 100, 111), text("issueRound", "Lần phát hành", 100, 111),
    date("fromDate", "Ngày hiệu lực"), date("expiryDate", "Ngày hết hiệu lực"),
    { key: "certificateAttachment", label: "Chọn tệp đính kèm", type: "upload", width: 200 }
  ]
};

const sections: Record<"identity" | "history" | "certificate", [string, RecordGroup[]][]> = {
  identity: [
    ["Thông tin CMT/CC/CCCD/Hộ chiếu", ["national_id", "passport", "tax"]],
    ["Thông tin ngân hàng", ["bank"]],
    ["Thông tin giấy phép lao động", ["work_permit"]],
    ["Thông tin Thị Thực/Tạm trú", ["visa"]]
  ],
  history: [
    ["Thông tin gia đình & người phụ thuộc", ["family"]],
    ["Quá trình học tập", ["education"]],
    ["Kinh nghiệm làm việc", ["experience"]]
  ],
  certificate: [["Chứng chỉ", ["certificate"]]]
};

function ConfirmRecordRemoval({ label, onRemove }: { label: string; onRemove: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const current = dialog.current;
    if (open) current?.showModal();
    return () => current?.close();
  }, [open]);
  return <>
    <IconButton label={"Xóa " + label} onClick={() => setOpen(true)}><X size={16} aria-hidden="true" /></IconButton>
    {open && (
      <ModalDialog ref={dialog} title="Xác nhận xóa" className={css.confirm}
        onCancel={event => { event.preventDefault(); setOpen(false); }} onCloseRequest={() => setOpen(false)}>
        <p>Bạn muốn xóa {label} khi bấm CẬP NHẬT hồ sơ?</p>
        <div className="account-dialog-actions">
          <Button onClick={() => setOpen(false)}>HỦY BỎ</Button>
          <Button variant="primary" onClick={() => { setOpen(false); onRemove(); }}>ĐỒNG Ý</Button>
        </div>
      </ModalDialog>
    )}
  </>;
}

function RecordControl({ records, setDrafts, row, field, group, onScan, readIdentity }: Omit<RecordProps, "drafts"> & { row: RecordRow; field: Field; group: RecordGroup }) {
  const { key, label, options, type } = field;
  const id = useId();
  const [scan, setScan] = useState<{file: File; current: PersonnelIdResult}>();
  const tax = group === "tax" && key === "taxCode";
  const value = row.values[key] ?? "";
  const writable = records && canWriteGroup(records, group);
  const change = (next: string, cleared = false) => setDrafts(current => ({
    ...current, [group]: current[group].map(entry => {
      if (key === "isPrimary" && next === "yes" && entry.key !== row.key && entry.values.isPrimary === "yes")
        return { ...entry, values: { ...entry.values, isPrimary: "no" } };
      if (entry.key === row.key) return { ...entry, values: { ...entry.values, [key]: next }, cleared: { ...entry.cleared, [key]: cleared } };
      return entry;
    })
  }));
  if (type === "upload") {
    const slot = recordSlot(key);
    const fileId = row.values[slot];
    const front = key === "identityFrontImage";
    const update = (file?: File, result?: PersonnelIdResult) => {
      setDrafts(current => ({ ...current, [group]: current[group].map(entry => {
        if (entry.key !== row.key) return entry;
        const files = { ...entry.files };
        const values = { ...entry.values };
        if (result) {
          if (result.front) files.identityFrontImage = result.front;
          else delete files.identityFrontImage;
          if (result.back) files.identityBackImage = result.back;
          else delete files.identityBackImage;
          if (result.number) values.number = result.number;
          if (result.issuedDate) values.issuedDate = result.issuedDate;
          if (result.issuedPlace) values.issuedPlace = result.issuedPlace;
        } else if (file) files[key] = file;
        else if (files[key]) delete files[key]; // Cancel a replacement and show the saved file.
        else values[slot] = "";
        return { ...entry, files, values };
      }) }));
    };
    return <>
      <PersonnelFileSlot label={label}
        kind={group === "certificate" ? "certificate" : group === "family" ? "family" : "identity"}
        file={row.files[key]} savedUrl={fileId ? "/api/files/" + encodeURIComponent(fileId) : undefined}
        savedName={row.values[slot.replace(/Id$/, "Name")]} disabled={!writable}
        onChange={file => file && group === "national_id" ? setScan({file, current: {
          ...readIdentity?.(), number: row.values.number, issuedDate: row.values.issuedDate, issuedPlace: row.values.issuedPlace
        }}) : update(file)}/>
      {scan && <PersonnelIdDialog current={scan.current} front={front ? scan.file : row.files.identityFrontImage}
        back={front ? row.files.identityBackImage : scan.file} onCancel={()=>setScan(undefined)}
        onConfirm={result=>{
          update(undefined, result);
          onScan?.(result);
          setScan(undefined);
        }}/>}
    </>;
  }
  if (!writable) {
    const display = type === "certificate" ? row.values.certificateTypeName || row.values.name : options?.find(item => item.value === value)?.label ?? value;
    const input = <FormInput id={id} aria-label={label} readOnly value={display || row.masked[key] || "—"} />;
    return tax ? <div className={editor.field}><label className={editor.caption} htmlFor={id}>{label}</label>{input}</div> : input;
  }
  if (key === "issuedPlace" || key === "identityIssuedPlace") {
    return <PersonnelAddressField compact name="issuedPlace" label={label} value={value} onSelection={change}/>;
  }
  if (group === "certificate" && key === "institution") return <PersonnelIssuerSelect value={value} onChange={change}/>;
  if (type === "certificate") return <CertificateTypeSelect value={value} selectedName={row.values.certificateTypeName} onValueChange={change} />;
  if (type === "degree") return <EducationLevelSelect value={value} label={label} onValueChange={change} />;
  if (type === "month") return <FormMonthPicker label={label} currentYear={new Date().getFullYear()} required={false}
    value={studyMonth(value)} onChange={next=>change(studyDate(next,row.initial[key]))}/>;
  if (type === "date") return (
    <div className={css.date}>
      <FormDatePicker ariaLabel={label} placeholder="dd/mm/yyyy" floating value={value} onValueChange={change} />
      {value && <button type="button" aria-label={"Xóa " + label} onClick={() => change("")}><X size={13} /></button>}
    </div>
  );
  if (options) {
    const available = value && !options.some(item => item.value === value) ? [...options, { value, label: value }] : options;
    return <FormSelect floating ariaLabel={label} menuLabel={label} placeholder={"Chọn " + label.toLocaleLowerCase("vi")} options={available}
      value={value || (options === yesNo ? "no" : "")} onValueChange={change} creatable={key === "bankName"} registeredOnly />;
  }
  const clearable = row.initial[key] && !row.cleared?.[key] && ["taxCode", "identityNumber", "socialInsuranceNumber"].includes(key);
  const input = <FormInput id={id} aria-label={label} autoComplete="off" placeholder={row.masked[key] || (tax ? " " : key.endsWith("Address") ? "Nhập " + label.toLocaleLowerCase("vi") : group === "certificate" && key === "number" ? "Nhập số hiệu" : label)}
    maxLength={field.limit} value={value} onChange={event => change(event.target.value)} />;
  if (!tax && !clearable) return input;
  return <div className={tax ? [editor.field, row.masked[key] && editor.filled, css.sensitive].filter(Boolean).join(" ") : css.sensitive}>
    {tax && <label className={editor.caption} htmlFor={id}>{label}</label>}
    {input}
    {clearable && <ConfirmRecordRemoval label={label.toLocaleLowerCase("vi")} onRemove={() => change("", true)} />}
  </div>;
}

export function PersonnelTaxCode({ drafts, records, setDrafts }: RecordProps) {
  if (!drafts.tax[0]) return null;
  return <RecordControl group="tax" row={drafts.tax[0]} records={records} setDrafts={setDrafts} field={fields.tax[0]} />;
}

export function RecordGroupRows({ quick, group, drafts, setDrafts, records, onScan, readIdentity }: RecordProps & { group: RecordGroup; quick?: boolean }) {
  let columns = fields[group];
  if (quick && group === "education") {
    columns = columns.map(field => field.type === "date" ? { ...field, type: "month" } : field);
  } else if (quick && group === "bank") {
    columns = [...columns, { key: "isPrimary", label: "Tài khoản nhận lương", options: yesNo }];
  } else if (quick && group === "certificate") {
    const [number, issuer, type, ...other] = columns;
    columns = [number, type, { ...issuer, label: "Đơn vị phát hành" }, ...other];
  }
  const rows = drafts[group].filter(item => !item.removed);
  const writable = records && canWriteGroup(records, group);
  const label = recordGroups[group].toLocaleLowerCase("vi");
  const add = () => {
    const row = newRecordRow(crypto.randomUUID());
    setDrafts(current => ({ ...current, [group]: [...current[group], row] }));
  };
  const remove = (row: RecordRow) => {
    setDrafts(current => ({ ...current, [group]: current[group].map(item => item.key === row.key ? { ...item, removed: true } : item) }));
  };
  if (quick && group === "certificate" && !rows.length) return <p>Chứng chỉ sẽ được xóa khi bấm CẬP NHẬT.</p>;
  if (!writable && !rows.length) return <p className={css.empty}>Chưa có {label}.</p>;
  return (
    <div className={css.rows}>
      <div className={css.scroller}>
        {rows.map((row, index) => (
          <div className={index === 0 ? css.row : css.row + " is-repeat"} data-record={group} role="group" aria-label={recordGroups[group] + " " + (index + 1)} key={row.key}>
            {columns.filter(field => field.key !== "taxCode" || group !== "tax").filter(field =>
              field.type !== "upload" || writable || row.values[recordSlot(field.key)]
            ).filter(field => field.key !== "occupation" || row.initial.occupation).map(field => (
              <div className="personnel-create-field" style={{width: field.width ?? 160}} key={field.key}>
                {field.type !== "month" && field.key !== "certificateAttachment" && <span>{field.label}{quick && group === "certificate" && ["number","institution","certificateTypeId","fromDate"].includes(field.key) && " *"}</span>}
                <RecordControl group={group} row={row} field={field} readIdentity={readIdentity} records={records} setDrafts={setDrafts} onScan={onScan} />
              </div>
            ))}
            {writable && !(quick && group === "certificate" && !row.id) && group !== "tax" && (row.id || !["national_id","passport"].includes(group)) && (
              row.id ? <ConfirmRecordRemoval label={label + " " + (index + 1)} onRemove={() => remove(row)} /> :
                <IconButton label={"Xóa " + label + " " + (index + 1)} onClick={() => remove(row)}><X size={16} aria-hidden="true" /></IconButton>
            )}
          </div>
        ))}
      </div>
      {writable && !(quick && group === "certificate") && group !== "tax" && (!rows.length || !["national_id","passport"].includes(group)) && (group !== "bank" || rows.length < 5) && (
        <IconButton className={editor.plus} onClick={add} label={"Thêm " + label}><Plus size={16} aria-hidden="true" /></IconButton>
      )}
    </div>
  );
}

export function PersonnelEditRecords({ section, ...props }: RecordProps & { section: keyof typeof sections }) {
  if (!props.records?.permissions.canView) return section === "history" ? null : <p className={css.empty}>Không tải được thông tin hồ sơ. Vui lòng kiểm tra quyền hoặc tải lại trang.</p>;
  return (
    <>
      {section === "identity" && !props.records.permissions.canViewSensitive && (
        <p className={css.empty}>Số giấy tờ, mã số và số tài khoản được che theo quyền truy cập.</p>
      )}
      {sections[section].map(([title, groups]) => (
        <EditSection key={title} title={title}>
          {groups.map(group => <RecordGroupRows key={group} group={group} {...props} />)}
        </EditSection>
      ))}
    </>
  );
}

export async function savePersonnelRecords(employeeId: string, records: EmployeeRecords | null, drafts: PersonnelRecordDrafts) {
  let saved = false;
  const failure = (error: string, reloadRequired = saved) => ({
    ok: false as const, reloadRequired,
    error: reloadRequired ? (saved ? "Đã lưu một phần hồ sơ. " : "") + error + " Vui lòng tải lại hồ sơ trước khi tiếp tục." : error
  });
  try {
    const { writes, deletes, uploads } = personnelRecordPlan(records, drafts);
    const typed = writes.filter(item => item.resource === "qualifications" && item.body?.certificateTypeId);
    if (typed.length) {
      const catalog = await getCertificateTypesAction();
      if (!catalog.ok) return failure(catalog.error);
      for (const { body } of typed) {
        const type = catalog.items.find(item => item.id === body?.certificateTypeId);
        if (!type || !body) return failure("Vui lòng chọn lại loại chứng chỉ.");
        body.name = type.name;
      }
    }
    for (const { body, slot, file } of uploads) {
      const upload = await uploadPersonnelFile(employeeId, slot === "attachmentFileId" ? "employee_certificate" : "employee_record_image", file);
      if (!upload.ok) return failure(upload.error);
      body[slot] = upload.id;
    }
    for (const change of writes) {
      const result = await employeeRecordAction({ employeeId, ...change });
      if (!result.ok) return failure(result.error, saved || /Không kết nối|Không lưu được|tải lại hồ sơ/i.test(result.error));
      saved = true;
    }
    for (const change of deletes) {
      const result = await employeeRecordAction({ employeeId, ...change });
      if (!result.ok) return failure(result.error, saved || /Không kết nối|Không lưu được|tải lại hồ sơ/i.test(result.error));
      saved = true;
    }
    return { ok: true as const, saved };
  } catch {
    return failure("Không thể xác nhận kết quả cập nhật.", true);
  }
}
