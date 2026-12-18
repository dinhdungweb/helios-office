"use client";
import {MinimumWageRegionSelect} from "./minimum-wage-region-select";
import {CertificateTypeSelect} from "./certificate-type-select";
import {EducationLevelSelect} from "./education-level-select";
import {EmployeeCustomCreateFields} from "./employee-custom-create-fields";

import { startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { FormCheckbox, FormDatePicker, FormSelect, formatDateInputValue, type FormSelectOption } from "@/components/ui/form-controls";
import { createEmployeeProfileAction, type EmployeeCreateFormState } from "@/lib/employee-profile-actions";
import { readEmployeeJob } from "@/lib/employee-profile-job";
import { employeeTypeOptions } from "@/lib/employee-profile-display";
import type { EmployeeCreateData } from "@/lib/employee-profile-api";
import { CaretDown, CheckCircle, MagnifyingGlass, Paperclip, Plus, UploadSimple, X } from "@/lib/icons";
import { VN_BANK_OPTIONS } from "@/lib/vn-banks";
import type { SalaryComponent } from "@/lib/salary-profiles";
import type { ContractType } from "@/lib/contracts";
import { SalaryGroupEditor, emptySalaryGroup, salaryGroupsPayload, type SalaryGroupDraft } from "./salary-group-editor";
import { useScrollToError } from "@/components/ui/use-scroll-to-error";

const initialState: EmployeeCreateFormState = { ok: false };

const tabs = [
  { id: "resume", label: "Sơ yếu lý lịch" },
  { id: "contract", label: "Hợp đồng" },
  { id: "health", label: "Sức khỏe" },
  { id: "onboarding", label: "Tiếp nhận" },
  { id: "attachments", label: "Đính kèm" },
  { id: "relations", label: "Đối tượng liên quan" }
] as const;

type PersonnelCreateTabId = (typeof tabs)[number]["id"];

const simpleOptions = {
  gender: [
    { value: "female", label: "Nữ" },
    { value: "male", label: "Nam" },
    { value: "other", label: "Khác" }
  ],
  military: [
    { value: "none", label: "Nghĩa vụ quân sự" },
    { value: "completed", label: "Đã hoàn thành" },
    { value: "exempted", label: "Miễn nghĩa vụ" }
  ],
  marital: [
    { value: "single", label: "Độc thân" },
    { value: "married", label: "Kết hôn" }
  ],
  education: [
    { value: "high-school", label: "Trình độ phổ thông" },
    { value: "college", label: "Cao đẳng" },
    { value: "university", label: "Đại học" },
    { value: "master", label: "Thạc sĩ" }
  ],
  yesNo: [
    { value: "no", label: "Không" },
    { value: "yes", label: "Có" }
  ],
  workModes: [
    { value: "fulltime", label: "Nhân viên Fulltime" },
    { value: "parttime", label: "Nhân viên Parttime" },
    { value: "remote", label: "Làm việc từ xa" }
  ],
  workplaces: [
    { value: "office", label: "Văn phòng" },
    { value: "store", label: "Cửa hàng" },
    { value: "warehouse", label: "Kho vận" }
  ],
  salaryTypes: [
    { value: "salary", label: "Lương" },
    { value: "allowance", label: "Phụ cấp" },
    { value: "bonus", label: "Thưởng" }
  ],
  salaryForms: [
    { value: "fixed", label: "Lương cố định" },
    { value: "hourly", label: "Theo giờ" },
    { value: "commission", label: "Theo doanh số" }
  ],
  // Values match EmployeeRelative.relation.
  relations: [
    { value: "father", label: "Bố" },
    { value: "mother", label: "Mẹ" },
    { value: "spouse", label: "Vợ / chồng" },
    { value: "child", label: "Con" },
    { value: "sibling", label: "Anh chị em" },
    { value: "other", label: "Khác" }
  ],
  studyModes: ["Chính quy", "Tại chức", "Liên thông", "Văn bằng 2", "Từ xa", "Ngắn hạn"].map((label) => ({ value: label, label })),
  passportTypes: ["Phổ thông", "Công vụ", "Ngoại giao"].map((label) => ({ value: label, label })),
  passportPlaces: ["Cục Quản lý xuất nhập cảnh", "Phòng Quản lý xuất nhập cảnh Công an tỉnh", "Cơ quan đại diện Việt Nam ở nước ngoài"].map((label) => ({ value: label, label })),
  partyTypes: ["Đảng viên dự bị", "Đảng viên chính thức"].map((label) => ({ value: label, label })),

} satisfies Record<string, FormSelectOption[]>;

function todayValue() {
  return formatDateInputValue(new Date());
}

function dataOptions<T extends { id: string; name: string }>(items: T[]) {
  return items.map((item) => ({ value: item.id, label: item.name }));
}

function getFieldLabel(label?: string, placeholder?: string) {
  return label ?? placeholder;
}

function TextField({
  className,
  defaultValue,
  label,
  name,
  placeholder,
  required,
  type = "text"
}: {
  className?: string;
  defaultValue?: string;
  label?: string;
  name: string;
  placeholder?: string;
  required?: boolean;
  type?: string;
}) {
  const fieldLabel = getFieldLabel(label, placeholder);

  return (
    <label className={["personnel-create-field", className].filter(Boolean).join(" ")}>
      {fieldLabel ? <span>{fieldLabel}{required ? " *" : ""}</span> : null}
      <input defaultValue={defaultValue} name={name} placeholder={placeholder ?? label} required={required} type={type} />
    </label>
  );
}

function DateField({
  className,
  defaultValue,
  label,
  name,
  placeholder,
  required
}: {
  className?: string;
  defaultValue?: string;
  label?: string;
  name: string;
  placeholder?: string;
  required?: boolean;
}) {
  const fieldLabel = getFieldLabel(label, placeholder);

  return (
    <div className={["personnel-create-field", "personnel-create-field--date", className].filter(Boolean).join(" ")}>
      {fieldLabel ? <span>{fieldLabel}{required ? " *" : ""}</span> : null}
      <FormDatePicker defaultValue={defaultValue} floating name={name} placeholder={placeholder ?? label ?? "dd/mm/yyyy"} required={required} />
    </div>
  );
}

function SelectField({
  className,
  defaultValue,
  label,
  name,
  options,
  placeholder,
  required
}: {
  className?: string;
  defaultValue?: string;
  label?: string;
  name: string;
  options: FormSelectOption[];
  placeholder?: string;
  required?: boolean;
}) {
  const fieldLabel = getFieldLabel(label, placeholder);
  const controlLabel = label || placeholder || name;
  // A catalog refresh can reorder the list or retire the selected item.
  const [selection, setSelection] = useState(defaultValue);
  const available = options.some(option => (option.value ?? option.label) === selection);

  return (
    <div className={["personnel-create-field", className].filter(Boolean).join(" ")}>
      {fieldLabel ? <span>{fieldLabel}{required ? " *" : ""}</span> : null}
      <FormSelect
        ariaLabel={`Chọn ${controlLabel}`}
        value={available ? selection : defaultValue ?? ""}
        onValueChange={setSelection}
        floating
        menuLabel={controlLabel}
        name={name}
        options={options}
        placeholder={placeholder ?? label ?? "Chọn"}
        required={required}
      />
    </div>
  );
}

function SearchField(props: Parameters<typeof TextField>[0]) {
  return (
    <div className="personnel-create-search-field">
      <TextField {...props} />
      <MagnifyingGlass size={18} weight="duotone" aria-hidden="true" />
    </div>
  );
}

function UploadBox({ label, name, wide = false }: { label: string; name: string; wide?: boolean }) {
  return (
    <label className={wide ? "personnel-create-upload is-wide" : "personnel-create-upload"}>
      <span>{label}</span>
      <input name={name} type="file" />
      <strong aria-hidden="true">
        <UploadSimple size={34} weight="duotone" />
      </strong>
    </label>
  );
}

function Section({ children, title }: { children: ReactNode; title: string }) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const contentId = useId();

  return (
    <section className={isCollapsed ? "personnel-create-section is-collapsed" : "personnel-create-section"}>
      <h2>
        <button
          className="personnel-create-section-toggle"
          type="button"
          aria-controls={contentId}
          aria-expanded={!isCollapsed}
          onClick={() => setIsCollapsed((current) => !current)}
        >
          <CaretDown size={16} weight="duotone" aria-hidden="true" />
          <span>{title}</span>
        </button>
      </h2>
      <div className="personnel-create-section-body" id={contentId} hidden={isCollapsed}>
        {children}
      </div>
    </section>
  );
}

function AddRowButton({ label, onClick }: { label: string; onClick?: () => void }) {
  return (
    <button className="personnel-create-add-row" type="button" aria-label={label} title={label} onClick={onClick}>
      <Plus size={17} weight="duotone" aria-hidden="true" />
    </button>
  );
}

type RowName = (field: string) => string;

// A group of rows the user adds with (+) and removes with ×, like 1Office. Fields are named
// `group[rowId][field]`; the column labels show on the first row only (later rows keep them for
// screen readers). Removing every row is allowed: the group is then simply not sent.
function RepeatableRows({
  addLabel,
  children,
  group,
  removeLabel,
  rowClassName
}: {
  addLabel: string;
  children: (name: RowName) => ReactNode;
  group: string;
  removeLabel: string;
  rowClassName: string;
}) {
  const [rows, setRows] = useState<number[]>([0]);
  const nextRow = useRef(1);

  return (
    <>
      {rows.map((rowId, position) => (
        <div className={position > 0 ? `${rowClassName} is-repeat` : rowClassName} key={rowId} role="group" aria-label={`${removeLabel.replace(/^Xóa /, "")} ${position + 1}`}>
          {children((field) => `${group}[${rowId}][${field}]`)}
          <button className="personnel-create-row-remove" type="button" aria-label={`${removeLabel} ${position + 1}`} title={removeLabel} onClick={() => setRows((current) => current.filter((id) => id !== rowId))}>
            <X size={18} weight="duotone" aria-hidden="true" />
          </button>
        </div>
      ))}
      <AddRowButton label={addLabel} onClick={() => setRows((current) => [...current, nextRow.current++])} />
    </>
  );
}

const onboardingItems = [
  "Ảnh cá nhân",
  "Bản sao giấy khai sinh",
  "Bản sao sổ hộ khẩu",
  "Bằng cấp, trình độ chuyên môn",
  "Bảo hiểm xã hội",
  "Cam kết chính thức",
  "Cam kết làm việc",
  "Cam kết tài sản",
  "Cam kết thử việc",
  "CMT/Căn cước/HC",
  "Cơ cấu lương",
  "Đánh giá thử việc",
  "Đề xuất điều chỉnh chức vụ, thu nhập",
  "Giấy khám sức khỏe",
  "Hợp đồng lao động",
  "Information security agreement",
  "Quyết định bổ nhiệm",
  "Quyết định chấm dứt HĐLĐ",
  "Sơ yếu lý lịch",
  "Tạo tài khoản email",
  "Thư mời làm việc"
] as const;

function HealthTab() {
  return (
    <div className="personnel-create-grid personnel-create-grid--health">
      <TextField label="" name="birthCount" placeholder="Lần sinh" />
      <DateField label="" name="dueDate" placeholder="Ngày dự sinh" />
      <TextField label="" name="bloodPressure" placeholder="Huyết áp" />
      <TextField label="" name="heartRate" placeholder="Nhịp tim" />
      <TextField label="" name="height" placeholder="Chiều cao" />
      <TextField label="" name="weight" placeholder="Cân nặng" />
      <TextField className="is-wide" label="" name="bloodType" placeholder="Nhóm máu" />
    </div>
  );
}

function OnboardingTab() {
  return (
    <div className="personnel-create-onboarding-list">
      {onboardingItems.map((item, index) => (
        <FormCheckbox key={item} name={`onboardingItem${index + 1}`} label={item} />
      ))}
    </div>
  );
}

function AttachmentsTab() {
  return (
    <section className="personnel-create-attachment-dropzone" aria-label="Đính kèm">
      <span className="personnel-create-attachment-legend">Đính kèm</span>
      <span className="personnel-create-attachment-icon" aria-hidden="true">
        <UploadSimple size={26} weight="duotone" />
      </span>
      <div className="personnel-create-attachment-content">
        <p>Kéo thả file vào đây để tải lên hoặc</p>
        <div className="personnel-create-attachment-actions">
          <label className="personnel-create-source-button is-primary">
            <Paperclip size={15} weight="duotone" aria-hidden="true" />
            <span>CHỌN TỪ MÁY</span>
            <input name="attachments" type="file" multiple />
          </label>
          <button className="personnel-create-source-button" type="button">
            <UploadSimple size={15} weight="duotone" aria-hidden="true" />
            <span>CHỌN TỪ CLOUD</span>
          </button>
        </div>
      </div>
    </section>
  );
}

function RelatedObjectsTab() {
  return (
    <div className="personnel-create-related-list">
      <RepeatableRows group="related" rowClassName="personnel-create-related-row" addLabel="Thêm đối tượng liên quan" removeLabel="Xóa đối tượng liên quan">
        {(name) => (
          <SelectField
            className="personnel-create-related-select"
            label=""
            name={name("kind")}
            options={[
              { value: "manager", label: "Người quản lý trực tiếp" },
              { value: "mentor", label: "Người hướng dẫn" },
              { value: "employee", label: "Nhân sự liên quan" }
            ]}
            placeholder="Đối tượng liên quan"
          />
        )}
      </RepeatableRows>
    </div>
  );
}

function ContractTab({
  departmentOptions,
  jobError,
  clearJobError,
  jobTitleOptions,
  jobLevelOptions,
  managerOptions,
  positionOptions,
  salaryComponents,
  salaryGroups,
  onSalaryGroupsChange,
  contractTypeOptions,
  canSetSalary
}: {
  contractTypeOptions: FormSelectOption[];
  canSetSalary: boolean;
  departmentOptions: FormSelectOption[];
  jobError: string | null;
  clearJobError: () => void;
  jobTitleOptions: FormSelectOption[];
  jobLevelOptions: FormSelectOption[];
  managerOptions: FormSelectOption[];
  positionOptions: FormSelectOption[];
  salaryComponents: SalaryComponent[];
  salaryGroups: SalaryGroupDraft[];
  onSalaryGroupsChange: (groups: SalaryGroupDraft[]) => void;
}) {
  const manualTitle = !positionOptions.length && !jobTitleOptions.length;
  return (
    <>
      {jobError && <p className="employee-create-error personnel-create-message" role="alert" tabIndex={-1}>{jobError}</p>}
      <Section title="Thông tin chung">
        <div className="personnel-create-grid personnel-create-grid--contract">
          <TextField label="Mã HĐ" name="contractCode" />
          <SelectField label="Loại hợp đồng" name="contractType" options={contractTypeOptions} />
          <SelectField className="is-wide" label="Phòng ban" name="departmentId" options={departmentOptions} defaultValue={departmentOptions[0]?.value} required />
          {positionOptions.length > 0 && (
            <SelectField className="is-wide" label="Vị trí" name="positionId" options={positionOptions} defaultValue={positionOptions[0].value} required={!jobTitleOptions.length} />
          )}
          {jobTitleOptions.length > 0 && (
            <SelectField className="is-wide" label="Chức danh" name="jobTitleId" options={jobTitleOptions} defaultValue={jobTitleOptions[0].value} required={!positionOptions.length} />
          )}
          {manualTitle && (
            <label className="personnel-create-field is-wide">
              <span>Tên công việc *</span>
              <input name="title" placeholder="Nhập tên công việc" aria-required="true" aria-invalid={!!jobError && !!departmentOptions.length} onChange={clearJobError} />
            </label>
          )}
          <SelectField className="is-wide" label="Cấp bậc" name="contractRankId" options={jobLevelOptions} placeholder="Chọn cấp bậc" />
          <TextField className="is-wide" name="skillCoefficient" placeholder="Hệ số tay nghề" />
          <SelectField className="is-wide" name="workplace" options={simpleOptions.workplaces} placeholder="Nơi làm việc" />
          <SelectField className="is-wide" name="workMode" options={simpleOptions.workModes} placeholder="Hình thức làm việc" />
          <DateField label="Hiệu lực từ ngày" name="contractStartDate" />
          <DateField name="contractEndDate" placeholder="Đến ngày" />
          <DateField name="contractSignedDate" placeholder="Ngày ký" />
          <SelectField name="contractSignerId" options={managerOptions} placeholder="Người ký" />
        </div>
        <FormCheckbox className="personnel-create-contract-check" name="isDigitalContract" label="Ký số" />
      </Section>

      <Section title="Thông tin lương và phụ cấp">
        {/* PY-07: each group becomes a salary profile from its date (needs permission.salary.manage). */}
        {canSetSalary ? (
          <SalaryGroupEditor components={salaryComponents} groups={salaryGroups} onChange={onSalaryGroupsChange} />
        ) : (
          <p className="contract-form-hint">Nhập lương khi tạo hồ sơ cần quyền quản lý lương; người có quyền thêm sau ở tab Công việc → Lịch sử lương.</p>
        )}
      </Section>

      <label className="personnel-create-field personnel-create-note">
        <span>Ghi chú</span>
        <textarea name="contractNote" placeholder="Nhập ghi chú" />
      </label>
    </>
  );
}

export function PersonnelProfileCreateBoard({ data, salaryComponents = [], contractTypes = [], canSetSalary = false }: { data: EmployeeCreateData; salaryComponents?: SalaryComponent[]; contractTypes?: ContractType[]; canSetSalary?: boolean }) {
  // CT-08: the contract types of the catalog; the code is sent (the API also accepts the id).
  const contractTypeOptions = contractTypes.filter((type) => type.status === "active").map((type) => ({ value: type.code, label: type.name, description: type.durationMonths ? `${type.durationMonths} tháng` : "Không xác định thời hạn" }));
  const [state, formAction, isPending] = useActionState(createEmployeeProfileAction, initialState);
  const [salaryGroups, setSalaryGroups] = useState<SalaryGroupDraft[]>(() => [emptySalaryGroup(1, 2)]);
  const [salaryError, setSalaryError] = useState<string | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);
  const [customFieldsReady,setCustomFieldsReady]=useState(false);
  const salaryPayload = canSetSalary ? salaryGroupsPayload(salaryGroups) : ({ ok: true, groups: [] } as const);
  const salaryErrorRef = useScrollToError(salaryError);
  const stateErrorRef = useScrollToError(state.error);
  const [activeTab, setActiveTab] = useState<PersonnelCreateTabId>("resume");
  const router = useRouter();
  const departmentOptions = dataOptions(data.departments);
  const positionOptions = dataOptions(data.positions);
  const jobTitleOptions = dataOptions(data.jobTitles);
  const managerOptions = [
    { value: "none", label: "Người quản lý trực tiếp" },
    ...data.managers.map((manager) => ({ value: manager.id, label: `${manager.code} - ${manager.name}` }))
  ];

  useEffect(() => {
    // Stay on the page when some attachments failed so the warning stays visible.
    if (state.ok && state.employeeId && !state.warning) {
      router.push(`/user?customMenu=employee-profile&employeeId=${state.employeeId}`);
    }
  }, [router, state.employeeId, state.ok, state.warning]);

  return (
    <main className="personnel-profile-create-page" aria-label="Tạo mới hồ sơ nhân sự">
      {data.source === "unavailable" ? (
        <section className="account-api-banner admin-user-api-banner" role="status">
          <strong>Chưa kết nối được dữ liệu nhân sự</strong>
          <span>{data.error ?? "Hãy bật API server rồi tải lại trang."}</span>
        </section>
      ) : null}

      <nav className="personnel-create-tabs" aria-label="Nhóm thông tin hồ sơ">
        {tabs.map((tab) => (
          <button className={activeTab === tab.id ? "is-active" : ""} key={tab.id} type="button" onClick={() => setActiveTab(tab.id)}>
            {tab.label}
          </button>
        ))}
      </nav>

      <form
        className="personnel-create-form"
        onSubmit={(event) => {
          // Dispatch manually so React does not reset the draft on a rejected save.
          event.preventDefault();
          if (isPending) return;
          if (!customFieldsReady) { setActiveTab("resume"); return; }
          const form = event.currentTarget;
          const fields = new FormData(form);
          const job = readEmployeeJob(fields);
          if (!job.ok) {
            setActiveTab("contract");
            setJobError(departmentOptions.length ? job.error : "Chưa có phòng ban để chọn. Vui lòng liên hệ quản trị viên để thiết lập phòng ban.");
            requestAnimationFrame(() => {
              const input = form.querySelector<HTMLInputElement>('input[name="title"]');
              const target = departmentOptions.length && input?.getClientRects().length
                ? input : form.querySelector<HTMLElement>('[role="alert"][tabindex="-1"]');
              target?.focus();
              target?.scrollIntoView({ block: "center" });
            });
            return;
          }
          setJobError(null);
          // The salary block is checked here: its state is not made of form fields.
          if (!salaryPayload.ok) {
            setSalaryError(salaryPayload.error);
            setActiveTab("contract");
            return;
          }
          setSalaryError(null);
          startTransition(() => formAction(fields));
        }}
      >
        <input name="salaryProfilesJson" type="hidden" value={salaryPayload.ok ? JSON.stringify(salaryPayload.groups) : "[]"} />
        <input name="status" type="hidden" value="active" />

        <fieldset className="personnel-create-tab-panel" hidden={activeTab !== "resume"}>
        <Section title="Thông tin cá nhân">
          <div className="personnel-create-grid personnel-create-grid--compact">
            <TextField label="Mã NS" name="code" required />
            <TextField name="attendanceCode" placeholder="Mã chấm công" />
            <TextField name="profileCode" placeholder="Mã hồ sơ" />
            <TextField className="is-wide" label="Họ và tên" name="fullName" required />
            <DateField name="birthDate" placeholder="Ngày sinh" />
            <SelectField defaultValue="female" label="Giới tính" name="gender" options={simpleOptions.gender} />
            <SelectField name="militaryStatus" options={simpleOptions.military} placeholder="Nghĩa vụ quân sự" />
            <SearchField className="is-wide" name="birthPlace" placeholder="Nơi sinh" />
            <SearchField className="is-wide" name="hometown" placeholder="Nguyên quán" />
            <SearchField name="nationality" placeholder="Quốc tịch" />
            <SelectField name="maritalStatus" options={simpleOptions.marital} placeholder="Tình trạng hôn nhân" />
            <SelectField name="ethnicity" options={[{ value: "kinh", label: "Dân tộc" }]} placeholder="Dân tộc" />
            <SelectField name="religion" options={[{ value: "none", label: "Tôn giáo" }]} placeholder="Tôn giáo" />
            <TextField name="taxCode" placeholder="Mã số thuế cá nhân" />
            <TextField name="syncCode" placeholder="Mã đồng bộ" />
            <DateField defaultValue={todayValue()} label="Ngày vào" name="startDate" required />
            <DateField name="officialStartDate" placeholder="Ngày ký HĐLĐ chính thức" />
            <SelectField name="generalEducation" options={simpleOptions.education} placeholder="Trình độ phổ thông" />
            <TextField name="previousExperienceYears" placeholder="Số năm kinh nghiệm trước đây" />
            <TextField name="major" placeholder="Chuyên ngành" />
            <SelectField name="highestEducation" options={simpleOptions.education} placeholder="Trình độ học vấn cao nhất" />
            <SelectField name="managerId" options={managerOptions} placeholder="Người quản lý trực tiếp" />
            <SelectField name="employeeType" options={employeeTypeOptions} defaultValue="official" label="Loại lao động" />
            <div className="is-wide"><MinimumWageRegionSelect name="minimumWageRegionId"/></div>
            <SelectField className="is-wide" name="gpsAttendanceLocation" options={[{ value: "none", label: "Địa điểm chấm công GPS" }]} placeholder="Địa điểm chấm công GPS" />
          </div>
        </Section>

        <Section title="Thông tin CMT/CC/CCCD/Hộ chiếu">
          <div className="personnel-create-grid">
            <TextField name="identityNumber" placeholder="Số CC/CCCD/CMT" />
            <DateField name="identityIssuedDate" placeholder="Ngày cấp" />
            <SearchField name="identityIssuedPlace" placeholder="Nơi cấp" />
          </div>
          <div className="personnel-create-upload-grid">
            <UploadBox label="Ảnh CC/CCCD/CMND mặt trước" name="identityFrontImage" />
            <UploadBox label="Ảnh CC/CCCD/CMND mặt sau" name="identityBackImage" />
          </div>
          <div className="personnel-create-grid">
            <SelectField name="passportType" options={simpleOptions.passportTypes} placeholder="Loại hộ chiếu" />
            <TextField name="passportNumber" placeholder="Số hộ chiếu" />
            <DateField name="passportIssuedDate" placeholder="Ngày cấp" />
            <DateField name="passportExpiredDate" placeholder="Ngày hết hạn" />
            <SelectField name="passportIssuedPlace" options={simpleOptions.passportPlaces} placeholder="Nơi cấp" />
          </div>
          <UploadBox label="Ảnh hộ chiếu" name="passportImage" />
        </Section>

        <Section title="Thông tin ngân hàng">
          <RepeatableRows group="bank" rowClassName="personnel-create-grid personnel-create-grid--bank" addLabel="Thêm thông tin ngân hàng" removeLabel="Xóa tài khoản ngân hàng">
            {(name) => (
              <>
                <TextField label="Số tài khoản" name={name("accountNumber")} placeholder="9704723923523" />
                <TextField label="Tên tài khoản" name={name("accountName")} placeholder="NGUYEN VAN A" />
                <div className="personnel-create-field">
                  <span>Ngân hàng</span>
                  <FormSelect ariaLabel="Chọn Ngân hàng" menuLabel="Ngân hàng" name={name("bankName")}
                    options={VN_BANK_OPTIONS} floating creatable registeredOnly placeholder="Chọn ngân hàng" />
                </div>
                <TextField label="Chi nhánh" name={name("bankBranch")} placeholder="Thanh Xuân" />
              </>
            )}
          </RepeatableRows>
        </Section>

        <Section title="Thông tin giấy phép lao động">
          <RepeatableRows group="workPermit" rowClassName="personnel-create-grid personnel-create-grid--permit" addLabel="Thêm giấy phép lao động" removeLabel="Xóa giấy phép lao động">
            {(name) => (
              <>
                <TextField label="Số giấy phép lao động" name={name("number")} placeholder="Nhập số giấy phép lao động" />
                <DateField label="Ngày cấp" name={name("issuedDate")} placeholder="dd/mm/yyyy" />
                <DateField label="Ngày hết hạn" name={name("expiryDate")} placeholder="dd/mm/yyyy" />
              </>
            )}
          </RepeatableRows>
        </Section>

        <Section title="Thông tin Thị Thực/Tạm trú">
          <RepeatableRows group="visa" rowClassName="personnel-create-grid personnel-create-grid--permit" addLabel="Thêm thị thực" removeLabel="Xóa thị thực">
            {(name) => (
              <>
                <TextField label="Số Thị Thực/Tạm trú" name={name("number")} placeholder="Nhập số Thị Thực/Tạm trú" />
                <DateField label="Ngày cấp" name={name("issuedDate")} placeholder="dd/mm/yyyy" />
                <DateField label="Ngày hết hạn" name={name("expiryDate")} placeholder="dd/mm/yyyy" />
              </>
            )}
          </RepeatableRows>
        </Section>

        <Section title="Thông tin liên hệ">
          <div className="personnel-create-grid personnel-create-grid--contact">
            <TextField label="Điện thoại" name="phone" placeholder="Điện thoại" />
            <TextField label="Email" name="email" placeholder="Email" type="email" />
            <TextField name="permanentAddress" placeholder="Thường trú, số nhà, đường" />
            <SearchField name="permanentWard" placeholder="Phường xã, Quận huyện, Tỉnh thành" />
            <TextField name="currentAddress" placeholder="Chỗ ở hiện nay, số nhà, đường" />
            <SearchField name="currentWard" placeholder="Phường xã, Quận huyện, Tỉnh thành" />
          </div>
        </Section>

        <Section title="Liên hệ công việc (hiển thị trong danh bạ)">
          <div className="personnel-create-grid personnel-create-grid--contact">
            <TextField label="Email công việc" name="workEmail" type="email" />
            <TextField label="Số điện thoại nội bộ" name="workPhone" type="tel" />
          </div>
        </Section>

        <Section title="Thông tin gia đình & người phụ thuộc">
          <RepeatableRows group="family" rowClassName="personnel-create-wide-row personnel-create-wide-row--family" addLabel="Thêm người thân" removeLabel="Xóa người thân">
            {(name) => (
              <>
                <SelectField label="Mối quan hệ" name={name("relation")} options={simpleOptions.relations} placeholder="Chọn" />
                <TextField label="Họ và tên" name={name("fullName")} placeholder="Nguyễn Văn A" />
                <DateField label="Ngày sinh" name={name("birthDate")} placeholder="dd/mm/yyyy" />
                <TextField label="Điện thoại" name={name("phone")} placeholder="098..." />
                <TextField label="CMT/Căn cước" name={name("identityNumber")} placeholder="Nhập số" />
                <DateField label="Ngày cấp" name={name("identityIssuedDate")} placeholder="dd/mm/yyyy" />
                <TextField label="Nơi cấp" name={name("identityIssuedPlace")} placeholder="Nhập nơi cấp" />
                <SelectField label="Người phụ thuộc" name={name("isDependent")} options={simpleOptions.yesNo} defaultValue="no" />
                <DateField label="Phụ thuộc từ ngày" name={name("dependentFrom")} placeholder="dd/mm/yyyy" />
                <DateField label="Đến ngày" name={name("dependentTo")} placeholder="dd/mm/yyyy" />
                <TextField label="Mã số thuế" name={name("taxCode")} placeholder="Nhập mã số" />
                <TextField label="Nghề nghiệp" name={name("occupation")} placeholder="Nhập nghề nghiệp" />
              </>
            )}
          </RepeatableRows>
        </Section>

        <Section title="Quá trình học tập">
          <RepeatableRows group="study" rowClassName="personnel-create-wide-row personnel-create-wide-row--study" addLabel="Thêm quá trình học tập" removeLabel="Xóa quá trình học tập">
            {(name) => (
              <>
                <DateField label="Từ ngày" name={name("fromDate")} placeholder="dd/mm/yyyy" />
                <DateField label="Đến ngày" name={name("toDate")} placeholder="dd/mm/yyyy" />
                <SelectField label="Hình thức đào tạo" name={name("mode")} options={simpleOptions.studyModes} placeholder="Chọn hình thức" />
                <TextField label="Chuyên ngành" name={name("major")} placeholder="Nhập chuyên ngành" />
                <div className="personnel-create-field">
                  <span>Trình độ học vấn</span>
                  <EducationLevelSelect name={name("level")} label="Trình độ học vấn" />
                </div>
                <TextField label="Nơi đào tạo" name={name("institution")} placeholder="Nhập nơi đào tạo" />
              </>
            )}
          </RepeatableRows>
        </Section>

        <Section title="Lịch sử đảng viên">
          <RepeatableRows group="party" rowClassName="personnel-create-wide-row personnel-create-wide-row--party" addLabel="Thêm lịch sử đảng viên" removeLabel="Xóa lịch sử đảng viên">
            {(name) => (
              <>
                <TextField label="Số thẻ" name={name("cardNumber")} placeholder="Nhập số thẻ" />
                <SelectField label="Hình thức" name={name("type")} options={simpleOptions.partyTypes} placeholder="Chọn hình thức" />
                <DateField label="Từ ngày" name={name("fromDate")} placeholder="dd/mm/yyyy" />
                <DateField label="Đến ngày" name={name("toDate")} placeholder="dd/mm/yyyy" />
                <TextField label="Nơi kết nạp" name={name("joinPlace")} placeholder="Nhập nơi kết nạp" />
                <TextField label="Nơi điều chuyển" name={name("transferPlace")} placeholder="Nhập nơi điều chuyển" />
              </>
            )}
          </RepeatableRows>
        </Section>

        <Section title="Kinh nghiệm làm việc">
          <RepeatableRows group="experience" rowClassName="personnel-create-wide-row personnel-create-wide-row--experience" addLabel="Thêm kinh nghiệm làm việc" removeLabel="Xóa kinh nghiệm làm việc">
            {(name) => (
              <>
                <DateField label="Từ tháng" name={name("fromDate")} placeholder="dd/mm/yyyy" />
                <DateField label="Đến tháng" name={name("toDate")} placeholder="dd/mm/yyyy" />
                <TextField label="Công ty" name={name("company")} placeholder="Tên công ty" />
                <TextField label="Vị trí" name={name("position")} placeholder="Vị trí" />
                <TextField label="Người tham chiếu" name={name("reference")} placeholder="Họ tên" />
                <TextField label="Điện thoại" name={name("referencePhone")} placeholder="Số điện thoại" />
                <TextField label="Mô tả công việc" name={name("description")} placeholder="Nhập mô tả" />
              </>
            )}
          </RepeatableRows>
        </Section>

        <Section title="Chứng chỉ">
          <RepeatableRows group="certificate" rowClassName="personnel-create-wide-row personnel-create-wide-row--certificate" addLabel="Thêm chứng chỉ" removeLabel="Xóa chứng chỉ">
            {(name) => (
              <>
                <TextField label="Số hiệu chứng chỉ" name={name("number")} placeholder="Nhập số hiệu" />
                <TextField label="Đơn vị ban hành" name={name("issuer")} placeholder="Nhập đơn vị ban hành" />
                <div className="personnel-create-field"><span>Loại chứng chỉ</span><CertificateTypeSelect name={name("typeId")} labelName={name("type")}/></div>
                <TextField label="Phiên bản" name={name("version")} placeholder="Phiên bản" />
                <TextField label="Lần phát hành" name={name("issueRound")} placeholder="Lần phát hành" />
                <DateField label="Ngày hiệu lực" name={name("fromDate")} placeholder="dd/mm/yyyy" />
                <DateField label="Ngày hết hiệu lực" name={name("expiryDate")} placeholder="dd/mm/yyyy" />
                <label className="personnel-create-file-button">
                  Chọn tệp đính kèm
                  <input name="certificateAttachment" type="file" />
                </label>
              </>
            )}
          </RepeatableRows>
          <UploadBox label="Ảnh đại diện" name="avatarImage" />
        </Section>

        <label className="personnel-create-field personnel-create-note">
          <span>Ghi chú</span>
          <textarea name="note" placeholder="Nhập ghi chú" />
        </label>
        <EmployeeCustomCreateFields disabled={isPending} onReady={setCustomFieldsReady} onInvalid={()=>setActiveTab("resume")}/>
        </fieldset>

        <fieldset className="personnel-create-tab-panel" hidden={activeTab !== "contract"}>
          <ContractTab
            departmentOptions={departmentOptions}
            jobError={jobError}
            clearJobError={() => setJobError(null)}
            jobTitleOptions={jobTitleOptions}
            jobLevelOptions={dataOptions(data.jobLevels)}
            managerOptions={managerOptions}
            positionOptions={positionOptions}
            salaryComponents={salaryComponents}
            salaryGroups={salaryGroups}
            onSalaryGroupsChange={setSalaryGroups}
            contractTypeOptions={contractTypeOptions}
            canSetSalary={canSetSalary}
          />
        </fieldset>

        <fieldset className="personnel-create-tab-panel" hidden={activeTab !== "health"}>
          <HealthTab />
        </fieldset>

        <fieldset className="personnel-create-tab-panel" hidden={activeTab !== "onboarding"}>
          <OnboardingTab />
        </fieldset>

        <fieldset className="personnel-create-tab-panel" hidden={activeTab !== "attachments"}>
          <AttachmentsTab />
        </fieldset>

        <fieldset className="personnel-create-tab-panel" hidden={activeTab !== "relations"}>
          <RelatedObjectsTab />
        </fieldset>

        {state.ok && !state.warning ? (
          <p className="employee-create-success personnel-create-message" role="status">
            Đã tạo hồ sơ nhân sự.
          </p>
        ) : null}
        {state.ok && state.warning ? (
          <p className="employee-create-error personnel-create-message" role="alert">
            {state.warning}{" "}
            <a href={`/user?customMenu=employee-profile&employeeId=${state.employeeId}`}>Mở hồ sơ</a>
          </p>
        ) : null}
        {state.error ? (
          <p className="employee-create-error personnel-create-message" ref={stateErrorRef} role="alert">
            {state.error}{" "}
            {state.refreshJobOptions && (
              <button className="text-button" type="button" onClick={() => { setActiveTab("contract"); router.refresh(); }}>
                Tải lại danh sách
              </button>
            )}
          </p>
        ) : null}
        {salaryError ? <p className="employee-create-error personnel-create-message" ref={salaryErrorRef} role="alert">{salaryError}</p> : null}

        <footer className="personnel-create-actionbar">
          <button className="primary-button" disabled={isPending || !customFieldsReady || data.source === "unavailable"} type="submit">
            <CheckCircle size={16} weight="duotone" aria-hidden="true" />
            {isPending ? "ĐANG LƯU" : "CẬP NHẬT"}
          </button>
          <a className="secondary-button" href="/apps/personnel-profile-profile">
            HỦY BỎ
          </a>
        </footer>
      </form>
    </main>
  );
}
