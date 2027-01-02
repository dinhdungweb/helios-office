import { Suspense } from "react";
import { ScrollToCurrent } from "@/components/ui/scroll-to-current";
import { boardIndicators } from "@/lib/personal-profile-actions";
import { getEmployeeCustomValues } from "@/lib/employee-field-actions";
import { AdminOverviewGrid, AdminSkills, ProfileSettings } from "./admin-profile-settings";
import { PersonalInsuranceFields, PersonalContributions } from "./personal-insurance";
import { personalFinance } from "./personal-finance";
import { CompensatoryTables, type MyCompensation } from "./profile-compensatory";
import { AttendanceMetrics, TrainingList, SkillList, AssetList, type OverviewData } from "./personal-indicators";
import { ProfileActivity } from "./profile-activity";
import { ProfileAssignments, InsuranceAction } from "./profile-assignments";
import { ProfileTimeline, ProfileContracts, InsuranceColumns } from "./profile-work";
import { ProfilePay,type Payment } from "./profile-pay";
import {profileData} from "./profile-data";
import {leaveReportRequest} from "@/lib/leave-report-api";
import {getInsuranceData} from "@/lib/contract-actions";
import {PeriodTable,Usage,type PersonalReport} from "../attendance/personal-leave";
import css from "./profile-detail.module.css";
import { ImportedHistory, readHistory, HistoryPanels } from "./imported-history";
import {formatMinimumWageAmount} from "@/lib/minimum-wage-format";
import { employeeGenderLabel, employeeJobTitleLabel, employeeLoginLabel, employeePositionLabel, employeeTypeLabel } from "@/lib/employee-profile-display";
import {EmployeeEmploymentStatusButton} from "./employee-employment-status";
import {
  ArrowSquareOut,
  Check,
  Clock,
  CurrencyDollar,
  EnvelopeSimple,
  FileText,
  GenderMale,
  Heart,
  HouseLine,
  Medal,
  Minus,
  Money,
  Package,
  PencilSimple,
  Phone,
  Star,
  ThumbsDown,
  UserCircle,
  Wallet
} from "@/lib/icons";
import type { Icon } from "@/lib/icons";
import type { ReactNode } from "react";
import { CollapseButton } from "@/components/user/collapse-button";
import { CONTRACT_STATUS_LABEL, type ContractSummary } from "@/lib/contracts";
import { Badge } from "@/components/ui/badge";
import type { EmployeeDirectoryRecord } from "@/lib/employee-directory-api";
import { EmployeeDocumentsPanel } from "@/components/user/employee-documents-panel";
import { EmployeeAuditHistory } from "@/components/user/employee-audit-history";
import type { EmployeeAuditResult } from "@/lib/employee-audit-api";
import resumeStyle from "./resume.module.css";
import { ResumeActions } from "./resume-actions";
import { ResumeImages, ResumeTables } from "./resume-panels";
import { resumeEmail, resumeExperience } from "@/lib/resume-display";
import { fixedHrOptions } from "@/lib/attendance-template-hr-fields";
import { EmployeeCustomFieldsPanel } from "@/components/user/employee-custom-fields-panel";
import { EmployeeRewardsPanel } from "@/components/user/employee-rewards-panel";
import { EmployeeDisciplinesPanel } from "@/components/user/employee-disciplines-panel";
import { EmployeeWelfarePanel } from "@/components/user/employee-welfare-panel";
import { formatDay, shown, type EmployeeRecords } from "@/lib/employee-records";
import type { EmployeeRewardsResult } from "@/lib/employee-rewards";
import type { EmployeeDisciplinesResult } from "@/lib/employee-disciplines";
import type { EmployeeWelfareResult } from "@/lib/employee-welfare";
import type { SalaryComponent, SalaryHistory } from "@/lib/salary-profiles";
import { ProfileSalaryMenu } from "./role-salary-dialog";
import type { WorkHistory } from "@/lib/work-history";

type ProfileInfoRow = {
  label: string;
  value: string;
  icon: Icon;
  variant?: "phone";
};

import {getReceiptsAction} from "@/lib/personnel-category-actions";
import {ReceiptQuick} from "./receipt-fields";
import receiptCss from "./receipt-fields.module.css";

function ProfileStatusBadge({ children }: { children: ReactNode }) {
  return (
    <Badge className="profile-status-pill" tone="success">
      {children}
    </Badge>
  );
}

type AwarenessRow = {
  label: string;
  total: string;
  average: string;
};

type FinanceRow = {
  label: string;
  value?: string;
  icon: Icon;
  tone: "success" | "purple" | "info" | "danger";
};

type DisciplineItem = {
  title: string;
  meta: string;
  note?: string;
  status: "approved" | "warning";
};

export type ProfileTabKey = "overview" | "resume" | "work" | "benefit" | "allowance" | "furlough" | "compensatory";

type ProfileTabItem = {
  key: ProfileTabKey | "audit";
  label: string;
};

const profileTabs: ProfileTabItem[] = [
  { key: "overview", label: "Thông tin chung" },
  { key: "resume", label: "Sơ yếu lý lịch" },
  { key: "work", label: "Công việc & Hợp đồng" },
  { key: "allowance", label: "Lương & Phụ cấp" },
  { key: "furlough", label: "Thông tin phép" },
  { key: "benefit", label: "Bảo hiểm & Phúc lợi" }
];

const profileRows: ProfileInfoRow[] = [
  { label: "Email", value: "Dungmaster7@gmail.com", icon: EnvelopeSimple },
  { label: "Điện thoại", value: "0904521145", icon: Phone, variant: "phone" },
  { label: "Ngày sinh", value: "10/10/1998", icon: Clock },
  { label: "Nguyên quán", value: "--", icon: HouseLine },
  { label: "Giới tính", value: "Nam", icon: GenderMale },
  { label: "Hôn nhân", value: "Độc thân", icon: Star },
  { label: "Tài khoản HOffice", value: "--", icon: UserCircle }
];

function profileValue(employee: EmployeeDirectoryRecord | undefined, key: string) {
  const value = employee?.profileData?.[key];
  return typeof value === "string" && value.trim() ? value : "--";
}

function formatProfileDate(value?: string | null) {
  if (!value) return "--";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("vi-VN", {day:"2-digit", month:"2-digit",year:"numeric",timeZone:"Asia/Ho_Chi_Minh"}).format(date);
}

const maritalLabels: Record<string, string> = { single: "Độc thân", married: "Đã kết hôn" };

function profileStatusLabel(status?: EmployeeDirectoryRecord["status"],employment?:EmployeeDirectoryRecord["employmentStatus"]) {
  if(employment?.label)return employment.label;
  if (status === "resigned") {
    return "Nghỉ việc";
  }

  if (status === "offboarding") {
    return "Đang offboarding";
  }

  if (status === "onboarding") {
    return "Đang onboarding";
  }

  return "Đang làm việc";
}

function employeeProfileRows(employee?: EmployeeDirectoryRecord): ProfileInfoRow[] {
  if (!employee) {
    return profileRows;
  }

  return [
    { label: "Email", value: resumeEmail(employee.profileData, employee.accountEmail), icon: EnvelopeSimple },
    { label: "Điện thoại", value: profileValue(employee, "phone"), icon: Phone, variant: "phone" },
    { label: "Ngày sinh", value: formatProfileDate(profileValue(employee, "birthDate") === "--" ? null : profileValue(employee, "birthDate")), icon: Clock },
    { label: "Nguyên quán", value: profileValue(employee, "hometown"), icon: HouseLine },
    { label: "Giới tính", value: employeeGenderLabel(employee.profileData?.gender), icon: GenderMale },
    { label: "Hôn nhân", value: maritalLabels[profileValue(employee, "maritalStatus")] ?? profileValue(employee, "maritalStatus"), icon: Star },
    { label: "Tài khoản HOffice", value: employeeLoginLabel(employee), icon: UserCircle }
  ];
}

function profileTabHref(tabKey: ProfileTabItem["key"], employee?: EmployeeDirectoryRecord, isSelf = false) {
  const params = new URLSearchParams();

  if (employee && !isSelf) {
    params.set("customMenu", "employee-profile");
    params.set("employeeId", employee.id);
  } else {
    params.set("customMenu", "user-board-profile");
  }

  if (tabKey !== "overview") {
    params.set("tab", tabKey);
  }

  return `/user?${params.toString()}`;
}

const awarenessRows: AwarenessRow[] = [
  { label: "Ngày công", total: "676.01 công", average: "21.8" },
  { label: "Đi muộn", total: "128 lần", average: "4.1" },
  { label: "Về sớm", total: "3 lần", average: "0.1" },
  { label: "Xin nghỉ", total: "56 lần", average: "1.8" },
  { label: "Tăng ca", total: "6 giờ", average: "0.2" }
];

const financeRows: FinanceRow[] = [
  { label: "Số lương / ngày", value: "358,238 đ", icon: CurrencyDollar, tone: "success" },
  { label: "Số lương / tháng", value: "10,747,140 đ", icon: Wallet, tone: "purple" },
  { label: "Tổng doanh số", value: "0 đ", icon: Money, tone: "info" },
  { label: "Doanh số / lương (ROI)", icon: Clock, tone: "danger" }
];

const disciplineItems: DisciplineItem[] = [
  {
    title: "Quyết định điều chỉnh lương",
    meta: "Quyết định: 01/04/2024",
    status: "approved"
  },
  { title: "HĐQT phạt", meta: "Ngày tạo: 22/11/2024", status: "warning" },
  { title: "HĐQT phạt", meta: "Ngày tạo: 04/03/2025", status: "warning" },
  { title: "HĐQT phạt", meta: "Ngày tạo: 10/04/2025", status: "warning" },
  {
    title: "Mắc lỗi nghiêm trọng trong công việc",
    meta: "Ngày tạo: 06/11/2025",
    status: "warning"
  },
  {
    title: "Mắc lỗi nghiêm trọng trong công việc",
    meta: "Ngày tạo: 31/12/2025",
    note: "Ghi chú: sửa sai gio hàng Global",
    status: "warning"
  },
  { title: "Không đeo thẻ/đeo sai cách", meta: "Ngày tạo: 13/04/2026", status: "warning" }
];

const healthRows = [
  { label: "Huyết áp", value: "--", unit: "mmHg" },
  { label: "Nhịp tim", value: "--", unit: "Nhịp/phút" },
  { label: "Nhóm máu", value: "--", unit: "--" },
  { label: "Chiều cao", value: "--", unit: "cm" },
  { label: "Cân nặng", value: "--", unit: "kg" }
];

const resumeInfoFields = [
  { label: "Dân tộc", value: "Kinh" },
  { label: "Tôn giáo", value: "Không" },
  { label: "Nơi sinh", value: "--" },
  { label: "Nguyên quán", value: "--" },
  { label: "Chỗ ở hiện nay", value: "Thôn 4, Quảng Nhân, Quảng Xương, Thanh Hóa" },
  { label: "Thường trú", value: "Quảng Xương, Thanh Hóa" },
  { label: "Quốc tịch", value: "Việt Nam" },
  { label: "Mã số thuế cá nhân", value: "--" },
  { label: "Loại lao động", value: "--" },
  { label: "Ngân hàng", value: "DANG DINH DUNG, 19031961799019" },
  { label: "Vùng áp dụng lương tối thiểu", value: "--" },
  { label: "Trình độ phổ thông", value: "--" },
  { label: "Số năm kinh nghiệm trước đây", value: "--" },
  { label: "Số năm kinh nghiệm hiện tại", value: "3.3" },
  { label: "Chuyên ngành", value: "--" },
  { label: "Trình độ học vấn cao nhất", value: "--" },
  { label: "Tình trạng hôn nhân", value: "Độc thân" },
  { label: "Nghĩa vụ quân sự", value: "Không phải đi" },
  { label: "Ghi chú", value: "--" }
];

const identityFields = [
  { label: "Số CMT/CC/CCCD", value: "038098015468" },
  { label: "Ngày cấp, nơi cấp CMT/CC/CCCD", value: "12/08/2021" },
  { label: "Số hộ chiếu", value: "--" },
  { label: "Loại hộ chiếu", value: "--" },
  { label: "Ngày cấp, nơi cấp hộ chiếu", value: "--" },
  { label: "Ngày hết hạn", value: "--" }
];

const bankRows = [
  {
    accountNumber: "19031961799019",
    accountName: "DANG DINH DUNG",
    bankName: "--",
    branch: "--"
  }
];

function ProfilePanel({
  children,
  title,
  action,
  id
}: {
  children: ReactNode;
  title: string;
  action?: ReactNode;
  id: string;
}) {
  return (
    <section className="employee-profile-panel" aria-labelledby={id}>
      <header className="employee-profile-panel-header">
        <h2 id={id}>{title}</h2>
        {action ?? (
          <CollapseButton label={title} />
        )}
      </header>
      {children}
    </section>
  );
}

function InfoCard({ employee }: { employee?: EmployeeDirectoryRecord }) {
  const rows = employeeProfileRows(employee);
  const fullName = employee?.fullName ?? "Đặng Đình Dũng";
  const title = employee ? employeeJobTitleLabel(employee) : "Nhân viên Fulltime";
  const position = employee ? employeePositionLabel(employee) : "Web";
  const department = employee?.department ?? "Phòng MKT";
  const employeeCode = employee?.code ?? "SRG-035/VP.23";
  const status = profileStatusLabel(employee?.status,employee?.employmentStatus);

  return (
    <section className="employee-profile-panel employee-profile-info-panel" aria-labelledby="employee-profile-info">
      <h2 className="sr-only" id="employee-profile-info">
        Thông tin nhân sự
      </h2>
      <div className="employee-profile-info">
        <div className="employee-profile-person">
          <div className="employee-profile-avatar" aria-hidden="true">
            <UserCircle size={78} weight="duotone" />
          </div>
          <div>
            <h2>{fullName}</h2>
            <p>{title === "--" ? position : title}</p>
            <p>{position !== "--" && title !== "--" ? `${position} • ` : ""}{department}</p>
          </div>
        </div>

        <div className="employee-profile-meta">
          <span>{employeeCode}</span>
          <ProfileStatusBadge>{status}</ProfileStatusBadge>
        </div>

        <dl className="employee-profile-detail-list">
          {rows.map((row) => (
            <div key={row.label}>
              <dt>
                <row.icon size={17} weight="duotone" aria-hidden="true" />
                {row.label}
              </dt>
              <dd>
                <span className={row.variant === "phone" ? "profile-phone-pill" : undefined}>{row.value}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function WorkHistoryPanel({ employee, self }: { employee?: EmployeeDirectoryRecord; self: boolean }) {
  const contract = employee?.contracts?.[0];
  return (
    <ProfilePanel
      title="Quá trình làm việc"
      id="employee-work-history"
      action={
        <div className="employee-profile-panel-actions">
          {employee && <a className="icon-button" href={profileTabHref("work",employee,self)} aria-label="Xem quá trình làm việc"><ArrowSquareOut size={16}/></a>}
          <CollapseButton label="quá trình làm việc" />
        </div>
      }
    >
      <div className="profile-work-timeline">
        <div className="profile-work-node">
          <span className="profile-work-dot">
            <Clock size={15} weight="duotone" aria-hidden="true" />
          </span>
          <div className="profile-work-content">
            <header>
              <h3>{employee?.positionName ?? employee?.title ?? "--"}</h3>
              <ProfileStatusBadge>{profileStatusLabel(employee?.status,employee?.employmentStatus)}</ProfileStatusBadge>
            </header>

            <article className="profile-work-card">
              <div>
                <h4>
                  {contract ? (contract.displayName ?? contract.contractType?.name ?? contract.type) : "Chưa có hợp đồng"}
                  <ArrowSquareOut size={15} weight="duotone" aria-hidden="true" />
                </h4>
                <time dateTime={contract?.startDate}>{formatProfileDate(contract?.startDate)}</time>
              </div>
              <p>{contract?.code ?? profileValue(employee, "contractCode")} • {contract ? (contract.contractType?.name ?? contract.type) : "--"} • {employee?.jobTitleName ?? "--"}</p>
              <p className="profile-breadcrumb">Helios › {employee?.department ?? "--"}</p>
            </article>

            <article className="profile-work-card">
              <div>
                <h4>Ngày bắt đầu làm việc</h4>
                <time dateTime={employee?.startDate}>{formatProfileDate(employee?.startDate)}</time>
              </div>
              <p>{employeeTypeLabel(employee)}</p>
              <p className="profile-breadcrumb">Helios › {employee?.department ?? "--"}</p>
            </article>
          </div>
        </div>
      </div>
    </ProfilePanel>
  );
}

async function OnboardingPanel({ employee,canEdit }: { employee?: EmployeeDirectoryRecord;canEdit:boolean }) {
  const receipts=await getReceiptsAction();
  const title="Tiến trình tiếp nhận hồ sơ";
  return <ProfilePanel title={title} id="profile-onboarding" action={<div className="employee-profile-panel-actions">
    {canEdit&&employee&&receipts.ok&&<ReceiptQuick employee={employee} receipts={receipts}/>}
    <CollapseButton label={title} />
  </div>}>
    <div className="profile-checklist" role="list" aria-label="Hồ sơ đã tiếp nhận">
      {!receipts.ok?<p role="alert">{receipts.error}</p>:!receipts.data.items.length?<span>Chưa có thủ tục tiếp nhận.</span>:
        [...receipts.data.items].sort((a,b)=>a.name.localeCompare(b.name,"en",{sensitivity:"base"})).map(({code,name,attachment})=>{
          const flag=employee?.profileData?.["onboardingItem"+code];
          const done=flag===true||flag==="on";
          const date=employee?.profileData?.["onboardingDate"+code];
          const StatusIcon = done ? Check : Minus;
          return <div key={code} className="profile-check-row" role="listitem" aria-label={name+(done?" đã nhận":" chưa nhận")} title={done?"Đã nhận":"Chưa nhận"}>
            <StatusIcon size={17} weight="regular" aria-hidden="true"/>
            <span className={receiptCss.meta}>{name}
              {done&&typeof date==="string"&&<time dateTime={date}>{date.split("-").reverse().join("/")}</time>}
              {done&&attachment&&employee?.documents?.filter(doc=>doc.fieldName==="onboardingFile"+code||doc.receiptFields?.includes("onboardingFile"+code)).map(doc=>
                <a key={doc.id} href={"/api/employees/"+employee.id+"/documents/"+doc.id}>{doc.fileName}</a>)}
            </span>
          </div>;
        })}
    </div>
  </ProfilePanel>;
}

function AwarenessPanel({ employee }: { employee?: EmployeeDirectoryRecord }) {
  const rows = employee ? awarenessRows.map((row) => ({ ...row, total: "--", average: "--" })) : awarenessRows;
  return (
    <ProfilePanel title="Ý thức làm việc" id="profile-awareness">
      <div className="profile-awareness-table" role="table" aria-label="Chỉ số ý thức làm việc">
        <div role="row" className="profile-awareness-head">
          <span role="columnheader">Chỉ số</span>
          <span role="columnheader">Tổng số</span>
          <span role="columnheader">TB Cá nhân / tháng</span>
        </div>
        {rows.map((row) => (
          <div role="row" className="profile-awareness-row" key={row.label}>
            <span role="cell">{row.label}</span>
            <span role="cell" className="profile-metric-pill">
              {row.total}
            </span>
            <span role="cell" className="profile-metric-pill">
              {row.average}
            </span>
          </div>
        ))}
      </div>
    </ProfilePanel>
  );
}

function WorkEffectPanel({ employee, performance }: { employee?: EmployeeDirectoryRecord; performance?: OverviewData["performance"] }) {
  const total = performance ? Object.values(performance).reduce((a,b) => a+b, 0) : null;
  return (
    <ProfilePanel title="Hiệu quả công việc" id="profile-work-effect">
      <div className="profile-effect-body">
        <div className="profile-effect-banner">
          <div>
            <span>Tổng số công việc của bạn</span>
            <strong>{total} VIỆC</strong>
          </div>
          <FileText size={56} weight="duotone" aria-hidden="true" />
        </div>

        <div className="profile-progress-list">
          {[
            { label: "Hoàn thành trước hạn", icon: Heart, count: performance?.early },
            { label: "Hoàn thành đúng hạn", icon: Check, count: performance?.onTime },
            ...(performance ? [{ label: "Hoàn thành quá hạn", icon: Clock, count: performance.late },
              { label: "Chưa hoàn thành", icon: FileText, count: performance.unfinished }] : [])
          ].map((item) => (
            <div className="profile-progress-row" key={item.label}>
              <span className="profile-progress-icon">
                <item.icon size={20} weight="duotone" aria-hidden="true" />
              </span>
              <div>
                <span>{item.label}</span>
                <div className="profile-progress-track" aria-hidden="true">
                  <span style={{ width: (total ? (item.count ?? 0) / total * 100 : 0) + "%" }} />
                </div>
              </div>
              <strong>{item.count ?? (employee ? "--" : "0")}</strong>
            </div>
          ))}
        </div>
      </div>
    </ProfilePanel>
  );
}

function FinancePanel({ employee, payments, error, figures }: {
  figures?: OverviewData["figures"];
  employee?: EmployeeDirectoryRecord;
  payments?: Payment[];
  error?: string;
}) {
  const actual = payments && personalFinance(payments);
  const values = actual ? [
    actual.daily, actual.monthly, amountLabel(figures?.sales), figures?.roi?.toLocaleString("vi-VN") ?? "--"
  ] : [];
  const hints = ["Trung bình theo ngày lịch thuộc các kỳ lương đã công bố", "Trung bình theo tháng thuộc các kỳ lương đã công bố"];
  const compensation = profileValue(employee, "compensationAmount");
  return (
    <ProfilePanel title="Tài chính" id="profile-finance">
      <div className="profile-finance-body">
        <div className="profile-money-banner">
          <div>
            <span>Tổng lương đã nhận của bạn</span>
            <strong>{actual ? actual.total : employee ? compensation : "300,919,924 đ"}</strong>
            {error && <span role="alert">{error}</span>}
          </div>
          <Money size={58} weight="duotone" aria-hidden="true" />
        </div>

        <dl className="profile-finance-list">
          {(employee ? financeRows.map((row, i) => ({ ...row, value: values[i] ?? "--" })) : financeRows).map((row, i) => (
            <div key={row.label}>
              <dt>
                <span className={`profile-finance-icon profile-finance-icon--${row.tone}`}>
                  <row.icon size={22} weight="duotone" aria-hidden="true" />
                </span>
                {row.label}
              </dt>
              <dd title={actual ? hints[i] : undefined}>{row.value ?? ""}</dd>
            </div>
          ))}
        </dl>
      </div>
    </ProfilePanel>
  );
}

function amountLabel(amount?: number | null) {
  return amount == null ? "Chưa có dữ liệu" : amount.toLocaleString("vi-VN") + " đ";
}

function DebtPanel({ employee, figures }: { employee?: EmployeeDirectoryRecord; figures?: OverviewData["figures"] }) {
  const balance = figures?.company != null && figures.employee != null ? figures.company - figures.employee : null;
  return (
    <ProfilePanel title="Công nợ" id="profile-debt">
      <div className="profile-debt-body">
        <div className="profile-debt-banner">
          <div>
            <span>Tổng công nợ</span>
            <strong>{employee ? amountLabel(balance) : "0 đ"}</strong>
          </div>
          <Wallet size={54} weight="duotone" aria-hidden="true" />
        </div>
        <dl className="profile-simple-list">
          <div>
            <dt>
              <span className="profile-finance-icon profile-finance-icon--danger">
                <CurrencyDollar size={22} weight="duotone" aria-hidden="true" />
              </span>
              Công ty nợ
            </dt>
            <dd>{employee ? amountLabel(figures?.company) : "0 đ"}</dd>
          </div>
          <div>
            <dt>
              <span className="profile-finance-icon profile-finance-icon--info">
                <CurrencyDollar size={22} weight="duotone" aria-hidden="true" />
              </span>
              Bạn nợ
            </dt>
            <dd>{employee ? amountLabel(figures?.employee) : "0 đ"}</dd>
          </div>
        </dl>
      </div>
    </ProfilePanel>
  );
}

function DisciplinePanel({ employee }: { employee?: EmployeeDirectoryRecord }) {
  const items = employee ? [] : disciplineItems;
  return (
    <ProfilePanel
      title="Khen thưởng, kỷ luật"
      id="profile-discipline"
      action={
        <div className="employee-profile-panel-actions">
          <button className="icon-button" type="button" aria-label="Mở chi tiết khen thưởng, kỷ luật">
            <ArrowSquareOut size={16} weight="duotone" aria-hidden="true" />
          </button>
          <CollapseButton label="khen thưởng, kỷ luật" />
        </div>
      }
    >
      <div className="profile-discipline-body">
        <div className="profile-discipline-stats">
          <article>
            <span className="profile-finance-icon profile-finance-icon--success">
              <Medal size={22} weight="duotone" aria-hidden="true" />
            </span>
            <div>
              <span>Quyết định</span>
              <strong>{employee ? "--" : "1 LẦN"}</strong>
            </div>
          </article>
          <article>
            <span className="profile-finance-icon profile-finance-icon--danger">
              <ThumbsDown size={22} weight="duotone" aria-hidden="true" />
            </span>
            <div>
              <span>Kỷ luật</span>
              <strong>{employee ? "--" : "6 LẦN"}</strong>
            </div>
          </article>
        </div>

        <div className="profile-discipline-list">
          {items.map((item) => (
            <article className={`profile-discipline-item profile-discipline-item--${item.status}`} key={`${item.title}-${item.meta}`}>
              <span className="profile-discipline-icon">
                {item.status === "approved" ? (
                  <FileText size={22} weight="duotone" aria-hidden="true" />
                ) : (
                  <PencilSimple size={22} weight="duotone" aria-hidden="true" />
                )}
              </span>
              <div>
                <h3>{item.title}</h3>
                <p>{item.meta}</p>
                {item.note ? <p>{item.note}</p> : null}
              </div>
              {item.status === "approved" ? <ProfileStatusBadge>Đã duyệt</ProfileStatusBadge> : null}
            </article>
          ))}
        </div>
      </div>
    </ProfilePanel>
  );
}

function HealthPanel({ employee }: { employee?: EmployeeDirectoryRecord }) {
  const rows = employee ? [
    { label: "Huyết áp", value: profileValue(employee, "bloodPressure"), unit: "mmHg" },
    { label: "Nhịp tim", value: profileValue(employee, "heartRate"), unit: "Nhịp/phút" },
    { label: "Nhóm máu", value: profileValue(employee, "bloodType"), unit: "--" },
    { label: "Chiều cao", value: profileValue(employee, "height"), unit: "cm" },
    { label: "Cân nặng", value: profileValue(employee, "weight"), unit: "kg" }
  ] : healthRows;
  return (
    <ProfilePanel title="Sức khỏe" id="profile-health">
      <div className="profile-health-table" role="table" aria-label="Thông tin sức khỏe">
        <div className="profile-health-head" role="row">
          <span role="columnheader">Thông tin</span>
          <span role="columnheader">Chỉ số</span>
          <span role="columnheader">Đơn vị</span>
        </div>
        {rows.map((row) => (
          <div className="profile-health-row" role="row" key={row.label}>
            <span role="cell">{row.label}</span>
            <span role="cell" className="profile-health-placeholder">
              {row.value}
            </span>
            <span role="cell">{row.unit}</span>
          </div>
        ))}
      </div>
    </ProfilePanel>
  );
}

function AssetPanel({ employee, summary }: { employee?: EmployeeDirectoryRecord; summary?: OverviewData }) {
  return (
    <ProfilePanel title="Tài sản" id="profile-assets">
      <div className="profile-asset-card">
        <span>
          <Package size={22} weight="duotone" aria-hidden="true" />
          Tổng giá trị
        </span>
        <strong>{employee ? amountLabel(summary?.figures.assets) : "0 đ"}</strong>
      </div>
      {summary && <AssetList assets={summary.assets} />}
    </ProfilePanel>
  );
}

function ProfileTabs({
  records,
  activeTab,
  canViewAudit,
  employmentAccess,
  employee,
  isAdminView,
  selfService
}: {
  records?: EmployeeRecords | null;
  activeTab: ProfileTabKey | "audit";
  canViewAudit?: boolean;
  employmentAccess?: {canLock:boolean};
  employee?: EmployeeDirectoryRecord;
  isAdminView?: boolean;
  selfService?: ReactNode;
}) {

  const tabs: ProfileTabItem[] = selfService
    ? [
        ...profileTabs.filter(t => t.key !== "allowance" && t.key !== "furlough"),
        ...profileTabs.filter(t => t.key === "allowance" || t.key === "furlough"),
        { key: "compensatory", label: "Thông tin nghỉ bù" },
      ]
    : profileTabs.map(t=>t.key==="furlough"?{...t,label:"Phép năm"}:t);
  return (
    <header className="employee-profile-tabs">
      <div className="employee-profile-tab-list" role="tablist" aria-label="Nhóm thông tin hồ sơ">
        {tabs.map((tab) => {
          const isActive = tab.key === activeTab;
          const href = profileTabHref(tab.key, employee, Boolean(selfService));

          return (
            <a aria-current={isActive ? "page" : undefined} aria-selected={isActive}
              className={isActive ? "is-active" : undefined} href={href} key={tab.key} role="tab">
              {tab.label}
            </a>
          );
        })}
        <ScrollToCurrent />
      </div>

      {activeTab === "audit" ? null : employmentAccess || isAdminView || (!selfService && (records?.permissions.canManage || records?.permissions.canManageSensitive)) ? (
        <div className="employee-profile-actions employee-profile-actions--admin">
          {employmentAccess && employee?.id ? <EmployeeEmploymentStatusButton key={"status-"+employee.id} employeeId={employee.id} canLock={employmentAccess.canLock}/> : null}
          {isAdminView && employee && <ProfileSalaryMenu employeeId={employee.id} />}
          {employee && (employmentAccess || isAdminView || records?.permissions.canManage || records?.permissions.canManageSensitive) && <ResumeActions key={"actions-"+employee.id} employeeId={employee.id}
            employee={{id:employee.id,fullName:employee.fullName,code:employee.code,department:employee.department,positionName:employee.positionName,jobTitleName:employee.jobTitleName,managerName:employee.managerName,startDate:employee.startDate,workPhone:employee.workPhone,workEmail:employee.workEmail,accountId:employee.accountId,accountStatus:employee.accountStatus,accountRole:employee.accountRole}}
            canLock={!!employmentAccess?.canLock} permissions={records?.permissions}
            admin={isAdminView} returnTab={activeTab} canViewAudit={canViewAudit} canEdit={employee.profileData != null}
            department={employee.department} position={employeePositionLabel(employee)} />}
        </div>
      ) : selfService ?? null}
    </header>
  );
}

function ResumeFieldGrid({ fields }: { fields: Array<{ label: string; value: string }> }) {
  return (
    <dl className={"profile-resume-fields " + resumeStyle.fields}>
      {fields.map((field) => (
        <div key={field.label}>
          <dt>{field.label}</dt>
          <dd>{field.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ResumeInfoPanel({ employee, records }: { employee?: EmployeeDirectoryRecord; records?: EmployeeRecords | null }) {
  const fields = employee ? [
    { label: "Dân tộc", value: profileValue(employee, "ethnicity") },
    { label: "Tôn giáo", value: profileValue(employee, "religion") },
    { label: "Nơi sinh", value: profileValue(employee, "birthPlace") },
    { label: "Nguyên quán", value: profileValue(employee, "hometown") },
    { label: "Chỗ ở hiện nay", value: profileValue(employee, "currentAddress") },
    { label: "Thường trú", value: profileValue(employee, "permanentFullAddress") !== "--" ? profileValue(employee, "permanentFullAddress") : profileValue(employee, "permanentAddress") },
    { label: "Quốc tịch", value: profileValue(employee, "nationality") },
    // Encrypted since Phase 4 (task 6): read from the records API, masked by permission.
    { label: "Mã số thuế cá nhân", value: records ? shown(records.identity.taxCode).replace("—", "--") : "--" },
    { label: "Loại lao động", value: employeeTypeLabel(employee) },
    { label: "Ngân hàng", value: records?.bankAccounts.find(a => a.isPrimary)?.bankName || records?.bankAccounts[0]?.bankName || "--" },
    { label: "Vùng áp dụng lương tối thiểu", value: employee.minimumWageRegion?`${employee.minimumWageRegion.name} - ${formatMinimumWageAmount(employee.minimumWageRegion.amount)}`:profileValue(employee, "minimumWageRegion") },
    { label: "Trình độ phổ thông", value: profileValue(employee, "generalEducation") },
    { label: "Số năm kinh nghiệm trước đây", value: String(employee.profileData?.previousExperienceYears ?? "") || "--" },
    { label: "Số năm kinh nghiệm hiện tại", value: resumeExperience(employee.profileData?.previousExperienceYears, employee.startDate?.slice(0,10) ?? "", new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Ho_Chi_Minh"}).format(new Date())) },
    { label: "Chuyên ngành", value: profileValue(employee, "major") },
    { label: "Trình độ học vấn cao nhất", value: fixedHrOptions.hrHighestEducation[profileValue(employee, "highestEducation")] ?? profileValue(employee, "highestEducation") },
    { label: "Tình trạng hôn nhân", value: maritalLabels[profileValue(employee, "maritalStatus")] ?? profileValue(employee, "maritalStatus") },
    { label: "Nghĩa vụ quân sự", value: fixedHrOptions.hrMilitaryStatus[profileValue(employee, "militaryStatus")] ?? profileValue(employee, "militaryStatus") },
    { label: "Ghi chú", value: profileValue(employee, "note") }
  ] : resumeInfoFields;
  return (
    <ProfilePanel title="Thông tin" id="profile-resume-info">
      <ResumeFieldGrid fields={fields} />
    </ProfilePanel>
  );
}

function IdentityPanel({ records }: { records?: EmployeeRecords }) {
  const ids = records?.identity.documents.filter(d => d.kind === "national_id") ?? [];
  const passports = records?.identity.documents.filter(d => d.kind === "passport") ?? [];
  const issued = (doc?: typeof ids[number]) => [doc?.issuedDate && formatDay(doc.issuedDate), doc?.issuedPlace].filter(Boolean).join(", ") || "--";
  return (
    <ProfilePanel title="Thông tin CMT/CC/CCCD/Hộ chiếu" id="profile-resume-identity">
      {Array.from({length: Math.max(1, ids.length, passports.length)}, (_, i) => {
        const card = ids[i], passport = passports[i];
        return <ResumeFieldGrid key={card?.id ?? passport?.id ?? "empty"} fields={records ? [
          { label: "Số CMT/CC/CCCD", value: shown(card?.number).replace("—", "--") },
          { label: "Ngày cấp, nơi cấp CMT/CC/CCCD", value: issued(card) },
          { label: "Số hộ chiếu", value: shown(passport?.number).replace("—", "--") },
          { label: "Loại hộ chiếu", value: passport?.subType || "--" },
          { label: "Ngày cấp, nơi cấp hộ chiếu", value: issued(passport) },
          { label: "Ngày hết hạn", value: passport?.expiryDate ? formatDay(passport.expiryDate) : "--" }
        ] : identityFields} />;
      })}
    </ProfilePanel>
  );
}

function BankPanel({ employee }: { employee?: EmployeeDirectoryRecord }) {
  const rows = employee ? [{
    accountNumber: profileValue(employee, "bankAccountNumber"),
    accountName: profileValue(employee, "bankAccountName"),
    bankName: profileValue(employee, "bankName"),
    branch: profileValue(employee, "bankBranch")
  }] : bankRows;
  return (
    <ProfilePanel title="Ngân hàng" id="profile-resume-bank">
      <div className="profile-bank-table-shell">
        <table className="profile-bank-table">
          <thead>
            <tr>
              <th scope="col">Số tài khoản</th>
              <th scope="col">Tên tài khoản</th>
              <th scope="col">Ngân hàng</th>
              <th scope="col">Chi nhánh</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.accountNumber}>
                <td>{row.accountNumber}</td>
                <td>{row.accountName}</td>
                <td>{row.bankName}</td>
                <td>{row.branch}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ProfilePanel>
  );
}

function WorkInfoPanel({
  employee,
  rankLabel,
  salary,
}: {
  employee: EmployeeDirectoryRecord;
  rankLabel: string;
  salary?: SalaryPanelData;
}) {
  const grade = salary?.history?.current?.lines.find((line) => line.gradeId);
  const graded = employee.profileData?.salaryForm === "grade" || Boolean(grade);
  const onboarding = employee.profileData?.onboardingStatus;
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
  const contract = employee?.contracts?.find(
    (item) =>
      item.status === "active" &&
      item.startDate.slice(0, 10) <= today &&
      (!item.endDate || item.endDate.slice(0, 10) >= today),
  );
  const fields = [
    {
      label: "Trạng thái",
      value: profileStatusLabel(employee.status, employee.employmentStatus),
      variant: "status" as const,
    },
    {
      label: "Tình trạng hồ sơ",
      value: onboarding === "complete" ? "Đã nộp đủ" : onboarding === "incomplete" ? "Nộp còn thiếu" : "--",
    },
    { label: "Phòng ban", value: employee.department },
    { label: "Vị trí", value: employeePositionLabel(employee) },
    { label: "Chức vụ", value: employeeJobTitleLabel(employee) },
    { label: "Ngày vào", value: formatProfileDate(employee.startDate) },
    { label: "Ngày ký HĐLĐ chính thức", value: formatProfileDate(employee.officialStartDate) },
    { label: "Loại lao động", value: employeeTypeLabel(employee) },
    {
      label: "Tên hợp đồng đang áp dụng",
      value: contract ? (contract.displayName ?? contract.contractType?.name ?? contract.type) : "--",
    },
    { label: "Nơi làm việc", value: profileValue(employee, "workplace") },
    { label: "Cấp bậc", value: rankLabel },
    { label: "Mã đồng bộ", value: profileValue(employee, "syncCode") },
    {
      label: "Hình thức lương",
      value: graded ? "Lương theo ngạch" : salary?.history || employee.profileData?.salaryForm ? "Lương thường" : "--",
    },
    ...(graded
      ? [
          { label: "Ngạch lương", value: grade?.gradeName ?? grade?.gradeCode ?? "--" },
          { label: "Bậc lương", value: String(grade?.gradeLevel ?? "--") },
        ]
      : []),
    { label: "Tài khoản HOffice", value: employeeLoginLabel(employee) },
  ];
  return (
    <ProfilePanel title="Công việc" id="profile-work-info">
      <dl className="profile-work-info-fields">
        {fields.map((field) => (
          <div key={field.label}>
            <dt>{field.label}</dt>
            <dd>
              {"variant" in field && field.variant === "status" ? (
                <ProfileStatusBadge>{field.value}</ProfileStatusBadge>
              ) : (
                field.value
              )}
            </dd>
          </div>
        ))}
      </dl>
    </ProfilePanel>
  );
}

function ContractListPanel({
  employee,
  ownContracts,
  error,
  admin,
}: {
  admin?: boolean;
  employee?: EmployeeDirectoryRecord;
  ownContracts?: ContractSummary[];
  error?: string;
}) {
  // Phase 4 task 5: code, type name and the status read from the dates, like the contract pages.
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
  const statusOf = (contract: NonNullable<EmployeeDirectoryRecord["contracts"]>[number]) => {
    if (contract.status === "terminated") return "Đã thanh lý";
    if (contract.status === "superseded") return "Đã gia hạn";
    if (contract.startDate.slice(0, 10) > today) return "Chưa hiệu lực";
    if (contract.endDate && contract.endDate.slice(0, 10) < today) return "Hết hiệu lực";
    return "Đang hiệu lực";
  };
  const realRows = ownContracts?.map((contract) => ({
    id: contract.code ?? contract.id,
    href: `/apps/personnel-contract-contract/view?ID=${encodeURIComponent(contract.id)}`,
    creator: contract.creatorName || "--",
    name: employee?.contracts?.find((item) => item.id === contract.id)?.displayName ?? contract.contractType.name,
    department: contract.department?.name ?? "--",
    status: CONTRACT_STATUS_LABEL[contract.status],
    signedAt: formatProfileDate(contract.signedDate),
    effectiveFrom: formatProfileDate(contract.startDate),
    effectiveTo: formatProfileDate(contract.effectiveEnd),
    createdAt: formatProfileDate(contract.createdAt),
  }));
  const rows =
    realRows ??
    (error
      ? []
      : employee
        ? (employee.contracts ?? []).map((contract) => ({
            id: contract.code ?? contract.id,
            creator: "--",
            name: contract.displayName ?? contract.contractType?.name ?? contract.type,
            department: employee.department,
            status: statusOf(contract),
            signedAt: formatProfileDate(
              profileValue(employee, "contractSignedDate") === "--"
                ? null
                : profileValue(employee, "contractSignedDate"),
            ),
            effectiveFrom: formatProfileDate(contract.startDate),
            effectiveTo: formatProfileDate(contract.endDate),
            createdAt: formatProfileDate(contract.createdAt),
          }))
        : []);
  return (
    <ProfilePanel
      title="Danh sách hợp đồng"
      id="profile-contract-list"
      action={
        <div className="employee-profile-panel-actions">
          {admin && employee && (
            <a
              className="secondary-button"
              href={"/apps/personnel-contract-contract/add?employeeId=" + encodeURIComponent(employee.id)}
            >
              Tạo hợp đồng
            </a>
          )}
          <CollapseButton label="Danh sách hợp đồng" />
        </div>
      }
    >
      {error ? (
        <p className="account-dialog-error" role="alert">
          {error}
        </p>
      ) : rows.length ? (
        <ProfileContracts rows={rows} />
      ) : (
        <p className={css.empty}>Chưa có hợp đồng.</p>
      )}
    </ProfilePanel>
  );
}

type SalaryPanelData = { components: SalaryComponent[]; history: SalaryHistory | null; error?: string };

// Phase 4 task 4: the work timeline, with the salary history tab next to it (WorkSalaryTabsPanel).
type WorkHistoryData = { history: WorkHistory | null; error?: string };

async function ProfileAttendancePanel({ employeeId }: { employeeId?: string }) {
  const initial = await boardIndicators(undefined, employeeId);
  return <AttendanceMetrics employeeId={employeeId} initial={initial} />;
}

async function ProfileOverviewContent({
  self, canEdit,employee,
  rewards,
  disciplines,
}: {
  self:boolean;
  canEdit:boolean;
  employee?: EmployeeDirectoryRecord;
  rewards?: EmployeeRewardsResult;
  disciplines?: EmployeeDisciplinesResult;
}) {
  const adminPath = employee && !self ? "/employees/" + encodeURIComponent(employee.id) : null;
  const [overview, payroll, leave] = await Promise.all([
    self ? profileData<OverviewData>("/employees/me/overview") : adminPath && canEdit ? profileData<OverviewData>(adminPath+"/profile-overview") : null,
    self ? profileData<Payment[]>("/payslips/me") : adminPath ? profileData<Payment[]>(adminPath+"/payroll-history") : null,
    adminPath && canEdit && employee ? leaveReportRequest<PersonalReport>("/" + encodeURIComponent(employee.id) + "/detail") : null,
  ]);
  const summary = overview?.data;
  const attendancePanel = (
    <Suspense key={self ? "me" : employee?.id} fallback={<p role="status">Đang tải chỉ số chấm công…</p>}>
      <ProfileAttendancePanel employeeId={self ? undefined : employee?.id} />
    </Suspense>
  );
  if (!self && employee && canEdit) {
    // /payroll-history returns published rows only and applies payroll viewer rules.
    const payments=payroll?.data?.filter(p=>p.status==null||p.status==="published").map(p=>({...p,status:"published"})) ?? [];
    return <>
      {overview?.error && <p role="alert" className="account-api-banner">{overview.error}</p>}
      <AdminOverviewGrid panels={{
        info: <InfoCard employee={employee}/>,
        work: <WorkHistoryPanel employee={employee} self={false}/>,
        training: summary && <ProfilePanel title="Đào tạo" id="profile-training"><TrainingList courses={summary.courses}/></ProfilePanel>,
        skills: summary && <AdminSkills leave={leave?.ok?<PeriodTable rows={leave.data.annual} embedded/>:null}><SkillList skills={summary.figures.skills}/></AdminSkills>,
        receipt: <OnboardingPanel canEdit={canEdit} employee={employee}/>,
        debt: <DebtPanel employee={employee} figures={summary?.figures}/>,
        assets: <AssetPanel employee={employee} summary={summary}/>,
        health: <HealthPanel employee={employee}/>,
        attendance: summary?.canReadAttendance && attendancePanel,
        finance: <FinancePanel employee={employee} payments={payments} figures={summary?.figures} error={payroll?.denied ? undefined : payroll?.error}/>,
        performance: summary && <WorkEffectPanel employee={employee} performance={summary.performance}/>,
        rewards: rewards && <EmployeeRewardsPanel employeeId={employee.id} employeeName={employee.fullName} result={rewards}/>,
        disciplines: disciplines && <EmployeeDisciplinesPanel employeeId={employee.id} employeeName={employee.fullName} result={disciplines}/>,
        custom: <EmployeeCustomFieldsPanel employeeId={employee.id}/>
      }}/>
    </>;
  }
  return (
    <section className="employee-profile-grid" aria-label="Tổng quan hồ sơ nhân sự">
      <div className="employee-profile-column">
        <InfoCard employee={employee} />
        {self && employee && <EmployeeCustomFieldsPanel employeeId={employee.id} />}
        <WorkHistoryPanel employee={employee} self={self} />
        {summary && <ProfilePanel title="Đào tạo" id="profile-training"><TrainingList courses={summary.courses} /></ProfilePanel>}
      </div>

      <div className="employee-profile-column">
        {summary && <ProfilePanel title="Kỹ năng làm việc" id="profile-skills"><SkillList skills={summary.figures.skills} /></ProfilePanel>}
        <OnboardingPanel canEdit={canEdit} employee={employee} />
        <DebtPanel employee={employee} figures={summary?.figures} />
        <HealthPanel employee={employee} />
      </div>

      <div className="employee-profile-column">
        {overview?.error && <p role="alert" className="account-api-banner">{overview.error}</p>}
        {summary ? attendancePanel : <AwarenessPanel employee={employee} />}
        <WorkEffectPanel employee={employee} performance={summary?.performance} />
        <FinancePanel employee={employee} figures={summary?.figures} payments={self ? payroll?.data ?? [] : undefined} error={payroll?.error} />
        {employee && rewards ? (
          <EmployeeRewardsPanel
            key={employee.id}
            employeeId={employee.id}
            employeeName={employee.fullName}
            result={rewards}
          />
        ) : (
          <DisciplinePanel employee={employee} />
        )}
        {employee && disciplines ? (
          <EmployeeDisciplinesPanel
            key={`discipline-${employee.id}`}
            employeeId={employee.id}
            employeeName={employee.fullName}
            result={disciplines}
          />
        ) : null}
        {!self && employee ? <EmployeeCustomFieldsPanel key={`custom-${employee.id}`} employeeId={employee.id} /> : null}
        <AssetPanel employee={employee} summary={summary} />
      </div>
    </section>
  );
}

// Real identity, bank and family records always come from the permission-aware records API.
function ProfileResumeContent({
  employee,
  records,
  recordsError,
}: {
  employee?: EmployeeDirectoryRecord;
  records?: EmployeeRecords | null;
  recordsError?: string;
}) {
  const documents = employee?.documents?.filter(
    (file) =>
      records?.permissions.canViewSensitive ||
      !["identityFrontImage", "identityBackImage", "passportImage"].includes(file.fieldName),
  );
  return (
    <section className="employee-profile-resume-grid" aria-label="Sơ yếu lý lịch">
      <div className="employee-profile-column">
        <ResumeInfoPanel employee={employee} records={records} />
        {employee ? (
          records ? (
            <>
              <IdentityPanel records={records} />
              <ResumeTables employee={employee} records={records} />
            </>
          ) : (
            <p className="account-dialog-error" role="alert">
              {recordsError ?? "Không tải được giấy tờ, ngân hàng, người thân của hồ sơ này."}
            </p>
          )
        ) : (
          <>
            <IdentityPanel />
            <BankPanel employee={employee} />
          </>
        )}
      </div>

      <aside className="employee-profile-column" aria-label="Hồ sơ và ảnh giấy tờ">
        <InfoCard employee={employee} />
        {employee && records && <ResumeImages employee={employee} records={records} />}
        {employee && documents?.length ? (
          <EmployeeDocumentsPanel
            key={employee.id}
            employeeId={employee.id}
            documents={documents}
            canManage={records?.permissions.canManage}
          />
        ) : null}
      </aside>
    </section>
  );
}

type RoleOption = { id: string; name: string; status?: string };
const scopes = {
  main: "Theo quyền phòng ban chính",
  company: "Quản lý công ty",
  branch: "Quản lý chi nhánh",
  department: "Quản lý phòng ban",
};
type RoleList = {
  items: {
    id: string;
    employee: { id: string };
    department: RoleOption;
    startsOn: string;
    endsOn: string | null;
    profileDetails?: { position: RoleOption; title: RoleOption; managementScope: keyof typeof scopes } | null;
  }[];
  departments: RoleOption[];
};
async function readRoles(employee: EmployeeDirectoryRecord) {
  const [list, positions, titles] = await Promise.all([
    profileData<RoleList>("/payroll-settings/secondary-assignments"),
    profileData<RoleOption[]>("/job-positions"),
    profileData<RoleOption[]>("/job-titles"),
  ]);
  const active = (rows: RoleOption[]) =>
    rows.filter((o) => !o.status || o.status === "active").map(({ id, name }) => ({ id, name }));
  return {
    options:
      list.data && positions.data && titles.data
        ? {
            departments: list.data.departments.filter((d) => d.id !== employee.departmentId),
            positions: active(positions.data),
            titles: active(titles.data),
            scopes: Object.entries(scopes).map(([id, name]) => ({ id, name })),
          }
        : undefined,
    error: list.error ?? positions.error ?? titles.error,
    rows:
      list.data?.items
        .filter((r) => r.employee.id === employee.id)
        .map((r) => ({
          date: r.startsOn.slice(0, 10),
          end: r.endsOn?.slice(0, 10),
          label: r.department.name,
          value: r.profileDetails?.position.name ?? "--",
          title: r.profileDetails?.title.name,
          rights: r.profileDetails ? scopes[r.profileDetails.managementScope] : undefined,
          detail: "",
        })) ?? [],
  };
}

async function ProfileWorkContent({
  employee,
  rankLabel,
  salary,
  workHistory,
  ownContracts,
  ownContractsError,
  admin,
}: {
  employee: EmployeeDirectoryRecord;
  rankLabel: string;
  salary?: SalaryPanelData;
  workHistory?: WorkHistoryData;
  ownContracts?: ContractSummary[];
  ownContractsError?: string;
  admin?: boolean;
}) {
  const [imported, roles] = await Promise.all([
    readHistory(employee.id, "work"),
    admin ? readRoles(employee) : undefined,
  ]);
  const assignments = [
    ...(roles?.rows ?? []),
    ...(imported.data?.find((g) => g.section === "concurrent")?.rows ?? []),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const entries = [...(workHistory?.history?.entries ?? [])];
  const events = imported.data?.find((g) => g.section === "employment")?.rows ?? [];
  events.forEach((row, i) => {
    if (
      entries.some(
        (e) =>
          e.effectiveDate.slice(0, 10) === row.date &&
          (e.title === row.label || (row.label === "Nghỉ việc" && e.kind === "termination")),
      )
    )
      return;
    entries.push({
      id: "import-" + i,
      title: row.label,
      effectiveDate: row.date,
      createdAt: row.date,
      kind: "manual",
      sourceType: "manual",
      before: null,
      after: null,
      note: null,
      sourceId: null,
    });
  });
  entries.sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
  return (
    <section className={"employee-profile-work-grid " + css.work} aria-label="Công việc và hợp đồng">
      <div className="employee-profile-column">
        <WorkInfoPanel employee={employee} rankLabel={rankLabel} salary={salary} />
        <ContractListPanel
          employee={employee}
          ownContracts={ownContracts}
          error={ownContractsError}
          admin={admin}
        />
        <HistoryPanels groups={[{ section: "concurrent", rows: assignments }]} />
        {roles && <ProfileAssignments employeeId={employee.id} options={roles.options} error={roles.error} />}
        {imported.error && !imported.denied && <p role="alert">{imported.error}</p>}
      </div>
      <aside className="employee-profile-column" aria-label="Lịch sử công việc và hợp đồng">
        <ProfileTimeline
          key={employee.id}
          entries={entries}
          salary={salary}
          employeeId={employee.id}
          error={workHistory?.error}
        />
        <ProfilePanel id="profile-attachments" title="Đính kèm">
          {employee.documents?.length ? (
            <div className={css.list}>
              {employee.documents.map((d) => (
                <a
                  key={d.id}
                  href={`/api/employees/${encodeURIComponent(employee.id)}/documents/${encodeURIComponent(d.id)}`}
                >
                  {d.fileName}
                  <ArrowSquareOut size={16} />
                </a>
              ))}
            </div>
          ) : (
            <p className={css.empty}>Chưa có tệp đính kèm.</p>
          )}
        </ProfilePanel>
      </aside>
    </section>
  );
}

async function ProfileBenefitContent({
  employee,
  welfare,
  records,
  recordsError,
  manage,
  self,
}: {
  employee: EmployeeDirectoryRecord;
  welfare?: EmployeeWelfareResult;
  records?: EmployeeRecords | null;
  recordsError?: string;
  manage: boolean;
  self: boolean;
}) {
  const [imported, register, own, extra] = await Promise.all([
    readHistory(employee.id, "insurance"),
    manage ? getInsuranceData("", employee.id) : null,
    self ? profileData<{ id: string; kind: string; effectiveDate: string }[]>("/employees/me/insurance") : null,
    self || records?.permissions.canViewSensitive ? getEmployeeCustomValues(employee.id) : null,
  ]);
  const rows = imported.data?.find((g) => g.section === "insurance")?.rows ?? [];
  const movements = register?.ok ? register.data.movements.filter((m) => m.employee.code === employee.code) : own?.data ?? [];
  const number = shown(records?.identity.socialInsuranceNumber);
  const hasInsurance = extra?.ok || number !== "—" || rows.length > 0 || movements.length > 0;
  const packages = welfare?.ok ? welfare.data.entries.filter((e) => e.packageName) : [];
  return (
    <section className={"employee-profile-benefit-grid " + css.benefits} aria-label="Bảo hiểm và phúc lợi">
      <div className="employee-profile-column">
        <ProfilePanel title="Thông tin cơ bản" id="profile-benefit-info">
          <dl className="profile-work-info-fields">
            {[
              ["Mã NS", employee.code],
              ["Họ và tên", employee.fullName],
              ["Phòng ban", employee.department],
              ["Vị trí", employeePositionLabel(employee)],
              ["Pháp nhân", employee.legalEntity || "--"],
              ["Ngày vào", formatProfileDate(employee.startDate)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </ProfilePanel>
        <ProfilePanel title="Thông tin bảo hiểm" id="profile-insurance">
          {recordsError && (
            <p className={css.empty} role="alert">
              {recordsError}
            </p>
          )}
          {imported.error && !imported.denied && (
            <p className={css.empty} role="alert">
              {imported.error}
            </p>
          )}
          {extra && !extra.ok && <p role="alert" className={css.empty}>{extra.error}</p>}
          {hasInsurance || self ? (
            <dl className="profile-work-info-fields">
              <div>
                <dt>Số sổ BHXH</dt>
                <dd>{number}</dd>
              </div>
              {(self || extra?.ok) && <PersonalInsuranceFields values={extra?.ok ? extra.data : undefined} />}
              {movements[0] && (
                <div>
                  <dt>Khai báo gần nhất</dt>
                  <dd>
                    {movements[0].kind === "increase" ? "Báo tăng" : "Báo giảm"} ·{" "}
                    {formatProfileDate(movements[0].effectiveDate)}
                  </dd>
                </div>
              )}
            </dl>
          ) : (
            !recordsError && (
              <p className={css.empty}>
                {imported.denied ? "Chưa có thông tin bảo hiểm được phép xem." : "Chưa có hồ sơ bảo hiểm"}
              </p>
            )
          )}
        </ProfilePanel>
        {(rows.length > 0 || self || extra?.ok) && (
          <ProfilePanel title="Mức đóng BHXH" id="profile-contribution">
            {(self || extra?.ok) && <PersonalContributions values={extra?.ok ? extra.data : undefined} />}
            {rows.length > 0 && <InsuranceColumns
              rows={rows.map((r) => [
                r.date.split("-").reverse().join("/"),
                r.label,
                r.value ? Number(r.value).toLocaleString("vi-VN") : "--",
              ])}
            />}
          </ProfilePanel>
        )}
        {welfare && <EmployeeWelfarePanel key={employee.id} employeeId={employee.id} result={welfare} />}
        {(packages.length > 0 || (manage && welfare?.ok)) && (
          <ProfilePanel title="Gói phúc lợi" id="profile-packages">
            <div className={css.list}>
              {!packages.length && <p>Chưa có gói phúc lợi.</p>}
              {packages.map((e) => (
                <div key={e.id}>
                  <strong>{e.packageName}</strong>
                  {e.benefitName}
                  <time>{formatDay(e.effectiveDate)}</time>
                </div>
              ))}
            </div>
          </ProfilePanel>
        )}
      </div>
      {(register || own) && (
        <aside className="employee-profile-column">
          <ProfilePanel
            title="Lịch sử khai báo"
            id="profile-insurance-history"
            action={
              <div className="employee-profile-panel-actions">
                {register?.ok && <InsuranceAction employeeId={employee.id} />}
                <CollapseButton label="Lịch sử khai báo" />
              </div>
            }
          >
            {(register && !register.ok) || own?.error ? (
              <p className={css.empty} role="alert">
                {own?.error || (register && !register.ok && register.error)}
              </p>
            ) : movements.length ? (
              <ol className={css.activity}>
                {movements.map((m) => (
                  <li key={m.id}>
                    {m.kind === "increase" ? "Báo tăng" : "Báo giảm"}
                    <time>{formatProfileDate(m.effectiveDate)}</time>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={css.empty}>Chưa có khai báo.</p>
            )}
          </ProfilePanel>
        </aside>
      )}
    </section>
  );
}

async function ProfileAllowanceContent({
  employee,
  self,
  rewards,
  disciplines,
}: {
  employee: EmployeeDirectoryRecord;
  self: boolean;
  rewards?: EmployeeRewardsResult;
  disciplines?: EmployeeDisciplinesResult;
}) {
  const payroll = await profileData<Payment[]>(
    self ? "/payslips/me" : "/employees/" + encodeURIComponent(employee.id) + "/payroll-history",
  );
  const paid =
    rewards?.ok && rewards.data.permissions.canViewAmount
      ? rewards.data.entries.flatMap((r) =>
          r.payment === "paid" && r.amount != null ? [{ date: r.effectiveDate, amount: r.amount }] : [],
        )
      : null;
  const fines =
    disciplines?.ok && disciplines.data.permissions.canViewCompensation
      ? disciplines.data.entries.flatMap((r) =>
          r.execution === "settled" && r.compensation != null
            ? [{ date: r.effectiveDate, amount: r.compensation }]
            : [],
        )
      : null;
  return (
    <ProfilePay
      year={Number(
        new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()),
      )}
      rows={payroll.data?.filter(row=>!self || row.status==="published") ?? []}
      error={payroll.error}
      rewards={paid}
      penalties={fines}
    >
      <ImportedHistory employeeId={employee.id} tab="allowances" />
    </ProfilePay>
  );
}

async function ProfileFurloughContent({ employee, self }: { employee: EmployeeDirectoryRecord; self: boolean }) {
  const own = self ? await profileData<Pick<PersonalReport, "annual" | "months" | "history">>("/employees/me/leave") : null;
  const admin = !self ? await leaveReportRequest<PersonalReport>("/" + encodeURIComponent(employee.id) + "/detail") : null;
  const data = own?.data ?? (admin?.ok ? admin.data : null);
  if (!data)
    return (
      <p role="alert" className="account-api-banner">
        {own?.error ?? (admin && !admin.ok && admin.error)}
      </p>
    );
  const { annual, months, history } = data;
  return (
    <section className="employee-profile-furlough-grid" aria-label="Thông tin phép">
      <div className="employee-profile-column">
        <ProfilePanel title="Thông tin phép năm" id="profile-furlough-year">
          <PeriodTable rows={annual} embedded />
        </ProfilePanel>
        <ProfilePanel title="Thông tin phép tháng" id="profile-furlough-month">
          <PeriodTable rows={months} monthly embedded />
        </ProfilePanel>
      </div>
      <aside className="employee-profile-column" aria-label="Lịch sử sử dụng phép">
        <ProfilePanel title="Lịch sử sử dụng" id="profile-furlough-history">
          <Usage rows={history} embedded />
        </ProfilePanel>
      </aside>
    </section>
  );
}

export function ProfileBoard({
  activeTab = "overview",
  rankLabel = "--",
  auditResult,
  returnTab,
  canViewAudit,
  employee,
  isAdminView,
  employmentAccess,
  records,
  recordsError,
  rewards,
  disciplines,
  welfare,
  salary,
  workHistory,
  selfService,
  ownContracts,
  ownContractsError,
}: {
  activeTab?: ProfileTabKey | "audit";
  rankLabel?: string;
  auditResult?: EmployeeAuditResult;
  returnTab?: string;
  canViewAudit?: boolean;
  employee?: EmployeeDirectoryRecord;
  isAdminView?: boolean;
  employmentAccess?: { canLock: boolean };
  records?: EmployeeRecords | null;
  recordsError?: string;
  rewards?: EmployeeRewardsResult;
  disciplines?: EmployeeDisciplinesResult;
  welfare?: EmployeeWelfareResult;
  salary?: SalaryPanelData;
  workHistory?: WorkHistoryData;
  selfService?: ReactNode;
  ownContracts?: ContractSummary[];
  ownContractsError?: string;
}) {
  const resolvedActiveTab = activeTab;

  return (
    <ProfileSettings key={employee?.id} enabled={!selfService && !!employee && !!(employmentAccess || isAdminView)}>
    <main className="employee-profile-page" aria-label={selfService?"Hồ sơ cá nhân":"Hồ sơ nhân sự"}>
      <ProfileTabs
        employmentAccess={employmentAccess}
        records={records}
        activeTab={resolvedActiveTab}
        canViewAudit={canViewAudit}
        employee={employee}
        isAdminView={isAdminView}
        selfService={selfService}
      />
      {resolvedActiveTab === "audit" && employee && auditResult ? (
        <ProfileActivity employeeId={employee.id}>
          <EmployeeAuditHistory employeeId={employee.id} name={employee.fullName} returnTab={returnTab} result={auditResult} />
        </ProfileActivity>
      ) : null}
      {resolvedActiveTab === "resume" ? (
        <ProfileResumeContent employee={employee} records={records} recordsError={recordsError} />
      ) : null}
      {resolvedActiveTab === "work" && employee ? (
        <ProfileWorkContent
          admin={isAdminView}
          employee={employee}
          rankLabel={rankLabel}
          salary={salary}
          workHistory={workHistory}
          ownContracts={ownContracts}
          ownContractsError={ownContractsError}
        />
      ) : null}
      {resolvedActiveTab === "benefit" && employee ? (
        <ProfileBenefitContent
          self={Boolean(selfService)}
          records={records}
          recordsError={recordsError}
          manage={Boolean(employmentAccess)}
          employee={employee}
          welfare={welfare}
        />
      ) : null}
      {resolvedActiveTab === "allowance" && employee ? (
        <ProfileAllowanceContent
          self={Boolean(selfService)}
          rewards={rewards}
          disciplines={disciplines}
          employee={employee}
        />
      ) : null}
      {resolvedActiveTab === "furlough" && employee ? <ProfileFurloughContent employee={employee} self={Boolean(selfService)} /> : null}
      {resolvedActiveTab === "compensatory" && selfService ? <ProfileCompensatoryContent /> : null}
      {resolvedActiveTab === "overview" ? (
        <ProfileOverviewContent self={Boolean(selfService)} canEdit={Boolean(!selfService && (employmentAccess || isAdminView))} employee={employee} rewards={rewards} disciplines={disciplines} />
      ) : null}
    </main>
    </ProfileSettings>
  );
}

async function ProfileCompensatoryContent() {
  const result = await profileData<MyCompensation>("/employees/me/compensatory");
  if (!result.data) return <p role="alert" className="account-api-banner">{result.error}</p>;
  const {annual, months, history} = result.data;
  return <section className="employee-profile-furlough-grid" aria-label="Thông tin nghỉ bù">
    <div className="employee-profile-column">
      <ProfilePanel title="Thông tin nghỉ bù năm" id="profile-compensatory-year"><CompensatoryTables rows={annual} /></ProfilePanel>
      <ProfilePanel title="Thông tin nghỉ bù tháng" id="profile-compensatory-month"><CompensatoryTables rows={months} monthly /></ProfilePanel>
    </div>
    <aside className="employee-profile-column">
      <ProfilePanel title="Lịch sử sử dụng" id="profile-compensatory-history"><CompensatoryTables history={history} /></ProfilePanel>
    </aside>
  </section>;
}
