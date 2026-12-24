"use client";

import { useEffect, useId, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import {
  loadContractDraft,
  saveContractDraft,
  discardContractDraft,
  type EditorReply,
  createContractAction,
  getContractGradesAction,
  previewContractCodeAction,
  renewContractAction,
  updateContractAction,
  deleteContractScanAction,
  type ContractInput
} from "@/lib/contract-actions";
import type { ContractFormOptions } from "@/lib/contract-form-options";
import { contractSalaryDateError } from "@/lib/contract-salary-grades";
import { WORK_MODE_OPTIONS, type ContractDetail } from "@/lib/contracts";
import { formatMoney } from "@/lib/salary-profiles";
import { contractToday, contractEnd } from "@/lib/contract-page-rules";
import { formatDay } from "@/lib/employee-records";
import { CaretDown, WarningCircle, MagnifyingGlass, UploadSimple, FileText, X } from "@/lib/icons";
import { scanError, scanTypes, uploadScans } from "@/lib/contract-scans";
import { RequestCloudPicker } from "./request-cloud-picker";
import { SalaryGroupEditor, emptySalaryGroup, salaryGroupsPayload, type SalaryGroupDraft } from "./salary-group-editor";
import css from "./contracts.module.css";
import { ModalDialog } from "@/components/ui/primitives";
import { useScrollToError } from "@/components/ui/use-scroll-to-error";

// CT-03 / CT-04 / CT-05 (Phase 4 task 5), laid out like 1Office's "Tạo mới hợp đồng":
// - create: pick the employee; work terms are filled from the profile;
// - renew ("Tạo mới" on a contract): same employee, starts the day after the current contract ends,
//   which then ends the day before (superseded);
// - edit: retain the employee and send only changed salary periods.

export type ContractFormMode = "create" | "renew" | "edit";

function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function Section({ children, title }: { children: ReactNode; title: string }) {
  const [collapsed, setCollapsed] = useState(false);
  const bodyId = useId();
  return (
    <section className={collapsed ? "personnel-create-section is-collapsed" : "personnel-create-section"}>
      <h2>
        <button
          className="personnel-create-section-toggle"
          type="button"
          aria-controls={bodyId}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((value) => !value)}
        >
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

export function Field({
  as: Element = "label",
  children,
  className,
  label,
  required
}: {
  as?: "div" | "label";
  children: ReactNode;
  className?: string;
  label: string;
  required?: boolean;
}) {
  return (
    <Element className={["personnel-create-field", className].filter(Boolean).join(" ")}>
      <span>
        {label}
        {required ? <sup>*</sup> : null}
      </span>
      {children}
    </Element>
  );
}

export function Select({
  label,
  value,
  options,
  onChange,
  className,
  required,
  placeholder
}: {
  label: string;
  value: string;
  options: { value: string; label: string; description?: string }[];
  onChange: (value: string) => void;
  className?: string;
  required?: boolean;
  placeholder?: string;
}) {
  const choices = !required && value ? [{ value: "", label: "Bỏ chọn" }, ...options] : options;
  return (
    <Field
      as="div"
      className={[className, value && css.filled, (label === "Nhân sự" || label === "Người ký") && css.people]
        .filter(Boolean)
        .join(" ")}
      label={label}
      required={required}
    >
      <FormSelect
        ariaLabel={`Chọn ${label}`}
        creatable
        registeredOnly
        value={value}
        floating
        menuLabel={label}
        options={choices}
        placeholder={placeholder ?? label}
        required={required}
        onValueChange={onChange}
      />
      {(label === "Nhân sự" || label === "Người ký") && <MagnifyingGlass size={20} aria-hidden="true" />}
    </Field>
  );
}

export function DateInput({
  label,
  value,
  onChange,
  required,
  hint
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  hint?: string;
}) {
  return (
    <Field as="div" className={"personnel-create-field--date " + (value ? css.filled : "")} label={label} required={required}>
      <FormDatePicker
        ariaLabel={label}
        value={value}
        floating
        placeholder={hint ?? "dd/mm/yyyy"}
        required={required}
        onValueChange={onChange}
      />
    </Field>
  );
}

type FormState = Omit<ContractInput, "salaryProfiles"> & { employeeId: string };

function initialState(
  mode: ContractFormMode,
  contract: ContractDetail | null,
  presetEmployeeId: string | undefined,
  options: ContractFormOptions
): FormState {
  if (contract) {
    const nextStart = mode === "renew" ? addDays(contract.effectiveEnd ?? contract.startDate, 1) : contract.startDate;
    // Renewing: terms the old contract left empty come from the profile as it is now.
    const profile = mode === "renew" ? options.employees.find((item) => item.id === contract.employee.id) : undefined;
    return {
      employeeId: contract.employee.id,
      jobLevelId: contract.jobLevel?.id ?? "",
      authorizationNumber: contract.authorizationNumber ?? "",
      currencyCode: contract.currencyCode ?? "",
      exchangeRate: contract.exchangeRate ?? "",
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
      note: mode !== "renew" ? (contract.note ?? "") : ""
    };
  }
  const employee = options.employees.find((item) => item.id === presetEmployeeId);
  return {
    employeeId: employee?.id ?? "",
    contractTypeId: "",
    code: "",
    startDate: employee ? contractToday() : "",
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

function ContractCodeField({
  form,
  mode,
  editable,
  onChange
}: {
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
    void previewContractCodeAction(employeeId, contractTypeId, startDate)
      .then((result) => {
        if (active && result) setPreview({ key, code: result.code, pattern: result.pattern });
      })
      .catch(() => {
        /* The server generates the final code even when preview is unavailable. */
      });
    return () => {
      active = false;
    };
  }, [key, employeeId, contractTypeId, startDate]);
  const current = preview?.key === key ? preview : undefined;
  // A preview is never a manual override, even if the sequence changes before submission.
  return (
    <Field label="Mã HĐ" required className={css.filled + " " + css.code}>
      <input
        disabled={!editable}
        title={editable ? undefined : "Mã được quy định tự động, không cho phép sửa"}
        value={!editable && mode !== "edit" ? (current?.code ?? "") : (form.code ?? "")}
        placeholder={(editable && current?.code) || current?.pattern || "Tự sinh khi để trống"}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

function MissingFields({ messages, close }: { messages: string[]; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <ModalDialog ref={dialog} className={css.notice} title="Thông báo" onCloseRequest={close}>
      <ul>
        {messages.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </ModalDialog>
  );
}

function savedGroups(contract: ContractDetail | null) {
  return (contract?.salaryProfiles ?? [])
    .filter((row) => !row.replaced && row.sourceType === "contract" && row.sourceId === contract?.id)
    .map((row, i) => ({
      id: row.id,
      draft: {
        key: -i - 1,
        effectiveFrom: row.effectiveFrom,
        note: row.note ?? "",
        insuranceSalary: row.insuranceSalary == null ? "" : formatMoney(row.insuranceSalary),
        lines: row.lines.map((line, n) => ({
          key: -n - 1,
          kind: line.kind,
          componentId: line.componentId,
          amount: formatMoney(line.amount),
          grade: line.gradeId && line.gradeLevel ? { id: line.gradeId, level: line.gradeLevel, editable: false } : undefined
        }))
      }
    }));
}

export function PersonnelContractCreateBoard({
  levels,
  currencies,
  fromList,
  contract = null,
  mode = "create",
  options,
  presetEmployeeId,
  canSetSalary = false,
  allowCodeEdit = true,
  requireApproval = false
}: {
  levels: { id: string; name: string }[];
  currencies: string[];
  fromList: boolean;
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
  const original = useMemo(() => (mode === "edit" ? savedGroups(contract) : []), [mode, contract]);
  const [salaryGroups, setSalaryGroups] = useState<SalaryGroupDraft[]>(() =>
    original.length ? original.map((item) => item.draft) : [emptySalaryGroup(1, 2, form.startDate)]
  );
  const [missing, setMissing] = useState<string[]>([]);
  const salaryAllowed =
    canSetSalary && (mode !== "edit" || !!(contract?.permissions.canManageSalary && contract.permissions.canViewSalary));
  const [cloud, setCloud] = useState(false);
  const cloudId = useId();
  const [files, setFiles] = useState<File[]>([]);
  const [removedScans, removeScans] = useState<string[]>([]);
  const savedScans = mode === "edit" ? contract?.files?.filter(f => f.purpose === "contract_scan") ?? [] : [];
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const fileInput = useRef<HTMLInputElement | null>(null);
  const errorRef = useScrollToError(error);
  const gradeEmployee = salaryAllowed ? form.employeeId : "";
  const [gradeResponse, setGradeResponse] = useState<{
    employee: string;
    result: Awaited<ReturnType<typeof getContractGradesAction>>;
  }>();
  useEffect(() => {
    if (!gradeEmployee) return;
    let active = true;
    void getContractGradesAction(gradeEmployee)
      .then((result) => {
        if (active) setGradeResponse({ employee: gradeEmployee, result });
      })
      .catch(() => {
        if (active) setGradeResponse({ employee: gradeEmployee, result: { ok: false, error: "Không tải được ngạch bậc lương." } });
      });
    return () => {
      active = false;
    };
  }, [gradeEmployee]);
  const result = gradeResponse?.employee === gradeEmployee ? gradeResponse.result : undefined;
  const loadingGrades = !!gradeEmployee && !result;
  const grades = result?.ok ? result.data.catalog : null;
  const changedPosition = !!grades && result?.ok && (form.positionId || null) !== result.data.positionId;

  const set = (change: Partial<FormState>) => setForm((current) => ({ ...current, ...change }));
  const opts = (items: { id: string; name: string }[]) => items.map((item) => ({ value: item.id, label: item.name }));
  const employeeOptions = useMemo(
    () => options.employees.map((item) => ({ value: item.id, label: `${item.code} - ${item.fullName}` })),
    [options.employees]
  );
  const typeOptions = options.contractTypes
    .filter((type) => type.status === "active")
    .map((type) => ({
      value: type.id,
      label: type.name,
      description: type.durationMonths ? `${type.durationMonths} tháng` : "Không xác định thời hạn"
    }));
  const selectedType = options.contractTypes.find((type) => type.id === form.contractTypeId);
  const endHint =
    !form.endDate && selectedType
      ? selectedType.durationMonths
        ? `Để trống: tự tính ${selectedType.durationMonths} tháng`
        : "Để trống: không thời hạn"
      : "dd/mm/yyyy";

  const chooseEmployee = (employeeId: string) => {
    if (employeeId === form.employeeId) return;
    const employee = options.employees.find((item) => item.id === employeeId);
    setGradeResponse(undefined);
    const startDate = form.startDate || (employee ? contractToday() : "");
    setSalaryGroups([emptySalaryGroup(1, 2, startDate)]);
    set({
      employeeId,
      startDate,
      endDate: form.endDate || contractEnd(startDate, selectedType?.durationMonths),
      departmentId: employee?.departmentId ?? "",
      positionId: employee?.positionId ?? "",
      jobTitleId: employee?.jobTitleId ?? ""
    });
    setTermsKey((value) => value + 1);
  };

  const choosePosition = (positionId: string) => {
    if (positionId === form.positionId) return;
    set({ positionId });
    if (grades)
      setSalaryGroups((groups) =>
        groups.map((group) => ({
          ...group,
          lines: group.lines.map((line) =>
            line.kind === "salary" ? { key: line.key, kind: line.kind, componentId: "", amount: "" } : line
          )
        }))
      );
  };

  const setStart = (value: string) => {
    if (mode !== "edit")
      setSalaryGroups((items) =>
        items.map((g, i) => (!i && (!g.effectiveFrom || g.effectiveFrom === form.startDate) ? { ...g, effectiveFrom: value } : g))
      );
    const oldEnd = contractEnd(form.startDate, selectedType?.durationMonths);
    const auto = !form.endDate || form.endDate === oldEnd;
    set({ startDate: value, ...(auto && { endDate: contractEnd(value, selectedType?.durationMonths) }) });
  };

  const addFiles = (items: FileList | File[] | null) => {
    const batch = Array.from(items ?? []);
    const errors = batch.filter(scanError).map(file => file.name + " – " + scanError(file));
    if (errors.length) setMissing(errors);
    setFiles((current) => [...current, ...batch.filter(file => !scanError(file))]);
  };

  const slot = mode === "create" ? mode : mode + ":" + contract?.id;
  const [editor, setEditor] = useState<EditorReply>();
  const [resume, setResume] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    void loadContractDraft(slot).then((response) => {
      if (!active) return;
      if (response.ok) setEditor(response.data);
      else setNotice("Không tải được bản nháp.");
    });
    return () => {
      active = false;
    };
  }, [slot]);

  const storeDraft = () => {
    if (!form.employeeId) return setMissing(["Nhân sự chưa nhập"]);
    if (removedScans.length) return setError("Hãy hoàn tác gỡ tệp trước khi lưu nháp.");
    if (files.length) return setError("Bản nháp không lưu tệp. Hãy bỏ tệp đính kèm trước khi lưu nháp.");
    if (editor?.draft && !resume) return setError("Hãy mở hoặc xóa bản nháp trước khi lưu bản mới.");
    if (
      salaryAllowed &&
      !result?.ok &&
      salaryGroups.some((g) => g.insuranceSalary || g.note || g.lines.some((l) => l.componentId || l.amount))
    ) {
      return setError("Không lưu được phần lương. Hãy kiểm tra quyền quản lý lương.");
    }
    const content = JSON.stringify({ form, salaryGroups: salaryAllowed && result?.ok ? salaryGroups : undefined });
    setError(null);
    startSaving(async () => {
      const saved = await saveContractDraft({
        slot,
        employeeId: form.employeeId,
        sourceVersion: mode === "create" ? undefined : contract?.updatedAt,
        version: editor?.draft?.version,
        content
      });
      if (!saved.ok) return setError(saved.error);
      setEditor({ draft: saved.data, content });
      setResume(true);
      setNotice("Đã lưu bản nháp");
    });
  };
  const openDraft = () => {
    if (removedScans.length) return setError("Hãy hoàn tác gỡ tệp trước khi mở bản nháp.");
    if (files.length) return setError("Hãy bỏ tệp đính kèm trước khi mở bản nháp.");
    startSaving(async () => {
      const response = await loadContractDraft(slot);
      if (!response.ok) return setError(response.error);
      const item = response.data;
      setEditor(item);
      if (!item.content) return setError("Bản nháp không còn khả dụng.");
      const state = JSON.parse(item.content) as { form: FormState; salaryGroups?: SalaryGroupDraft[] };
      if (state.salaryGroups && !salaryAllowed) return setError("Không còn quyền quản lý lương.");
      setForm(state.form);
      // Restored rows must not reuse the editor's runtime keys (1000 upwards).
      let nextKey = -100000;
      setSalaryGroups(
        state.salaryGroups?.map(
          (g) =>
            original.find((o) => JSON.stringify(o.draft) === JSON.stringify(g))?.draft ?? {
              ...g,
              key: original.some((o) => o.draft.key === g.key) ? g.key : nextKey--,
              lines: g.lines.map((line) => ({ ...line, key: nextKey-- }))
            }
        ) ?? (original.length ? original.map((o) => o.draft) : [emptySalaryGroup(1, 2, state.form.startDate)])
      );
      setTermsKey((k) => k + 1);
      setError(null);
      setResume(true);
      setNotice("Đang sửa bản nháp");
    });
  };
  const discard = () => {
    const stamp = editor?.draft;
    if (!stamp || !window.confirm("Xóa bản nháp hợp đồng này?")) return;
    startSaving(async () => {
      const removed = await discardContractDraft(stamp);
      if (!removed.ok) return setError(removed.error);
      setEditor({ draft: null });
      setResume(false);
      setError(null);
      setNotice("Đã xóa bản nháp");
    });
  };
  const submit = () => {
    setError(null);
    const invalid = [
      !form.employeeId && "Nhân sự chưa nhập",
      !form.contractTypeId && (mode !== "edit" || contract?.contractType.id) && "Tên hợp đồng chưa nhập",
      !form.startDate && "Hiệu lực từ ngày chưa nhập",
      form.endDate && form.endDate < form.startDate && "Hiệu lực đến ngày phải từ ngày bắt đầu trở đi.",
      form.currencyCode && !/^[A-Z]{3}$/.test(form.currencyCode) && "Mã tiền tệ gồm 3 chữ cái.",
      form.exchangeRate && !/^(?!0+(?:\.0+)?$)\d{1,12}(?:\.\d{1,8})?$/.test(form.exchangeRate) && "Tỷ giá phải là số dương."
    ].filter((v): v is string => typeof v === "string" && !!v);
    if (invalid.length) return setMissing(invalid);
    if (
      salaryAllowed &&
      original.some(
        ({ draft }) => !salaryGroups.some((group) => group.key === draft.key && group.effectiveFrom === draft.effectiveFrom)
      )
    ) {
      return setMissing(["Kỳ lương đã lưu cần giữ nguyên ngày áp dụng. Để ngừng một khoản, hãy nhập số tiền 0."]);
    }
    // Salary profiles are complete snapshots. Removing a draft line does not
    // revoke a previous agreement. Only an explicit zero should end the payment.
    const changed = salaryGroups
      .filter((group) => !original.some((item) => item.draft === group))
      .map((group) => {
        const previous = original.find((item) => item.draft.key === group.key)?.draft;
        if (!previous) return group;
        const retained = previous.lines.filter((line) => !group.lines.some((next) => next.componentId === line.componentId));
        return { ...group, lines: [...group.lines, ...retained] };
      });
    const salary = salaryGroupsPayload(salaryAllowed ? changed : []);
    if (!salary.ok) return setError(salary.error);
    const dateError = contractSalaryDateError([
      ...salary.groups,
      ...original.filter((item) => salaryGroups.includes(item.draft)).map((item) => item.draft)
    ]);
    if (dateError) return setError(dateError);
    const periods = salary.groups.map((g) => ({
      ...g,
      previousPeriodId: original.find((item) => item.draft.effectiveFrom === g.effectiveFrom)?.id
    }));
    const input: ContractInput = { ...form, salaryProfiles: periods.length ? periods : undefined };
    if (!allowCodeEdit) delete input.code;
    startSaving(async () => {
      const result =
        mode === "edit" && contract
          ? await updateContractAction(contract.id, input)
          : mode === "renew" && contract
            ? await renewContractAction(contract.id, input)
            : await createContractAction(input);
      if (!result.ok) return setError(result.error);
      if (resume && editor?.draft) {
        const removed = await discardContractDraft(editor.draft);
        if (!removed.ok) window.alert("Đã gửi hợp đồng nhưng chưa xóa được bản nháp. Kiểm tra trước khi gửi lại.");
      }
      if (result.requestId) {
        router.push(("/user/requests/detail?id=" + encodeURIComponent(result.requestId)) as Route);
        return;
      }
      const failed = await uploadScans(result.id, files);
      if (removedScans.length && mode === "edit" && result.id === contract?.id) {
        // Never remove the original when the intended replacement did not upload.
        if (failed.length) failed.push("Đã giữ các tệp cũ vì có tệp chưa tải được.");
        else for (const scan of savedScans.filter(f => removedScans.includes(f.id))) {
          try {
            const deleted = await deleteContractScanAction(scan.id);
            if (!deleted.ok) failed.push(scan.fileName + " – " + deleted.error);
          } catch {
            failed.push("Chưa xác nhận được việc gỡ " + scan.fileName);
          }
        }
      }
      if (failed.length) window.alert("Đã lưu hợp đồng. Kiểm tra các tệp sau trong mục Đính kèm.\n" + failed.join("\n"));
      router.push(`/apps/personnel-contract-contract/view?ID=${result.id}` as Route);
    });
  };

  const title = mode === "edit" ? "Sửa hợp đồng" : mode === "renew" ? "Tạo mới hợp đồng (gia hạn)" : "Tạo mới hợp đồng";

  return (
    <main className={css.createPage + " personnel-profile-create-page personnel-contract-create-page"} aria-label={title}>
      {mode === "renew" && contract ? (
        <p className="contract-form-hint" role="note">
          Gia hạn từ hợp đồng <strong>{contract.code}</strong>: hợp đồng này sẽ kết thúc ngày trước ngày hiệu lực của hợp đồng mới.
        </p>
      ) : null}

      <form
        noValidate
        className="personnel-create-form personnel-contract-create-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {editor?.draft && !resume && (
          <div className={css.resumeDraft}>
            <span>
              {editor.stale ? "Hợp đồng hoặc quyền truy cập đã thay đổi" : "Bản nháp"} ·{" "}
              {new Date(editor.draft.version).toLocaleString("vi-VN")}
            </span>
            {!editor.stale && (
              <button type="button" disabled={saving} onClick={openDraft}>
                Mở bản nháp
              </button>
            )}
            <button type="button" disabled={saving} onClick={discard}>
              Xóa bản nháp
            </button>
          </div>
        )}
        <Section title="Thông tin chung">
          <div className="personnel-create-grid personnel-create-grid--labor-contract">
            {mode === "create" ? (
              <Select
                className="is-wide"
                label="Nhân sự"
                value={form.employeeId}
                options={employeeOptions}
                onChange={chooseEmployee}
                required
                placeholder="Tìm với mã, họ tên..."
              />
            ) : (
              <Field className={"is-wide " + css.filled} label="Nhân sự" required>
                <input
                  value={contract ? `${contract.employee.code} - ${contract.employee.fullName}` : ""}
                  readOnly
                  aria-readonly="true"
                />
              </Field>
            )}
            <ContractCodeField form={form} mode={mode} editable={allowCodeEdit} onChange={(code) => set({ code })} />
            <Select
              className="is-span-2"
              label="Tên hợp đồng"
              value={form.contractTypeId}
              options={typeOptions}
              onChange={(value) => {
                const duration = options.contractTypes.find((type) => type.id === value)?.durationMonths;
                const auto = !form.endDate || form.endDate === contractEnd(form.startDate, selectedType?.durationMonths);
                set({ contractTypeId: value, ...(auto && { endDate: contractEnd(form.startDate, duration) }) });
              }}
              required={mode !== "edit"}
            />
            <div className="personnel-create-terms" key={termsKey}>
              <Select
                className="is-wide"
                label="Phòng ban"
                value={form.departmentId ?? ""}
                options={opts(options.departments)}
                onChange={(value) => set({ departmentId: value })}
              />
              <Select
                className="is-wide"
                label="Vị trí"
                value={form.positionId ?? ""}
                options={opts(options.positions)}
                onChange={choosePosition}
              />
              <Select
                className="is-wide"
                label="Chức vụ"
                value={form.jobTitleId ?? ""}
                options={opts(options.jobTitles)}
                onChange={(value) => set({ jobTitleId: value })}
              />
              <Select
                className="is-wide"
                label="Cấp bậc"
                value={form.jobLevelId ?? ""}
                options={opts(levels)}
                onChange={(jobLevelId) => set({ jobLevelId })}
              />
            </div>
            <Select
              label="Hình thức làm việc"
              value={form.workMode ?? ""}
              options={WORK_MODE_OPTIONS}
              onChange={(value) => set({ workMode: value })}
            />
            <Select
              className="is-span-2"
              label="Nơi làm việc"
              value={form.workplaceId ?? ""}
              options={opts(options.workplaces)}
              onChange={(value) => set({ workplaceId: value })}
            />
            <DateInput label="Hiệu lực từ ngày" value={form.startDate} onChange={setStart} required />
            <DateInput
              label="Hiệu lực đến ngày"
              value={form.endDate ?? ""}
              onChange={(value) => set({ endDate: value })}
              hint={endHint}
            />
            <Field label="Giờ làm việc">
              <input
                value={form.workingHours ?? ""}
                placeholder="40 giờ"
                onChange={(event) => set({ workingHours: event.target.value })}
              />
            </Field>
            <DateInput label="Ngày ký" value={form.signedDate ?? ""} onChange={(value) => set({ signedDate: value })} />
            <Select
              className="is-span-2"
              label="Người ký"
              value={form.signerId ?? ""}
              options={employeeOptions}
              onChange={(value) => set({ signerId: value })}
              placeholder="Người ký"
            />
            <label className={css.digital} title="Chưa kết nối nhà cung cấp ký số">
              <input type="checkbox" disabled />
              Ký số
            </label>
          </div>
        </Section>

        <Section title="Thông tin lương và phụ cấp">
          {mode === "edit" && salaryAllowed && (
            <details open className={css.warning}>
              <summary>
                <WarningCircle size={16} aria-hidden="true" />
                Lưu ý khi xóa dòng Lương &amp; Phụ cấp
                <CaretDown size={16} aria-hidden="true" />
              </summary>
              <ul>
                <li>Khi xóa một dòng lương hoặc phụ cấp khỏi biểu mẫu, bảng lương vẫn dùng mức gần nhất đã lưu cho khoản đó.</li>
                <li>
                  Để ngừng tính khoản này trên bảng lương, hãy giữ dòng và đổi <strong>Số tiền</strong> thành 0 thay vì xóa.
                </li>
              </ul>
            </details>
          )}
          {salaryAllowed &&
            (loadingGrades ? (
              <p role="status">Đang tải thông tin lương…</p>
            ) : result && !result.ok ? (
              <p role="alert">{result.error}</p>
            ) : (
              <>
                {changedPosition && <p role="alert">Cập nhật vị trí trong hồ sơ nhân sự trước khi chọn ngạch bậc cho vị trí mới.</p>}
                <SalaryGroupEditor
                  contractLayout
                  key={form.employeeId}
                  components={options.salaryComponents}
                  gradeCatalog={changedPosition ? { items: [], componentId: null } : grades}
                  groups={salaryGroups}
                  onChange={setSalaryGroups}
                />
              </>
            ))}
          {!salaryAllowed && <p className="contract-form-hint">Nhập lương cần quyền quản lý lương của nhân sự này.</p>}
        </Section>

        <Field className={"personnel-create-note " + css.filled} label="Mô tả">
          <textarea
            value={form.note ?? ""}
            placeholder="Nhập mô tả"
            maxLength={5000}
            onChange={(event) => set({ note: event.target.value })}
          />
        </Field>

        {requireApproval ? (
          <p className="contract-form-hint" role="note">
            Hợp đồng cần được phê duyệt.{" "}
            {mode !== "edit" && (!allowCodeEdit || !form.code) && "Mã hợp đồng được cấp chính thức khi duyệt. "}
            Sau khi duyệt, mở chi tiết hợp đồng và chọn <strong>Thêm tài liệu</strong>.
          </p>
        ) : (
          <div className={css.scanForm}>
          <section
            className="personnel-create-attachment-dropzone"
            aria-label="Đính kèm"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              addFiles(e.dataTransfer.files);
            }}
          >
            <span className="personnel-create-attachment-legend">Đính kèm</span>
            <span className="personnel-create-attachment-icon" aria-hidden="true">
              <UploadSimple size={26} weight="duotone" />
            </span>
            <div className="personnel-create-attachment-content">
              <p title="PDF hoặc ảnh, tối đa 10 MB mỗi tệp">Kéo thả file vào đây để tải lên hoặc</p>
              <div className="personnel-create-attachment-actions">
                <label className="personnel-create-source-button is-primary">
                  <span>CHỌN TỪ MÁY</span>
                  <input
                    ref={fileInput}
                    type="file"
                    accept={scanTypes}
                    multiple
                    onChange={(e) => {
                      addFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="personnel-create-source-button"
                  aria-expanded={cloud}
                  aria-controls={cloudId}
                  onClick={() => setCloud(!cloud)}
                >
                  CHỌN TỪ CLOUD
                </button>
              </div>
              {cloud && (
                <RequestCloudPicker
                  id={cloudId}
                  onClose={() => setCloud(false)}
                  onSelect={(file) => addFiles([file])}
                  disabled={false}
                />
              )}
            </div>
          </section>
          {savedScans.filter(file => !removedScans.includes(file.id)).map(file => (
            <FormScan key={file.id} name={file.fileName} size={file.size} disabled={saving}
              href={"/api/contract-scans/" + contract!.id + "?ids=" + file.id + "&inline=1"}
              remove={() => removeScans(prev => [...prev, file.id])} />
          ))}
          {files.map((file,index) => (
            <FormScan key={index} name={file.name} size={file.size} disabled={saving}
              remove={() => setFiles(prev => prev.filter((_,i) => i !== index))} />
          ))}
          {removedScans.length > 0 && <button type="button" className="secondary-button" disabled={saving}
            onClick={() => removeScans([])}>Hoàn tác gỡ {removedScans.length} tệp</button>}
          </div>
        )}

        <Section title="Trường tùy biến">
          <div className={css.custom}>
            <Field label="Giấy uỷ quyền số">
              <input
                placeholder=" "
                maxLength={200}
                value={form.authorizationNumber ?? ""}
                onChange={(e) => set({ authorizationNumber: e.target.value })}
              />
            </Field>
            <Field label="Mã tiền tệ">
              <input
                list="contract-currencies"
                placeholder="Tìm kiếm"
                maxLength={3}
                value={form.currencyCode ?? ""}
                onChange={(e) => set({ currencyCode: e.target.value.toUpperCase() })}
              />
            </Field>
            <datalist id="contract-currencies">
              {currencies.map((code) => (
                <option key={code} value={code} />
              ))}
            </datalist>
            <Field label="Tỷ giá">
              <input
                inputMode="decimal"
                placeholder=" "
                maxLength={21}
                value={form.exchangeRate ?? ""}
                onChange={(e) => set({ exchangeRate: e.target.value.replace(",", ".") })}
              />
            </Field>
          </div>
        </Section>
        {missing.length > 0 && <MissingFields messages={missing} close={() => setMissing([])} />}
        {mode === "renew" && contract?.effectiveEnd ? (
          <p className="contract-form-hint">Hợp đồng hiện tại kết thúc {formatDay(contract.effectiveEnd)}.</p>
        ) : null}
        {error ? (
          <p className="employee-create-error personnel-create-message" ref={errorRef} role="alert">
            {error}
          </p>
        ) : null}

        <footer className="personnel-create-actionbar">
          <button className="primary-button" disabled={saving || loadingGrades} type="submit">
            {saving ? "ĐANG LƯU" : "CẬP NHẬT"}
          </button>
          <a
            className="secondary-button"
            href={
              contract && !fromList ? `/apps/personnel-contract-contract/view?ID=${contract.id}` : "/apps/personnel-contract-contract"
            }
          >
            HỦY BỎ
          </a>
          <button
            type="button"
            className="secondary-button"
            disabled={!editor || saving || loadingGrades || (!!editor.draft && !resume)}
            onClick={storeDraft}
          >
            LƯU NHÁP
          </button>
          {resume && (
            <button type="button" disabled={saving} className="secondary-button" onClick={discard}>
              Xóa bản nháp
            </button>
          )}
          {notice && <span role="status">{notice}</span>}
        </footer>
      </form>
    </main>
  );
}

function FormScan({name, size, href, remove, disabled}: {
  name: string; size: number; href?: string; remove: () => void; disabled: boolean;
}) {
  const mb = size >= 1024 * 1024;
  const label = name.replace(/\.[^.]+$/, "");
  return <div className={css.formScan}>
    <FileText size={40} weight="duotone" />
    <div title={name}>
      {href ? <a href={href} target="_blank" rel="noreferrer">{label}</a> : <span>{label}</span>}
      <small>{Number((size / (mb ? 1048576 : 1024)).toFixed(2))}{mb ? " MB" : " KB"}</small>
    </div>
    <button title="Xóa đính kèm này" type="button" aria-label={"Bỏ " + name} disabled={disabled} onClick={remove}>
      <X size={14} />
    </button>
  </div>;
}
