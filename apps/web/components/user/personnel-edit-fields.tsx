"use client";

import { useId, useState, type ReactNode } from "react";
import { FormCheckbox, FormDatePicker, FormSelect, type FormSelectOption } from "@/components/ui/form-controls";
import { FormInput, FormTextarea, IconButton } from "@/components/ui/primitives";
import { FieldHint } from "@/components/ui/field-hint";
import { CaretDown, Plus, X } from "@/lib/icons";
import type { EmployeeDirectoryOption, EmployeeDirectoryRecord } from "@/lib/employee-directory-api";
import { employeeEditorTypeOptions } from "@/lib/employee-profile-display";
import type { EmployeeCreateData } from "@/lib/employee-profile-api";
import { PersonnelAddressField } from "./personnel-address-field";
import type { PersonnelIdScan } from "./personnel-id-dialog";
import { EducationLevelSelect } from "./education-level-select";
import { MinimumWageRegionSelect } from "./minimum-wage-region-select";
import css from "./personnel-profile-edit.module.css";

export type EditOptions = EmployeeCreateData & {
  accounts: EmployeeDirectoryOption[];
  workplaces: { id: string; name: string }[];
};
type Fields = { employee: EmployeeDirectoryRecord; options: EditOptions };
type Profile = Record<string, unknown>;

export function EditSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(true);
  return <section className={"personnel-create-section" + (open ? "" : " is-collapsed")}
    onInvalidCapture={() => setOpen(true)}>
    <h2><button type="button" className="personnel-create-section-toggle" aria-controls={id}
      aria-expanded={open} onClick={() => setOpen(!open)}>
      <CaretDown size={15} aria-hidden="true" />{title}
    </button></h2>
    <div className="personnel-create-section-body" id={id} hidden={!open}>{children}</div>
  </section>;
}

function profileText(profile: Profile, key: string) {
  const value = profile[key];
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function choices(items: { id: string; name: string }[]) {
  return items.map(({ id, name }) => ({ value: id, label: name }));
}
function list(items: Record<string, string>) {
  return Object.entries(items).map(([value, label]) => ({ value, label }));
}

const hints: Record<string, string> = {
  code: "Mã định danh nhân sự trong danh sách hồ sơ.",
  attendanceCode: "Mã nhân sự dùng để đối chiếu dữ liệu từ máy chấm công.",
  profileCode: "Mã quản lý hồ sơ của nhân sự."
};

function Field({ name, label, value, type = "text", options, wide, required, currentLabel, maxLength = 512, onSelection }: {
  name: string; label: string; value?: string | number | null; type?: string; options?: FormSelectOption[];
  required?: boolean; wide?: boolean; currentLabel?: string | null; maxLength?: number; onSelection?: (next:string)=>void;
}) {
  const id = useId();
  const raw = String(value ?? "");
  const current = type === "date" ? raw.slice(0, 10) : raw;
  const [selected, setSelected] = useState(current);
  function choose(next:string) {
    setSelected(next);
    onSelection?.(next);
  }
  const control = options || type === "date" || type === "degree";
  const items = options && current && !options.some(item => item.value === current)
    ? [{ value: current, label: currentLabel || current }, ...options] : options;
  return <div className={[css.field, wide && css.wide, control && selected && css.filled].filter(Boolean).join(" ")}>
    <label htmlFor={control ? undefined : id} className={css.caption}>{label}{required && <em> *</em>}</label>
    {hints[name] && <div className={css.hint}><FieldHint label={label} text={hints[name]} /></div>}
    {type === "date" ? <FormDatePicker ariaLabel={label} name={name} floating placeholder={label} required={required}
      value={selected} onValueChange={choose} /> :
      type === "degree" ? <EducationLevelSelect name={name} label={label} value={selected} onValueChange={choose}/> :
      items ? <FormSelect floating ariaLabel={label} name={name} registeredOnly creatable={items.length > 6}
        menuLabel={label} options={items.length ? items : [{value:"unavailable",label:"Không tìm thấy kết quả nào",disabled:true}]} placeholder={label} required={required}
        value={selected} onValueChange={choose}/> :
      type === "textarea" ? <FormTextarea id={id} name={name} defaultValue={current} maxLength={maxLength} placeholder=" " /> :
      <FormInput id={id} name={name} type={type} defaultValue={current} placeholder=" " required={required}
        maxLength={maxLength} min={name === "standardWorkdays" ? 0 : undefined} max={name === "standardWorkdays" ? 31 : undefined}/>}
    {control && selected && !required && <IconButton className={css.clear} label={"Bỏ chọn " + label}
      onClick={() => choose("")}><X size={14}/></IconButton>}
  </div>;
}

export function PersonalFields({ employee: e, options, taxCode, idScan }: Fields & { taxCode: ReactNode; idScan?: PersonnelIdScan }) {
  const p = e.profileData ?? {};
  const val = (key: string) => profileText(p, key);
  const managers = options.managers.filter(m => m.id !== e.id).map(m => ({
    value: m.id, label: m.name, description: [m.code, m.title].filter(Boolean).join(" · ")
  }));
  return <EditSection title="Thông tin cá nhân">
    <div className={css.grid}>
      <div className={css.triple}>
        <Field name="code" label="Mã NS" value={e.code} required />
        <Field name="attendanceCode" label="Mã chấm công" value={e.attendanceCode} />
        <Field name="profileCode" label="Mã hồ sơ" value={val("profileCode")} />
      </div>
      <Field name="salutation" label="Danh xưng" value={val("salutation")} />
      <Field key={"fullName-" + idScan?.revision} name="fullName" label="Họ và tên" value={idScan?.fullName ?? e.fullName} required wide />
      <div className={css.triple}>
        <Field key={"birthDate-" + idScan?.revision} name="birthDate" label="Ngày sinh" value={idScan?.birthDate ?? val("birthDate")} type="date" />
        <Field key={"gender-" + idScan?.revision} name="gender" label="Giới tính" value={idScan?.gender ?? val("gender")} options={list({ female: "Nữ", male: "Nam", other: "Khác" })} />
        <Field name="militaryStatus" label="Nghĩa vụ quân sự" value={val("militaryStatus")} options={list({ completed: "Đã hoàn thành", exempted: "Miễn nghĩa vụ" })}/>
      </div>
      <PersonnelAddressField wide name="birthPlace" label="Nơi sinh" value={val("birthPlace")} />
      <PersonnelAddressField wide key={"hometown-" + idScan?.revision} name="hometown" label="Nguyên quán" value={idScan?.hometown ?? val("hometown")} />
      <PersonnelAddressField key={"nationality-" + idScan?.revision} name="nationality" label="Quốc tịch" value={idScan?.nationality ?? val("nationality")} />
      <Field name="maritalStatus" label="Tình trạng hôn nhân" value={val("maritalStatus")} options={list({single:"Độc thân",married:"Kết hôn"})}/>
      <Field name="ethnicity" label="Dân tộc" value={val("ethnicity") === "kinh" ? "Kinh" : val("ethnicity")} />
      <Field name="religion" label="Tôn giáo" value={val("religion")} />
      {taxCode}
      <Field name="syncCode" label="Mã đồng bộ" value={val("syncCode")} />
      <Field name="generalEducation" label="Trình độ phổ thông" value={val("generalEducation")} options={list({"high-school":"Trung học phổ thông",college:"Cao đẳng",university:"Đại học",master:"Thạc sĩ"})} />
      <Field name="previousExperienceYears" label="Số năm kinh nghiệm trước đây" value={val("previousExperienceYears")} />
      <Field name="major" label="Chuyên ngành" value={val("major")} />
      <Field name="highestEducation" label="Trình độ học vấn cao nhất" type="degree" value={val("highestEducation")} />
      <Field name="managerId" label="Người quản lý trực tiếp" value={e.managerId} currentLabel={e.managerName} options={managers}/>
      <Field name="employeeType" label="Loại lao động" value={e.employeeType} options={employeeEditorTypeOptions(e.employeeType)}/>
      <div className={css.wage}>
        <MinimumWageRegionSelect name="minimumWageRegionId" defaultValue={e.minimumWageRegionId ?? ""} selectedName={e.minimumWageRegion?.name} />
      </div>
      <Field wide name="gpsAttendanceLocation" label="Địa điểm chấm công GPS" value={val("gpsAttendanceLocation")} options={choices(options.workplaces)} />
    </div>
  </EditSection>;
}

export function Contacts({ employee: e, idScan }: Pick<Fields, "employee"> & { idScan?: PersonnelIdScan }) {
  const val = (key: string) => profileText(e.profileData ?? {}, key);
  return <EditSection title="Thông tin liên hệ">
    <div className={css.grid}>
      <Field name="phone" label="Điện thoại" type="tel" value={val("phone")} />
      <Field name="email" label="Email" type="email" value={val("personalEmail") || val("email")} />
      <Field key={"permanentAddress-" + idScan?.revision} name="permanentAddress" label="Thường trú, số nhà, đường" value={idScan?.permanentAddress ?? val("permanentAddress")} />
      <PersonnelAddressField key={"permanentWard-" + idScan?.revision} name="permanentWard" label="Phường xã, Quận huyện, Tỉnh thành" value={idScan?.permanentWard ?? val("permanentWard")} />
      <div className={css.triple}>
        <Field name="permanentWardCode" label="Mã phường xã" value={val("permanentWardCode")} />
        <Field name="permanentWardName" label="Phường xã" value={val("permanentWardName")} />
        <Field name="permanentProvince" label="Tỉnh" value={val("permanentProvince")} />
      </div>
      <Field name="permanentFullAddress" label="Địa chỉ thường trú đầy đủ" value={val("permanentFullAddress")} wide />
      <Field name="currentAddress" label="Chỗ ở hiện nay, số nhà, đường" value={val("currentAddress")} />
      <PersonnelAddressField name="currentWard" label="Phường xã, Quận huyện, Tỉnh thành" value={val("currentWard")} />
      <Field name="workEmail" label="Email công việc" type="email" value={e.workEmail} maxLength={254} />
      <Field name="workPhone" label="Số điện thoại nội bộ" type="tel" value={e.workPhone} maxLength={32} />
    </div>
  </EditSection>;
}

export function Notes({ employee: e, avatar }: Pick<Fields, "employee"> & { avatar: ReactNode }) {
  return <div className={css.grid}>
    <div className={css.wide}>{avatar}</div>
    <Field name="note" label="Ghi chú" type="textarea" value={profileText(e.profileData ?? {}, "note")} maxLength={4000} wide />
  </div>;
}

export function JobFields({ employee: e, options, salaryForm, onPosition }: Fields & { salaryForm: ReactNode; onPosition: (value: string) => void }) {
  const val = (key: string) => profileText(e.profileData ?? {}, key);
  return <EditSection title="Công việc">
    <div className={css.grid}>
      <Field name="departmentId" label="Phòng ban" value={e.departmentId} currentLabel={e.department} options={choices(options.departments)} wide required />
      <Field name="positionId" label="Vị trí" value={e.positionId} currentLabel={e.positionName} options={choices(options.positions)} onSelection={onPosition} wide />
      <Field name="jobTitleId" label="Chức vụ" value={e.jobTitleId} currentLabel={e.jobTitleName} options={choices(options.jobTitles)} wide />
      <Field name="contractRankId" label="Cấp bậc" value={val("contractRankId")} options={choices(options.jobLevels)} wide/>
      <Field name="skillCoefficient" label="Hệ số tay nghề" value={val("skillCoefficient")} wide/>
      <Field name="startDate" label="Ngày vào" value={e.startDate} type="date" required />
      <Field name="officialStartDate" label="Ngày ký HĐLĐ chính thức" value={e.officialStartDate} type="date"/>
      <Field name="workplace" label="Nơi làm việc" value={val("workplace")} options={choices(options.workplaces)} wide />
      <Field name="workMode" label="Hình thức làm việc" value={val("workMode") || "fulltime"}
        options={list({fulltime:"Toàn thời gian",parttime:"Bán thời gian",remote:"Làm việc từ xa"})} wide />
      {salaryForm}
    </div>
  </EditSection>;
}

export function JobSettings({employee: e, options, canLinkAccount, onStatus}: Fields & {canLinkAccount:boolean; onStatus:(next:string)=>void}) {
  return <EditSection title="Cấu hình chấm công và tài khoản">
    <div className={css.grid}>
      <Field name="status" label="Trạng thái" value={e.status} required onSelection={onStatus}
        options={list({active:"Đang làm việc",onboarding:"Đang onboarding",offboarding:"Đang bàn giao",resigned:"Đã nghỉ việc"})}/>
      <Field name="attendanceMode" label="Hình thức chấm công" value={e.attendanceMode ?? "app_and_device"}
        options={list({app_and_device:"App và máy chấm công",device_only:"Chỉ máy chấm công",app_only:"App GPS/Wifi"})}/>
      <Field name="payrollTemplate" label="Bảng lương" value={e.payrollTemplate ?? "office-standard"}
        options={list({"office-standard":"Khối văn phòng",sales:"Kinh doanh",operations:"Vận hành"})}/>
      <Field name="standardWorkdays" label="Công chuẩn" value={e.standardWorkdays ?? 26} type="number"/>
      {canLinkAccount && <Field name="accountId" label="Tài khoản đăng nhập" value={e.accountId}
        currentLabel={e.accountDisplayName ?? e.accountEmail} wide options={choices(options.accounts)}/>}
    </div>
  </EditSection>;
}

export function EndDate({employee, status}: Pick<Fields, "employee"> & {status:string}) {
  const visible = employee.endDate || status === "offboarding" || status === "resigned";
  return <div className={css.grid} hidden={!visible}>
    <Field name="endDate" label="Ngày nghỉ việc" type="date" value={employee.endDate}/>
  </div>;
}

export function HealthFields({profile}: {profile: Profile}) {
  return <div className={css.grid}>
    {Object.entries({birthCount:"Lần sinh", dueDate:"Ngày dự sinh", bloodPressure:"Huyết áp", heartRate:"Nhịp tim",
      height:"Chiều cao",weight:"Cân nặng",bloodType:"Nhóm máu"}).map(([key,label]) =>
      <Field key={key} name={key} label={label} value={profileText(profile,key)} type={key==="dueDate"?"date":"text"} wide={key==="bloodType"} />)}
  </div>;
}

// Preserve the IDs assigned by the original create form, irrespective of display order.
const documents = [[22,"Ảnh 3×4"],[1,"Ảnh cá nhân"],[2,"Bản sao giấy khai sinh"],
  [4,"Bằng cấp, trình độ chuyên môn"],[5,"Bảo hiểm xã hội"],[10,"CMT/Căn cước/HC"],
  [14,"Giấy khám sức khỏe"],[19,"Sơ yếu lý lịch"],[20,"Tạo tài khoản email"]] as const;

export function OnboardingFields({profile}: {profile: Profile}) {
  return <div className={css.checklist}>
    <Field name="onboardingStatus" label="Tình trạng hồ sơ" required value={profileText(profile,"onboardingStatus") || "incomplete"}
      options={list({complete:"Đã nộp đủ", incomplete:"Nộp còn thiếu"})} />
    {documents.map(([id,label]) => <FormCheckbox key={id} name={"onboardingItem"+id}
      defaultChecked={profile["onboardingItem"+id]===true} label={label}/>)}
  </div>;
}

const partyFields = {cardNumber:"Số thẻ",type:"Hình thức",fromDate:"Từ ngày",toDate:"Đến ngày",joinPlace:"Nơi kết nạp",transferPlace:"Nơi điều chuyển"};
type PartyRow = { id:number; data: Record<string,string> };

export function PartyFields({profile}: {profile: Profile}) {
  const [rows, setRows] = useState<PartyRow[]>(() => {
    const items = Array.isArray(profile.partyHistory) ? profile.partyHistory : [];
    return (items.length ? items : [{}]).map((data, id) => ({id, data}));
  });
  const [next,setNext]=useState(rows.length);
  const update=(id:number,key:string,value:string)=> setRows(before=>before.map(row=>row.id!==id ? row :
    {...row,data:{...row.data,[key]:value}}));
  const values = rows.map(row=>Object.fromEntries(Object.entries(row.data).filter(([,value])=>value.trim()))).filter(row=>Object.keys(row).length);
  return <EditSection title="Lịch sử đảng viên">
    <input type="hidden" name="partyHistory" value={JSON.stringify(values)} />
    <div className={css.horizontal}>
      {rows.map(({id,data},index)=><div key={id} className={css.party}>
        {Object.entries(partyFields).map(([key,label])=><div key={key} className="personnel-create-field">
          {index===0 && <span>{label}</span>}
          {key==="type" ? <FormSelect floating ariaLabel={label} menuLabel={label} placeholder="Chọn hình thức" value={data[key] ?? ""}
            options={list({"Đảng viên dự bị":"Đảng viên dự bị","Đảng viên chính thức":"Đảng viên chính thức"})}
            onValueChange={value=>update(id,key,value)}/> : key.endsWith("Date") ?
            <FormDatePicker floating ariaLabel={label} placeholder="dd/mm/yyyy" value={data[key] ?? ""} onValueChange={value=>update(id,key,value)}/> :
            <FormInput aria-label={label} placeholder={"Nhập "+label.toLowerCase()} value={data[key]??""} maxLength={512}
              onChange={event=>update(id,key,event.target.value)}/>}
        </div>)}
        <IconButton label={"Xóa dòng "+(index+1)} onClick={()=>setRows(rows.filter(row=>row.id!==id))}><X size={16}/></IconButton>
      </div>)}
    </div>
    <IconButton className={css.plus} label="Thêm lịch sử đảng viên" disabled={rows.length>=100} onClick={()=>{
      setRows([...rows,{id:next,data:{}}]);setNext(next+1);
    }}><Plus size={16}/></IconButton>
  </EditSection>;
}
