"use client";

import { EmployeeCustomCreateFields } from "@/components/user/employee-custom-create-fields";
import { MinimumWageRegionSelect } from "@/components/user/minimum-wage-region-select";
import { startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import { FormDatePicker, FormSelect, type FormSelectOption } from "@/components/ui/form-controls";
import { Button, FormField, FormInput, ModalDialog } from "@/components/ui/primitives";
import { CheckCircle } from "@/lib/icons";
import {
  updateEmployeeDirectoryAction,
  type EmployeeDirectoryFormState
} from "@/lib/employee-directory-actions";
import type { EmployeeDirectoryData, EmployeeDirectoryRecord, EmployeeManagerOption } from "@/lib/employee-directory-api";
import { employeeEditChanges } from "@/lib/employee-directory-edit";
import { employeeEditorTypeOptions } from "@/lib/employee-profile-display";
import css from "./employee-editor-dialog.module.css";

const initialState: EmployeeDirectoryFormState = { ok: false };

const employeeStatusOptions: FormSelectOption[] = [
  { value: "active", label: "Đang làm việc" },
  { value: "onboarding", label: "Đang onboarding" },
  { value: "offboarding", label: "Đang bàn giao" },
  { value: "resigned", label: "Đã nghỉ việc" }
];

const attendanceModeOptions: FormSelectOption[] = [
  { value: "app_and_device", label: "App và máy chấm công" },
  { value: "device_only", label: "Chỉ máy chấm công" },
  { value: "app_only", label: "App GPS/Wifi" }
];

const payrollTemplateOptions: FormSelectOption[] = [
  { value: "office-standard", label: "Khối văn phòng" },
  { value: "sales", label: "Kinh doanh" },
  { value: "operations", label: "Vận hành" }
];

function toDateInputValue(value?: string | null) {
  if (!value) {
    return "";
  }

  return new Date(value).toISOString().slice(0, 10);
}

function buildOptionList(items: EmployeeDirectoryData["departments"], emptyLabel?: string) {
  const options = items.map((item) => ({
    value: item.id,
    label: item.name,
    description: item.description
  }));

  return emptyLabel ? [{ value: "none", label: emptyLabel }, ...options] : options;
}

export function EmployeeEditorDialog({
  data,
  employee,
  managers,
  onClose
}: {
  data: EmployeeDirectoryData;
  employee: EmployeeDirectoryRecord;
  managers: EmployeeManagerOption[];
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const formId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const initialValues = useRef<FormData | null>(null);
  const [customReady, setCustomReady] = useState(false);
  const [state, formAction, isPending] = useActionState(updateEmployeeDirectoryAction, initialState);
  const departmentOptions = buildOptionList(data.departments);
  const positionOptions = buildOptionList(data.positions, "Chưa gán vị trí");
  const jobTitleOptions = buildOptionList(data.jobTitles, "Chưa gán chức danh");
  const managerOptions = [
    { value: "none", label: "Chưa gán" },
    ...managers
      .filter((manager) => manager.id !== employee.id)
      .map((manager) => ({
        value: manager.id,
        label: manager.fullName,
        description: `${manager.code} · ${manager.title}`
      }))
  ];
  if (employee.managerId && !managerOptions.some((option) => option.value === employee.managerId)) {
    managerOptions.push({ value: employee.managerId, label: employee.managerName ?? "Quản lý hiện tại", description: employee.managerCode ?? "" });
  }
  const accountSource = employee.accountId && !data.accounts.some((account) => account.id === employee.accountId)
    ? [
        {
          id: employee.accountId,
          name: employee.accountDisplayName ?? employee.accountEmail ?? "Tài khoản hiện tại",
          description: employee.accountEmail ?? undefined,
          employeeId: employee.id
        },
        ...data.accounts
      ]
    : data.accounts;
  const accountOptions = [
    { value: "none", label: "Chưa liên kết" },
    ...accountSource
      .filter((account) => !account.employeeId || account.employeeId === employee.id)
      .map((account) => ({
        value: account.id,
        label: account.name,
        description: account.description
      }))
  ];

  useEffect(() => {
    if (formRef.current && !initialValues.current) {
      initialValues.current = new FormData(formRef.current);
      // Its hidden input is disabled until the wage catalog finishes loading.
      initialValues.current.set("minimumWageRegionId", employee.minimumWageRegionId ?? "");
    }
    dialogRef.current?.showModal();
  }, [employee.minimumWageRegionId]);

  useEffect(() => {
    if (state.ok) {
      onClose();
    }
  }, [onClose, state.ok]);

  return (
    <ModalDialog
      className={`employee-directory-dialog ${css.dialog}`}
      ref={dialogRef}
      title="Sửa hồ sơ nhân sự"
      onCloseRequest={() => { if (!isPending) onClose(); }}
      onCancel={(event) => {
        event.preventDefault();
        if (!isPending) onClose();
      }}
    >
      <form
        id={formId}
        ref={formRef}
        className={`account-dialog-form employee-directory-form ${css.form}`}
        aria-label="Thông tin hồ sơ nhân sự"
        tabIndex={0}
        inert={isPending}
        onSubmit={(event) => {
          event.preventDefault();
          if (!customReady || isPending || !initialValues.current) return;
          const changes = employeeEditChanges(initialValues.current, new FormData(event.currentTarget));
          startTransition(() => formAction(changes));
        }}
      >
        <input name="employeeId" type="hidden" value={employee.id} />
        <input name="currentAccountId" type="hidden" value={employee.accountId ?? "none"} />

        <div className="account-dialog-grid">
          <FormField label="Họ và tên">
            <FormInput name="fullName" required minLength={2} defaultValue={employee.fullName} />
          </FormField>
          <FormField label="Mã nhân sự">
            <FormInput name="code" required minLength={2} defaultValue={employee.code} />
          </FormField>
          <FormField label="Phòng ban">
            <FormSelect
              ariaLabel="Chọn phòng ban"
              defaultValue={employee.departmentId}
              menuLabel="Danh sách phòng ban"
              name="departmentId"
              options={departmentOptions}
              placeholder="Chọn phòng ban"
              required
            />
          </FormField>
          <FormField label="Quản lý trực tiếp">
            <FormSelect
              ariaLabel="Chọn quản lý trực tiếp"
              defaultValue={employee.managerId ?? "none"}
              menuLabel="Danh sách quản lý"
              name="managerId"
              options={managerOptions}
              placeholder="Chưa gán"
            />
          </FormField>
          <FormField label="Vị trí chuyên môn">
            <FormSelect
              ariaLabel="Chọn vị trí chuyên môn"
              defaultValue={employee.positionId ?? "none"}
              menuLabel="Danh sách vị trí"
              name="positionId"
              options={positionOptions}
              placeholder="Chọn vị trí"
            />
          </FormField>
          <FormField label="Chức danh/cấp bậc">
            <FormSelect
              ariaLabel="Chọn chức danh"
              defaultValue={employee.jobTitleId ?? "none"}
              menuLabel="Danh sách chức danh"
              name="jobTitleId"
              options={jobTitleOptions}
              placeholder="Chọn chức danh"
            />
          </FormField>
          <FormField label="Trạng thái nhân sự">
            <FormSelect
              ariaLabel="Chọn trạng thái nhân sự"
              defaultValue={employee.status}
              menuLabel="Trạng thái nhân sự"
              name="status"
              options={employeeStatusOptions}
              placeholder="Chọn trạng thái"
            />
          </FormField>
          <FormField label="Phân loại">
            <FormSelect
              ariaLabel="Chọn phân loại nhân sự"
              defaultValue={employee.employeeType ?? ""}
              menuLabel="Phân loại nhân sự"
              name="employeeType"
              options={employeeEditorTypeOptions(employee.employeeType)}
              placeholder="Chọn phân loại"
            />
          </FormField>
          <FormField label="Vùng áp dụng lương tối thiểu"><MinimumWageRegionSelect name="minimumWageRegionId" defaultValue={employee.minimumWageRegionId??""} selectedName={employee.minimumWageRegion?.name}/></FormField>
          <FormField label="Ngày vào làm">
            <FormDatePicker name="startDate" placeholder="Chọn ngày vào làm" required defaultValue={toDateInputValue(employee.startDate)} />
          </FormField>
          <FormField label="Ngày chính thức">
            <FormDatePicker name="officialStartDate" placeholder="Chọn ngày chính thức" defaultValue={toDateInputValue(employee.officialStartDate)} />
          </FormField>
          <FormField label="Ngày nghỉ việc">
            <FormDatePicker name="endDate" placeholder="Chọn ngày nghỉ việc" defaultValue={toDateInputValue(employee.endDate)} />
          </FormField>
          <FormField label="Ảnh đại diện">
            <FormInput name="avatarUrl" type="url" defaultValue={employee.avatarUrl ?? ""} placeholder="https://" />
          </FormField>
        </div>

        <fieldset className="account-dialog-permissions employee-directory-fieldset">
          <legend>Liên hệ công việc (hiển thị trong danh bạ)</legend>
          <div className="account-dialog-grid">
            <FormField label="Email công việc">
              <FormInput name="workEmail" type="email" maxLength={254} defaultValue={employee.workEmail ?? ""} />
            </FormField>
            <FormField label="Số điện thoại nội bộ">
              <FormInput name="workPhone" type="tel" maxLength={32} defaultValue={employee.workPhone ?? ""} />
            </FormField>
          </div>
        </fieldset>

        <fieldset className="account-dialog-permissions employee-directory-fieldset">
          <legend>Cấu hình chấm công & lương</legend>
          <div className="account-dialog-grid">
            <FormField label="Mã chấm công">
              <FormInput name="attendanceCode" defaultValue={employee.attendanceCode ?? ""} />
            </FormField>
            <FormField label="Hình thức chấm công">
              <FormSelect
                ariaLabel="Chọn hình thức chấm công"
                defaultValue={employee.attendanceMode ?? "app_and_device"}
                menuLabel="Hình thức chấm công"
                name="attendanceMode"
                options={attendanceModeOptions}
                placeholder="Chọn hình thức"
              />
            </FormField>
            <FormField label="Bảng lương">
              <FormSelect
                ariaLabel="Chọn bảng lương"
                defaultValue={employee.payrollTemplate ?? "office-standard"}
                menuLabel="Danh sách bảng lương"
                name="payrollTemplate"
                options={payrollTemplateOptions}
                placeholder="Chọn bảng lương"
              />
            </FormField>
            <FormField label="Công chuẩn">
              <FormInput name="standardWorkdays" type="number" min={0} max={31} defaultValue={employee.standardWorkdays ?? 26} />
            </FormField>
          </div>
        </fieldset>

        <fieldset className="account-dialog-permissions employee-directory-fieldset">
          <legend>Liên kết tài khoản</legend>
          <div className="account-dialog-grid">
            <FormField label="Tài khoản đăng nhập" wide>
              <FormSelect
                ariaLabel="Chọn tài khoản đăng nhập"
                defaultValue={employee.accountId ?? "none"}
                menuLabel="Danh sách tài khoản đăng nhập"
                name="accountId"
                options={accountOptions}
                placeholder="Chưa liên kết"
              />
            </FormField>
          </div>
        </fieldset>

        <EmployeeCustomCreateFields
          employeeId={employee.id}
          disabled={isPending}
          onReady={setCustomReady}
        />
      </form>
      {state.error ? <p className="account-dialog-error" role="alert">{state.error}</p> : null}
      <footer className={`account-dialog-actions ${css.footer}`}>
        <Button form={formId} icon={<CheckCircle size={16} weight="duotone" aria-hidden="true" />} disabled={!customReady} isLoading={isPending} type="submit" variant="primary">
          CẬP NHẬT
        </Button>
        <Button onClick={onClose} disabled={isPending} variant="secondary">HỦY BỎ</Button>
      </footer>
    </ModalDialog>
  );
}
