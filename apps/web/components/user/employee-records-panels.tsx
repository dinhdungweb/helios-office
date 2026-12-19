"use client";
import {EducationLevelSelect} from "./education-level-select";
import {CertificateTypeSelect} from "./certificate-type-select";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { FormField, FormInput, ModalDialog } from "@/components/ui/primitives";
import { CollapseButton } from "@/components/user/collapse-button";
import { PencilSimple, Plus, Trash } from "@/lib/icons";
import { bankVersions } from "@/lib/personnel-record-drafts";
import { employeeRecordAction, type RecordResource } from "@/lib/employee-records-actions";
import {
  IDENTITY_KIND_LABEL,
  QUALIFICATION_KIND_LABEL,
  RELATION_LABEL,
  formatDay,
  shown,
  type BankAccount,
  type EmployeeRecords,
  type Experience,
  type IdentityDocument,
  type Qualification,
  type Relative
} from "@/lib/employee-records";

// Phase 4 task 3 (HR-23 → HR-26, HR-37): the personal records of a profile, from the real API.
// Numbers show in full only to the person and to HR with the sensitive-data permission; others see
// "•••• 1234". Buttons appear only for what the viewer may change.

type Field = { name: string; label: string; type?: "text" | "date" | "select" | "yesno" | "certificateType" | "educationLevel"; options?: Record<string, string>; required?: boolean; hint?: string };
type DialogSpec = { title: string; fields: Field[]; initial: Record<string, string>; submit: (values: Record<string, string>) => Promise<{ ok: true } | { ok: false; error: string }> };

const blank = (value: string | null | undefined) => value ?? "";
const optional = (value: string) => value.trim() || undefined;

function RecordDialog({ spec, onClose }: { spec: DialogSpec; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const router = useRouter();
  const [values, setValues] = useState(spec.initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const save = () => {
    const missing = spec.fields.find((field) => field.required && !(values[field.name] ?? "").trim());
    if (missing) return setError(`Hãy nhập ${missing.label.toLocaleLowerCase("vi")}.`);
    setError(null);
    startSaving(async () => {
      const result = await spec.submit(values);
      if (!result.ok) return setError(result.error);
      router.refresh();
      onClose();
    });
  };

  return (
    <ModalDialog className="position-catalog-dialog employee-record-dialog" ref={dialogRef} title={spec.title} onCloseRequest={onClose}>
      <form
        className="account-dialog-form position-catalog-dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        {spec.fields.map((field) => (
          <FormField key={field.name} label={field.required ? <>{field.label} <b>*</b></> : field.label}>
            {field.type === "educationLevel" ? <EducationLevelSelect floating={false} value={values[field.name]??""} onValueChange={next=>setValues(current=>({...current,[field.name]:next}))}/> : field.type === "certificateType" ? <CertificateTypeSelect value={values[field.name]??""} selectedName={spec.initial.certificateTypeName} disabled={values.kind!=="certificate"} onValueChange={next=>setValues(current=>({...current,[field.name]:next}))}/> : field.type === "select" || field.type === "yesno" ? (
              <select className="form-control" value={values[field.name] ?? ""} onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))} aria-label={field.label}>
                {field.type === "yesno" ? (
                  <>
                    <option value="no">Không</option>
                    <option value="yes">Có</option>
                  </>
                ) : (
                  Object.entries(field.options ?? {}).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))
                )}
              </select>
            ) : (
              <FormInput type={field.type === "date" ? "date" : "text"} value={values[field.name] ?? ""} placeholder={field.hint} onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))} aria-label={field.label} />
            )}
          </FormField>
        ))}
        {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
        <div className="account-dialog-actions position-catalog-dialog-actions">
          <button className="secondary-button" type="button" onClick={onClose}>
            HỦY BỎ
          </button>
          <button className="primary-button" disabled={saving} type="submit">
            {saving ? "ĐANG LƯU..." : "LƯU"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}

function Panel({ id, title, children, onAdd, addLabel }: { id: string; title: string; children: ReactNode; onAdd?: () => void; addLabel?: string }) {
  return (
    <section className="employee-profile-panel" aria-labelledby={id}>
      <header className="employee-profile-panel-header">
        <h2 id={id}>{title}</h2>
        <div className="employee-record-panel-actions">
          {onAdd ? (
            <button className="icon-button" type="button" onClick={onAdd} aria-label={addLabel} title={addLabel}>
              <Plus size={16} weight="duotone" aria-hidden="true" />
            </button>
          ) : null}
          <CollapseButton label={title} />
        </div>
      </header>
      {children}
    </section>
  );
}

function RowActions({ label, onEdit, onDelete }: { label: string; onEdit?: () => void; onDelete?: () => void }) {
  if (!onEdit && !onDelete) return null;
  return (
    <span className="employee-record-row-actions">
      {onEdit ? (
        <button className="icon-button" type="button" onClick={onEdit} aria-label={`Sửa ${label}`} title="Sửa">
          <PencilSimple size={15} weight="duotone" aria-hidden="true" />
        </button>
      ) : null}
      {onDelete ? (
        <button className="icon-button" type="button" onClick={onDelete} aria-label={`Xoá ${label}`} title="Xoá">
          <Trash size={15} weight="duotone" aria-hidden="true" />
        </button>
      ) : null}
    </span>
  );
}

function Table({ label, headers, rows, empty }: { label: string; headers: string[]; rows: Array<{ key: string; cells: ReactNode[] }>; empty: string }) {
  return (
    <div className="profile-bank-table-shell">
      <table className="profile-bank-table employee-record-table" aria-label={label}>
        <thead>
          <tr>
            {headers.map((header, index) => (
              <th scope="col" key={index}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={headers.length}>{empty}</td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.key}>
                {row.cells.map((cell, index) => (
                  <td key={index}>{cell}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function EmployeeRecordsPanels({ employeeId, records }: { employeeId: string; records: EmployeeRecords }) {
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startDeleting] = useTransition();
  const router = useRouter();
  const { permissions: can } = records;
  const call = (resource: RecordResource, method: "POST" | "PATCH" | "PUT" | "DELETE", body?: unknown, itemId?: string) => employeeRecordAction({ employeeId, resource, method, itemId, body });
  const remove = (label: string, resource: RecordResource, itemId: string) => {
    if (!window.confirm(`Xoá ${label}?`)) return;
    startDeleting(async () => {
      const result = await call(resource, "DELETE", undefined, itemId);
      if (!result.ok) return setError(result.error);
      setError(null);
      router.refresh();
    });
  };
  const sensitiveHint = can.canViewSensitive ? undefined : "Để trống để giữ số đang lưu";

  // --- identity -------------------------------------------------------------------------------
  const documentFields = (editing: boolean): Field[] => [
    { name: "kind", label: "Loại giấy tờ", type: "select", options: IDENTITY_KIND_LABEL, required: true },
    { name: "number", label: "Số", required: !editing, hint: editing ? "Để trống để giữ số đang lưu" : undefined },
    { name: "issuedDate", label: "Ngày cấp", type: "date" },
    { name: "issuedPlace", label: "Nơi cấp" },
    { name: "expiryDate", label: "Ngày hết hạn", type: "date" },
    { name: "subType", label: "Loại hộ chiếu / visa" }
  ];
  const documentBody = (values: Record<string, string>) => ({
    kind: values.kind,
    number: optional(values.number),
    issuedDate: optional(values.issuedDate),
    issuedPlace: values.issuedPlace.trim(),
    expiryDate: optional(values.expiryDate),
    subType: values.subType.trim()
  });
  const editDocument = (document?: IdentityDocument) =>
    setDialog({
      title: document ? "Sửa giấy tờ" : "Thêm giấy tờ",
      fields: documentFields(Boolean(document)),
      initial: {
        kind: document?.kind ?? "national_id",
        number: blank(document?.number.value),
        issuedDate: blank(document?.issuedDate),
        issuedPlace: blank(document?.issuedPlace),
        expiryDate: blank(document?.expiryDate),
        subType: blank(document?.subType)
      },
      submit: (values) => (document ? call("identity-documents", "PATCH", documentBody(values), document.id) : call("identity-documents", "POST", documentBody(values)))
    });
  const editTaxInsurance = () =>
    setDialog({
      title: "Mã số thuế và số BHXH",
      fields: [
        { name: "taxCode", label: "Mã số thuế cá nhân", hint: sensitiveHint },
        { name: "socialInsuranceNumber", label: "Số sổ BHXH", hint: sensitiveHint }
      ],
      initial: { taxCode: blank(records.identity.taxCode.value), socialInsuranceNumber: blank(records.identity.socialInsuranceNumber.value) },
      // Empty keeps the stored number unless the full number was shown (then empty clears it).
      submit: (values) =>
        call("tax-insurance", "PUT", {
          taxCode: values.taxCode.trim() || (can.canViewSensitive ? null : undefined),
          socialInsuranceNumber: values.socialInsuranceNumber.trim() || (can.canViewSensitive ? null : undefined)
        })
    });

  // --- bank -------------------------------------------------------------------------------------
  const bankList = (replace?: { id?: string; values: Record<string, string> }, removeId?: string) => {
    const kept = records.bankAccounts
      .filter((item) => item.id !== removeId)
      .map((item) => ({ id: item.id, bankName: item.bankName, bankBranch: item.bankBranch ?? undefined, accountName: item.accountName, isPrimary: item.isPrimary }));
    if (!replace) return kept;
    const next = {
      id: replace.id,
      bankName: replace.values.bankName.trim(),
      bankBranch: optional(replace.values.bankBranch),
      accountName: replace.values.accountName.trim(),
      accountNumber: optional(replace.values.accountNumber.replace(/\s/g, "")),
      isPrimary: replace.values.isPrimary === "yes"
    };
    const list = replace.id ? kept.map((item) => (item.id === replace.id ? next : item)) : [...kept, next];
    return next.isPrimary ? list.map((item) => ({ ...item, isPrimary: item === next })) : list;
  };
  const replaceBanks = async (accounts: ReturnType<typeof bankList>) => {
    const expectedVersions = bankVersions(records.bankAccounts);
    if (!expectedVersions) return { ok: false as const, error: "Thiếu phiên bản tài khoản ngân hàng. Vui lòng tải lại hồ sơ." };
    return call("bank-accounts", "PUT", { accounts, expectedVersions });
  };
  const editBank = (account?: BankAccount) =>
    setDialog({
      title: account ? "Sửa tài khoản ngân hàng" : "Thêm tài khoản ngân hàng",
      fields: [
        { name: "bankName", label: "Ngân hàng", required: true },
        { name: "bankBranch", label: "Chi nhánh" },
        { name: "accountName", label: "Tên tài khoản", required: true },
        { name: "accountNumber", label: "Số tài khoản", required: !account, hint: account ? "Để trống để giữ số đang lưu" : undefined },
        { name: "isPrimary", label: "Tài khoản nhận lương", type: "yesno" }
      ],
      initial: {
        bankName: blank(account?.bankName),
        bankBranch: blank(account?.bankBranch),
        accountName: blank(account?.accountName),
        accountNumber: "",
        isPrimary: account?.isPrimary || records.bankAccounts.length === 0 ? "yes" : "no"
      },
      submit: (values) => replaceBanks(bankList({ id: account?.id, values }))
    });
  const removeBank = (account: BankAccount) => {
    if (!window.confirm(`Xoá tài khoản ${account.bankName} ${shown(account.accountNumber)}?`)) return;
    startDeleting(async () => {
      const result = await replaceBanks(bankList(undefined, account.id));
      if (!result.ok) return setError(result.error);
      router.refresh();
    });
  };

  // --- relatives --------------------------------------------------------------------------------
  const editRelative = (relative?: Relative) =>
    setDialog({
      title: relative ? "Sửa người thân" : "Thêm người thân",
      fields: [
        { name: "fullName", label: "Họ và tên", required: true },
        { name: "relation", label: "Quan hệ", type: "select", options: RELATION_LABEL, required: true },
        { name: "birthDate", label: "Ngày sinh", type: "date" },
        { name: "phone", label: "Điện thoại" },
        { name: "occupation", label: "Nghề nghiệp" },
        { name: "identityNumber", label: "Số CCCD", hint: relative ? sensitiveHint : undefined },
        { name: "taxCode", label: "Mã số thuế", hint: relative ? sensitiveHint : undefined },
        { name: "isDependent", label: "Người phụ thuộc (giảm trừ gia cảnh)", type: "yesno" },
        { name: "dependentFrom", label: "Giảm trừ từ ngày", type: "date" },
        { name: "dependentTo", label: "Giảm trừ đến ngày", type: "date" }
      ],
      initial: {
        fullName: blank(relative?.fullName),
        relation: relative?.relation ?? "child",
        birthDate: blank(relative?.birthDate),
        phone: blank(relative?.phone),
        occupation: blank(relative?.occupation),
        identityNumber: blank(relative?.identityNumber.value),
        taxCode: blank(relative?.taxCode.value),
        isDependent: relative?.isDependent ? "yes" : "no",
        dependentFrom: blank(relative?.dependentFrom),
        dependentTo: blank(relative?.dependentTo)
      },
      submit: (values) => {
        const keepOrClear = (value: string) => value.trim() || (relative && !can.canViewSensitive ? undefined : null);
        const body = {
          fullName: values.fullName.trim(),
          relation: values.relation,
          birthDate: optional(values.birthDate),
          phone: values.phone.trim(),
          occupation: values.occupation.trim(),
          identityNumber: keepOrClear(values.identityNumber),
          taxCode: keepOrClear(values.taxCode),
          isDependent: values.isDependent === "yes",
          dependentFrom: optional(values.dependentFrom),
          dependentTo: optional(values.dependentTo)
        };
        return relative ? call("dependents", "PATCH", body, relative.id) : call("dependents", "POST", body);
      }
    });

  // --- education, experience ----------------------------------------------------------------------
  const editQualification = (item?: Qualification) =>
    setDialog({
      title: item ? "Sửa bằng cấp / chứng chỉ" : "Thêm bằng cấp / chứng chỉ",
      fields: [
        { name: "kind", label: "Loại", type: "select", options: QUALIFICATION_KIND_LABEL, required: true },
        { name: "name", label: "Tên bằng / chứng chỉ", required: true },
        {name:"certificateTypeId",label:"Loại chứng chỉ",type:"certificateType"},
        { name: "institution", label: "Nơi đào tạo / cấp" },
        { name: "major", label: "Chuyên ngành" },
        { name: "level", label: "Trình độ", type: "educationLevel" },
        { name: "grade", label: "Xếp loại" },
        { name: "number", label: "Số hiệu" },
        { name: "fromDate", label: "Từ ngày", type: "date" },
        { name: "toDate", label: "Đến ngày", type: "date" },
        { name: "expiryDate", label: "Ngày hết hạn", type: "date" }
      ],
      initial: Object.fromEntries(["kind", "name", "certificateTypeId", "certificateTypeName", "institution", "major", "level", "grade", "number", "fromDate", "toDate", "expiryDate"].map((key) => [key, blank((item as Record<string, string | null> | undefined)?.[key] ?? (key === "kind" ? "education" : ""))])),
      submit: (values) => {
        const body = Object.fromEntries(Object.entries(values).filter(([key])=>key!=="certificateTypeName").map(([key, value]) => [key,key==="certificateTypeId"?(values.kind==="certificate"?value.trim()||null:null):key.endsWith("Date") ? optional(value) : value.trim()]));
        return item ? call("qualifications", "PATCH", body, item.id) : call("qualifications", "POST", body);
      }
    });
  const editExperience = (item?: Experience) =>
    setDialog({
      title: item ? "Sửa kinh nghiệm" : "Thêm kinh nghiệm làm việc",
      fields: [
        { name: "company", label: "Công ty", required: true },
        { name: "position", label: "Vị trí" },
        { name: "fromDate", label: "Từ ngày", type: "date" },
        { name: "toDate", label: "Đến ngày", type: "date" },
        { name: "description", label: "Mô tả công việc" },
        { name: "reference", label: "Người tham chiếu" },
        { name: "referencePhone", label: "SĐT người tham chiếu" }
      ],
      initial: Object.fromEntries(["company", "position", "fromDate", "toDate", "description", "reference", "referencePhone"].map((key) => [key, blank((item as Record<string, string | null> | undefined)?.[key])])),
      submit: (values) => {
        const body = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, key.endsWith("Date") ? optional(value) : value.trim()]));
        return item ? call("experiences", "PATCH", body, item.id) : call("experiences", "POST", body);
      }
    });

  const sensitive = can.canManageSensitive;
  return (
    <>
      {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
      {!can.canViewSensitive ? <p className="employee-record-masked-note">Số giấy tờ, mã số và tài khoản được che vì tài khoản của bạn không có quyền xem dữ liệu nhạy cảm.</p> : null}

      <Panel id="profile-resume-identity" title="Giấy tờ tuỳ thân, mã số thuế, BHXH" onAdd={sensitive ? () => editDocument() : undefined} addLabel="Thêm giấy tờ">
        <dl className="employee-record-numbers">
          <div>
            <dt>Mã số thuế</dt>
            <dd>{shown(records.identity.taxCode)}</dd>
          </div>
          <div>
            <dt>Số sổ BHXH</dt>
            <dd>{shown(records.identity.socialInsuranceNumber)}</dd>
          </div>
          {sensitive ? (
            <button className="secondary-button" type="button" onClick={editTaxInsurance}>
              Sửa mã số
            </button>
          ) : null}
        </dl>
        <Table
          label="Giấy tờ tuỳ thân"
          headers={["Loại", "Số", "Ngày cấp", "Nơi cấp", "Hết hạn", ""]}
          empty="Chưa có giấy tờ."
          rows={records.identity.documents.map((item) => ({
            key: item.id,
            cells: [
              `${IDENTITY_KIND_LABEL[item.kind]}${item.subType ? ` (${item.subType})` : ""}`,
              shown(item.number),
              formatDay(item.issuedDate),
              item.issuedPlace ?? "—",
              formatDay(item.expiryDate),
              <RowActions key="a" label={IDENTITY_KIND_LABEL[item.kind]} onEdit={sensitive ? () => editDocument(item) : undefined} onDelete={sensitive ? () => remove(IDENTITY_KIND_LABEL[item.kind], "identity-documents", item.id) : undefined} />
            ]
          }))}
        />
      </Panel>

      <Panel id="profile-resume-bank" title="Ngân hàng" onAdd={sensitive ? () => editBank() : undefined} addLabel="Thêm tài khoản ngân hàng">
        <Table
          label="Tài khoản ngân hàng"
          headers={["Số tài khoản", "Tên tài khoản", "Ngân hàng", "Chi nhánh", ""]}
          empty="Chưa có tài khoản ngân hàng."
          rows={records.bankAccounts.map((item) => ({
            key: item.id,
            cells: [
              <>
                {shown(item.accountNumber)} {item.isPrimary ? <small className="employee-record-tag">nhận lương</small> : null}
              </>,
              item.accountName,
              item.bankName,
              item.bankBranch ?? "—",
              <RowActions key="a" label={item.bankName} onEdit={sensitive ? () => editBank(item) : undefined} onDelete={sensitive ? () => removeBank(item) : undefined} />
            ]
          }))}
        />
      </Panel>

      <Panel id="profile-resume-relatives" title="Người thân, người phụ thuộc" onAdd={sensitive ? () => editRelative() : undefined} addLabel="Thêm người thân">
        <Table
          label="Người thân"
          headers={["Họ và tên", "Quan hệ", "Ngày sinh", "CCCD", "Mã số thuế", "Giảm trừ gia cảnh", ""]}
          empty="Chưa có người thân."
          rows={records.relatives.map((item) => ({
            key: item.id,
            cells: [
              item.fullName,
              RELATION_LABEL[item.relation],
              formatDay(item.birthDate),
              shown(item.identityNumber),
              shown(item.taxCode),
              item.isDependent ? `${formatDay(item.dependentFrom)} – ${item.dependentTo ? formatDay(item.dependentTo) : "nay"}` : "Không",
              <RowActions key="a" label={item.fullName} onEdit={sensitive ? () => editRelative(item) : undefined} onDelete={sensitive ? () => remove(item.fullName, "dependents", item.id) : undefined} />
            ]
          }))}
        />
      </Panel>

      <Panel id="profile-resume-qualifications" title="Bằng cấp, chứng chỉ" onAdd={can.canManage ? () => editQualification() : undefined} addLabel="Thêm bằng cấp">
        <Table
          label="Bằng cấp, chứng chỉ"
          headers={["Loại", "Tên", "Nơi cấp", "Chuyên ngành / xếp loại", "Thời gian", ""]}
          empty="Chưa có bằng cấp, chứng chỉ."
          rows={records.qualifications.map((item) => ({
            key: item.id,
            cells: [
              QUALIFICATION_KIND_LABEL[item.kind],
              item.name,
              item.institution ?? "—",
              [item.major, item.grade].filter(Boolean).join(" · ") || "—",
              item.fromDate || item.toDate ? `${formatDay(item.fromDate)} – ${formatDay(item.toDate)}` : "—",
              <RowActions key="a" label={item.name} onEdit={can.canManage ? () => editQualification(item) : undefined} onDelete={can.canManage ? () => remove(item.name, "qualifications", item.id) : undefined} />
            ]
          }))}
        />
      </Panel>

      <Panel id="profile-resume-experiences" title="Kinh nghiệm làm việc" onAdd={can.canManage ? () => editExperience() : undefined} addLabel="Thêm kinh nghiệm">
        <Table
          label="Kinh nghiệm làm việc"
          headers={["Công ty", "Vị trí", "Thời gian", "Người tham chiếu", ""]}
          empty="Chưa có kinh nghiệm làm việc."
          rows={records.experiences.map((item) => ({
            key: item.id,
            cells: [
              item.company,
              item.position ?? "—",
              `${formatDay(item.fromDate)} – ${formatDay(item.toDate)}`,
              [item.reference, item.referencePhone].filter(Boolean).join(" · ") || "—",
              <RowActions key="a" label={item.company} onEdit={can.canManage ? () => editExperience(item) : undefined} onDelete={can.canManage ? () => remove(item.company, "experiences", item.id) : undefined} />
            ]
          }))}
        />
      </Panel>

      {dialog ? <RecordDialog key={dialog.title} spec={dialog} onClose={() => setDialog(null)} /> : null}
    </>
  );
}
