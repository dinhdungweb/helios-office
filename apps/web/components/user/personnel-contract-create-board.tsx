"use client";

import { useEffect, useId, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { createContractAction, getContractGradesAction, previewContractCodeAction, renewContractAction, updateContractAction, uploadContractScanAction, type ContractInput } from "@/lib/contract-actions";
import type { ContractFormOptions } from "@/lib/contract-form-options";
import { contractSalaryDateError } from "@/lib/contract-salary-grades";
import { WORK_MODE_OPTIONS, type ContractDetail } from "@/lib/contracts";
import { formatDay } from "@/lib/employee-records";
import { CaretDown, CheckCircle, Paperclip, UploadSimple, X } from "@/lib/icons";
import { SalaryGroupEditor, emptySalaryGroup, salaryGroupsPayload, type SalaryGroupDraft } from "./salary-group-editor";
import { useScrollToError } from "@/components/ui/use-scroll-to-error";

// CT-03 / CT-04 / CT-05 (Phase 4 task 5), laid out like 1Office's "Tạo mới hợp đồng":
// - create: pick the employee; work terms are filled from the profile;
// - renew ("Tạo mới" on a contract): same employee, starts the day after the current contract ends,
//   which then ends the day before (superseded);
// - edit: everything but the employee and the salary (salary changes go through an appendix).

export type ContractFormMode = "create" | "renew" | "edit";

function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function Section({ children, title }: { children: ReactNode; title: string }) {
  const [collapsed, setCollapsed] = useState(false);
  const bodyId = useId();
  return (
    <section className={collapsed ? "personnel-create-section is-collapsed" : "personnel-create-section"}>
      <h2>
        <button className="personnel-create-section-toggle" type="button" aria-controls={bodyId} aria-expanded={!collapsed} onClick={() => setCollapsed((value) => !value)}>
          <CaretDown size={16} weight="duotone" aria-hidden="true" />
          <span>{title}</span>
        </button>
      </h2>
      <div className="personnel-create-section-body" id={bodyId} hidden={collapsed}>
        {children}
      </div>
    </section>
  );
}

function Field({ as: Element = "label", children, className, label, required }: { as?: "div" | "label"; children: ReactNode; className?: string; label: string; required?: boolean }) {
  return (
    <Element className={["personnel-create-field", className].filter(Boolean).join(" ")}>
      <span>
        {label}
        {required ? " *" : ""}
      </span>
      {children}
    </Element>
  );
}

function Select({ label, value, options, onChange, className, required, placeholder }: { label: string; value: string; options: { value: string; label: string; description?: string }[]; onChange: (value: string) => void; className?: string; required?: boolean; placeholder?: string }) {
  return (
    <Field as="div" className={className} label={label} required={required}>
      <FormSelect ariaLabel={`Chọn ${label}`} defaultValue={value || undefined} floating menuLabel={label} options={options} placeholder={placeholder ?? label} required={required} onValueChange={onChange} />
    </Field>
  );
}

function DateInput({ label, value, onChange, required, hint }: { label: string; value: string; onChange: (value: string) => void; required?: boolean; hint?: string }) {
  return (
    <Field as="div" className="personnel-create-field--date" label={label} required={required}>
      <FormDatePicker ariaLabel={label} defaultValue={value} floating placeholder={hint ?? "dd/mm/yyyy"} required={required} onValueChange={onChange} />
    </Field>
  );
}

type FormState = Omit<ContractInput, "salaryProfiles"> & { employeeId: string };

function initialState(mode: ContractFormMode, contract: ContractDetail | null, presetEmployeeId: string | undefined, options: ContractFormOptions): FormState {
  if (contract && mode !== "create") {
    const nextStart = mode === "renew" ? addDays(contract.effectiveEnd ?? contract.startDate, 1) : contract.startDate;
    // Renewing: terms the old contract left empty come from the profile as it is now.
    const profile = mode === "renew" ? options.employees.find((item) => item.id === contract.employee.id) : undefined;
    return {
      employeeId: contract.employee.id,
      contractTypeId: mode === "renew" ? "" : (contract.contractType.id ?? ""),
      code: mode === "edit" ? (contract.code ?? "") : "",
      startDate: nextStart,
      endDate: mode === "edit" ? (contract.endDate ?? "") : "",
      signedDate: mode === "edit" ? (contract.signedDate ?? "") : "",
      signerId: mode === "edit" ? (contract.signer?.id ?? "") : "",
      departmentId: contract.department?.id ?? profile?.departmentId ?? "",
      positionId: contract.position?.id ?? profile?.positionId ?? "",
      jobTitleId: contract.jobTitle?.id ?? profile?.jobTitleId ?? "",
      workplaceId: contract.workplace?.id ?? "",
      workMode: contract.workMode ?? "",
      workingHours: contract.workingHours ?? "",
      note: mode === "edit" ? (contract.note ?? "") : ""
    };
  }
  const employee = options.employees.find((item) => item.id === presetEmployeeId);
  return {
    employeeId: employee?.id ?? "",
    contractTypeId: "",
    code: "",
    startDate: "",
    endDate: "",
    signedDate: "",
    signerId: "",
    departmentId: employee?.departmentId ?? "",
    positionId: employee?.positionId ?? "",
    jobTitleId: employee?.jobTitleId ?? "",
    workplaceId: "",
    workMode: "",
    workingHours: "",
    note: ""
  };
}

function ContractCodeField({ form, mode, editable, onChange }: {
  form: FormState;
  mode: ContractFormMode;
  editable: boolean;
  onChange: (code: string) => void;
}) {
  const { employeeId, contractTypeId, startDate } = form;
  const [preview, setPreview] = useState<{ key: string; code: string; pattern: string }>();
  const key = mode === "edit" ? "" : JSON.stringify([employeeId, contractTypeId, startDate]);
  useEffect(() => {
    if (!key) return;
    let active = true;
    void previewContractCodeAction(employeeId, contractTypeId, startDate).then(result => {
      if (active && result) setPreview({ key, code: result.code, pattern: result.pattern });
    }).catch(() => { /* The server generates the final code even when preview is unavailable. */ });
    return () => { active = false; };
  }, [key, employeeId, contractTypeId, startDate]);
  const current = preview?.key === key ? preview : undefined;
  // A preview is never a manual override, even if the sequence changes before submission.
  return <Field label="Mã HĐ">
    <input disabled={!editable}
      title={editable ? undefined : "Mã được quy định tự động, không cho phép sửa"}
      value={!editable && mode !== "edit" ? current?.code ?? "" : form.code ?? ""}
      placeholder={(editable && current?.code) || current?.pattern || "Tự sinh khi để trống"}
      onChange={event => onChange(event.target.value)} />
  </Field>;
}

export function PersonnelContractCreateBoard({
  contract = null,
  mode = "create",
  options,
  presetEmployeeId,
  canSetSalary = false,
  allowCodeEdit = true,
  requireApproval = false
}: {
  contract?: ContractDetail | null;
  mode?: ContractFormMode;
  options: ContractFormOptions;
  presetEmployeeId?: string;
  canSetSalary?: boolean;
  allowCodeEdit?: boolean;
  requireApproval?: boolean;
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() => initialState(mode, contract, presetEmployeeId, options));
  // Remounts the uncontrolled selects when the employee (and so the prefilled terms) changes.
  const [termsKey, setTermsKey] = useState(0);
  const [salaryGroups, setSalaryGroups] = useState<SalaryGroupDraft[]>(() => [emptySalaryGroup(1, 2, mode === "renew" ? initialState(mode, contract, presetEmployeeId, options).startDate : "")]);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const fileInput = useRef<HTMLInputElement | null>(null);
  const errorRef = useScrollToError(error);
  const gradeEmployee = canSetSalary && mode !== "edit" ? form.employeeId : "";
  const [gradeResponse, setGradeResponse] = useState<{ employee: string; result: Awaited<ReturnType<typeof getContractGradesAction>> }>();
  useEffect(() => {
    if (!gradeEmployee) return;
    let active = true;
    void getContractGradesAction(gradeEmployee).then(result => {
      if (active) setGradeResponse({ employee: gradeEmployee, result });
    }).catch(() => {
      if (active) setGradeResponse({ employee: gradeEmployee, result: { ok: false, error: "Không tải được ngạch bậc lương." } });
    });
    return () => { active = false; };
  }, [gradeEmployee]);
  const result = gradeResponse?.employee === gradeEmployee ? gradeResponse.result : undefined;
  const loadingGrades = !!gradeEmployee && !result;
  const grades = result?.ok ? result.data.catalog : null;
  const changedPosition = !!grades && result?.ok && (form.positionId || null) !== result.data.positionId;

  const set = (change: Partial<FormState>) => setForm((current) => ({ ...current, ...change }));
  const opts = (items: { id: string; name: string }[]) => items.map((item) => ({ value: item.id, label: item.name }));
  const employeeOptions = useMemo(() => options.employees.map((item) => ({ value: item.id, label: `${item.code} - ${item.fullName}` })), [options.employees]);
  const typeOptions = options.contractTypes.filter((type) => type.status === "active").map((type) => ({ value: type.id, label: type.name, description: type.durationMonths ? `${type.durationMonths} tháng` : "Không xác định thời hạn" }));
  const selectedType = options.contractTypes.find((type) => type.id === form.contractTypeId);
  const endHint = !form.endDate && selectedType ? (selectedType.durationMonths ? `Để trống: tự tính ${selectedType.durationMonths} tháng` : "Để trống: không thời hạn") : "dd/mm/yyyy";

  const chooseEmployee = (employeeId: string) => {
    if (employeeId === form.employeeId) return;
    const employee = options.employees.find((item) => item.id === employeeId);
    setGradeResponse(undefined);
    setSalaryGroups([emptySalaryGroup(1, 2, form.startDate)]);
    set({ employeeId, departmentId: employee?.departmentId ?? "", positionId: employee?.positionId ?? "", jobTitleId: employee?.jobTitleId ?? "" });
    setTermsKey((value) => value + 1);
  };

  const choosePosition = (positionId: string) => {
    if (positionId === form.positionId) return;
    set({ positionId });
    if (grades) setSalaryGroups(groups => groups.map(group => ({
      ...group, lines: group.lines.map(line => line.kind === "salary" ? { key: line.key, kind: line.kind, componentId: "", amount: "" } : line)
    })));
  };

  const submit = () => {
    setError(null);
    if (!form.employeeId) return setError("Chọn nhân sự.");
    if (mode !== "edit" && !form.contractTypeId) return setError("Chọn loại hợp đồng (Tên hợp đồng).");
    if (!form.startDate) return setError("Chọn ngày hiệu lực.");
    const salary = mode === "edit" ? { ok: true as const, groups: [] } : salaryGroupsPayload(salaryGroups);
    if (!salary.ok) return setError(salary.error);
    const dateError = contractSalaryDateError(salary.groups);
    if (dateError) return setError(dateError);
    const input: ContractInput = { ...form, salaryProfiles: salary.groups.length ? salary.groups : undefined };
    if (!allowCodeEdit) delete input.code;
    startSaving(async () => {
      const result =
        mode === "edit" && contract
          ? await updateContractAction(contract.id, input)
          : mode === "renew" && contract
            ? await renewContractAction(contract.id, input)
            : await createContractAction(input);
      if (!result.ok) return setError(result.error);
      if (result.requestId) {
        router.push(("/user/requests/detail?id=" + encodeURIComponent(result.requestId)) as Route);
        return;
      }
      for (const file of files) {
        const body = new FormData();
        body.append("file", file);
        const uploaded = await uploadContractScanAction(result.id, body);
        if (!uploaded.ok) {
          setError(`Đã lưu hợp đồng, nhưng chưa tải lên được ${file.name}: ${uploaded.error}`);
          router.push(`/apps/personnel-contract-contract/view?ID=${result.id}` as Route);
          return;
        }
      }
      router.push(`/apps/personnel-contract-contract/view?ID=${result.id}` as Route);
    });
  };

  const title = mode === "edit" ? "Sửa hợp đồng" : mode === "renew" ? "Tạo mới hợp đồng (gia hạn)" : "Tạo mới hợp đồng";

  return (
    <main className="personnel-profile-create-page personnel-contract-create-page" aria-label={title}>
      {mode === "renew" && contract ? (
        <p className="contract-form-hint" role="note">
          Gia hạn từ hợp đồng <strong>{contract.code}</strong>: hợp đồng này sẽ kết thúc ngày trước ngày hiệu lực của hợp đồng mới.
        </p>
      ) : null}

      <form
        className="personnel-create-form personnel-contract-create-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Section title="Thông tin chung">
          <div className="personnel-create-grid personnel-create-grid--labor-contract">
            {mode === "create" ? (
              <Select className="is-wide" label="Nhân sự" value={form.employeeId} options={employeeOptions} onChange={chooseEmployee} required placeholder="Tìm với mã, họ tên..." />
            ) : (
              <Field className="is-wide" label="Nhân sự" required>
                <input value={contract ? `${contract.employee.code} - ${contract.employee.fullName}` : ""} readOnly aria-readonly="true" />
              </Field>
            )}
            <ContractCodeField form={form} mode={mode} editable={allowCodeEdit} onChange={code => set({ code })} />
            <Select className="is-span-2" label="Tên hợp đồng" value={form.contractTypeId} options={typeOptions} onChange={(value) => set({ contractTypeId: value })} required={mode !== "edit"} />
            <div className="personnel-create-terms" key={termsKey}>
              <Select className="is-wide" label="Phòng ban" value={form.departmentId ?? ""} options={opts(options.departments)} onChange={(value) => set({ departmentId: value })} />
              <Select className="is-wide" label="Vị trí" value={form.positionId ?? ""} options={opts(options.positions)} onChange={choosePosition} />
              <Select className="is-wide" label="Chức vụ" value={form.jobTitleId ?? ""} options={opts(options.jobTitles)} onChange={(value) => set({ jobTitleId: value })} />
            </div>
            <Select label="Hình thức làm việc" value={form.workMode ?? ""} options={WORK_MODE_OPTIONS} onChange={(value) => set({ workMode: value })} />
            <Select className="is-span-2" label="Nơi làm việc" value={form.workplaceId ?? ""} options={opts(options.workplaces)} onChange={(value) => set({ workplaceId: value })} />
            <DateInput label="Hiệu lực từ ngày" value={form.startDate} onChange={(value) => set({ startDate: value })} required />
            <DateInput label="Hiệu lực đến ngày" value={form.endDate ?? ""} onChange={(value) => set({ endDate: value })} hint={endHint} />
            <Field label="Giờ làm việc">
              <input value={form.workingHours ?? ""} placeholder="VD: 08:00 – 17:30" onChange={(event) => set({ workingHours: event.target.value })} />
            </Field>
            <DateInput label="Ngày ký" value={form.signedDate ?? ""} onChange={(value) => set({ signedDate: value })} />
            <Select className="is-span-2" label="Người ký" value={form.signerId ?? ""} options={employeeOptions} onChange={(value) => set({ signerId: value })} placeholder="Người ký phía công ty" />
          </div>
        </Section>

        {mode === "edit" ? (
          <p className="contract-form-hint">Lương của hợp đồng không sửa ở đây: dùng <strong>Phụ lục</strong> để đổi lương từ một ngày, lịch sử lương được giữ nguyên.</p>
        ) : (
          <Section title="Thông tin lương và phụ cấp">
            {canSetSalary && (loadingGrades ? <p role="status">Đang tải thông tin lương…</p>
              : result && !result.ok ? <p role="alert">{result.error}</p>
              : <>
                {changedPosition && <p role="alert">Cập nhật vị trí trong hồ sơ nhân sự trước khi chọn ngạch bậc cho vị trí mới.</p>}
                <SalaryGroupEditor key={form.employeeId} components={options.salaryComponents}
                  gradeCatalog={changedPosition ? { items: [], componentId: null } : grades}
                  groups={salaryGroups} onChange={setSalaryGroups} />
              </>)}
            <p className="contract-form-hint">
              {canSetSalary ? "Để trống: hợp đồng ghi lại mức lương đang áp dụng trong hồ sơ lương vào ngày hiệu lực." : "Hợp đồng ghi lại mức lương đang áp dụng trong hồ sơ lương vào ngày hiệu lực. Nhập lương mới cần quyền quản lý lương."}
            </p>
          </Section>
        )}

        <Field className="personnel-create-note" label="Mô tả">
          <textarea value={form.note ?? ""} placeholder="Nhập mô tả" maxLength={5000} onChange={(event) => set({ note: event.target.value })} />
        </Field>

        {requireApproval ? (
          <p className="contract-form-hint" role="note">
            Hợp đồng cần được phê duyệt. {mode !== "edit" && (!allowCodeEdit || !form.code) && "Mã hợp đồng được cấp chính thức khi duyệt. "}
            Sau khi duyệt, mở chi tiết hợp đồng và chọn <strong>Tải bản scan</strong> trong mục Đính kèm.
          </p>
        ) : <section className="personnel-create-attachment-dropzone" aria-label="Đính kèm">
          <span className="personnel-create-attachment-legend">Đính kèm bản scan</span>
          <span className="personnel-create-attachment-icon" aria-hidden="true">
            <UploadSimple size={26} weight="duotone" />
          </span>
          <div className="personnel-create-attachment-content">
            <p>PDF hoặc ảnh, tối đa 10 MB mỗi tệp</p>
            <div className="personnel-create-attachment-actions">
              <label className="personnel-create-source-button is-primary">
                <Paperclip size={15} weight="duotone" aria-hidden="true" />
                <span>CHỌN TỪ MÁY</span>
                <input ref={fileInput} type="file" accept="application/pdf,image/*" multiple onChange={(event) => setFiles((current) => [...current, ...Array.from(event.target.files ?? [])])} />
              </label>
            </div>
            {files.length ? (
              <ul className="contract-form-files">
                {files.map((file, index) => (
                  <li key={`${file.name}-${index}`}>
                    <span>{file.name}</span>
                    <button type="button" aria-label={`Bỏ ${file.name}`} onClick={() => setFiles((current) => current.filter((_, position) => position !== index))}>
                      <X size={14} weight="duotone" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </section>}

        {mode === "renew" && contract?.effectiveEnd ? <p className="contract-form-hint">Hợp đồng hiện tại kết thúc {formatDay(contract.effectiveEnd)}.</p> : null}
        {error ? <p className="employee-create-error personnel-create-message" ref={errorRef} role="alert">{error}</p> : null}

        <footer className="personnel-create-actionbar">
          <button className="primary-button" disabled={saving || loadingGrades} type="submit">
            <CheckCircle size={16} weight="duotone" aria-hidden="true" />
            {saving ? "ĐANG LƯU" : "CẬP NHẬT"}
          </button>
          <a className="secondary-button" href={contract ? `/apps/personnel-contract-contract/view?ID=${contract.id}` : "/apps/personnel-contract-contract"}>
            HỦY BỎ
          </a>
        </footer>
      </form>
    </main>
  );
}
