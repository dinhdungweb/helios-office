import Image from "next/image";
import type { ReactNode } from "react";
import type { EmployeeDirectoryRecord } from "@/lib/employee-directory-api";
import { shown, formatDay, type EmployeeRecords } from "@/lib/employee-records";
import { Minus, Plus } from "@/lib/icons";
import { newRecordRow } from "@/lib/personnel-record-drafts";
import { resumeImages, studyMonth } from "@/lib/resume-display";
import { CollapseButton } from "./collapse-button";
import { ResumeTableAction } from "./resume-actions";
import css from "./resume.module.css";

type Props = { employee: EmployeeDirectoryRecord; records: EmployeeRecords };

export function ResumeImages({ employee, records }: Props) {
  const slots = resumeImages(records);
  if (!slots.length) return null;
  return (
    <section className="employee-profile-panel" aria-labelledby="resume-images">
      <header className="employee-profile-panel-header">
        <h2 id="resume-images">Ảnh CCCD</h2>
        <CollapseButton label="Ảnh CCCD" />
      </header>
      <div className={css.images}>
        {slots.map(({ label, field, files }) => {
          const links = files.length
            ? files
            : (employee.documents ?? [])
                .filter(
                  (item) =>
                    item.fieldName === field &&
                    ["image/jpeg", "image/png", "image/webp"].includes(item.mimeType),
                )
                .map(
                  (item) =>
                    "/api/employees/" +
                    encodeURIComponent(employee.id) +
                    "/documents/" +
                    encodeURIComponent(item.id) +
                    "?inline=1",
                );
          return (
            <div key={field}>
              <span>{label}</span>
              {links.length ? (
                links.map((link) => (
                  <a key={link} href={link} target="_blank" rel="noreferrer">
                    <Image unoptimized width={360} height={224} src={link} alt={label} />
                  </a>
                ))
              ) : (
                <div className={css.placeholder}>--</div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Table({
  title,
  columns,
  rows,
  action,
}: {
  title: string;
  columns: string[];
  rows: ReactNode[][];
  action?: ReactNode;
}) {
  if (!rows.length) return null;
  return (
    <section className="employee-profile-panel" aria-label={title}>
      <header className="employee-profile-panel-header">
        <h2>{title}</h2>
        <div className="employee-profile-panel-actions">
          {action}
          <CollapseButton label={title} />
        </div>
      </header>
      <div className="profile-bank-table-shell">
        <table className="profile-bank-table">
          <thead>
            <tr>
              {columns.map((label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td key={columns[j]}>{cell || "--"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
const day = (value?: string | null) =>
  value && /^\d{4}-\d{2}-\d{2}/.test(value) ? formatDay(value.slice(0, 10)) : value;
export function ResumeTables({ employee, records }: Props) {
  const { bankAccounts, relatives, qualifications, experiences, identity, permissions } = records;
  const hasStudyFiles = qualifications.some(q=>q.kind==="education"&&q.attachmentFileId);
  const party = employee.profileData?.partyHistory;
  const extras = [
    ["Danh xưng", "salutation"],
    ["Mã phường xã", "permanentWardCode"],
    ["Phường xã", "permanentWardName"],
    ["Tỉnh", "permanentProvince"],
    ["Địa chỉ thường trú", "permanentAddress"],
    ["Địa chỉ thường trú đầy đủ", "permanentFullAddress"],
    ["Email cá nhân", "personalEmail"],
  ].flatMap(([label, key]) => {
    const value = employee.profileData?.[key];
    return typeof value === "string" && value.trim() ? [{ label, value }] : [];
  });
  if (identity.socialInsuranceNumber?.value || identity.socialInsuranceNumber?.masked)
    extras.push({ label: "Số sổ BHXH", value: shown(identity.socialInsuranceNumber) });
  return (
    <>
      <Table
        title="Ngân hàng"
        columns={["Số tài khoản", "Tên tài khoản", "Ngân hàng", "Chi nhánh"]}
        rows={bankAccounts.map((a) => [shown(a.accountNumber), a.accountName, a.bankName, a.bankBranch])}
      />
      <Table
        title="Thông tin gia đình & người phụ thuộc"
        action={
          permissions.canManageSensitive && <ResumeTableAction employeeId={employee.id} group="family" />
        }
        columns={[
          "Họ và tên",
          "Số điện thoại",
          "Mã số thuế",
          "Số CCCD/DDCN",
          "Ngày cấp",
          "Nơi cấp",
          "Phụ thuộc",
          "Thời gian phụ thuộc",
          "Ghi chú",
        ]}
        rows={relatives.map((r) => {
          const { values } = newRecordRow(r.id, r, "family");
          return [
            r.fullName,
            r.phone,
            shown(r.taxCode),
            shown(r.identityNumber),
            day(values.identityIssuedDate),
            values.identityIssuedPlace,
            r.isDependent ? "Có" : "Không",
            r.isDependent && [day(r.dependentFrom), day(r.dependentTo)].filter(Boolean).join(" - "),
            values.note,
          ];
        })}
      />
      {(["work_permit", "visa"] as const).map((kind) => (
        <Table
          key={kind}
          title={kind === "visa" ? "Thị Thực/Tạm trú" : "Giấy phép lao động"}
          columns={[
            kind === "visa" ? "Số Thị Thực/Tạm trú" : "Số giấy phép lao động",
            "Ngày cấp",
            "Ngày hết hạn",
          ]}
          rows={identity.documents
            .filter((d) => d.kind === kind)
            .map((d) => [shown(d.number), day(d.issuedDate), day(d.expiryDate)])}
        />
      ))}
      <Table
        title="Chứng chỉ"
        columns={[
          "Số hiệu chứng chỉ",
          "Loại chứng chỉ",
          "Đơn vị phát hành",
          "Phiên bản",
          "Lần phát hành",
          "Ngày hiệu lực",
          "Ngày hết hiệu lực",
          "Đính kèm",
          ...(permissions.canManage ? ["Thao tác"] : []),
        ]}
        rows={qualifications
          .filter((q) => q.kind === "certificate")
          .map((q) => {
            const { values } = newRecordRow(q.id, q, "certificate");
            return [
              q.number,
              q.certificateTypeName || q.name,
              q.institution,
              values.version,
              values.issueRound,
              day(q.fromDate),
              day(q.expiryDate),
              q.attachmentFileId && (
                <a
                  href={"/api/files/" + encodeURIComponent(q.attachmentFileId)}
                  target="_blank"
                  rel="noreferrer"
                >
                  {q.attachmentFileName || "Xem tệp"}
                </a>
              ),
              ...(permissions.canManage
                ? [
                    <ResumeTableAction
                      key={q.id}
                      employeeId={employee.id}
                      group="certificate"
                      itemId={q.id}
                    />,
                  ]
                : []),
            ];
          })}
      />
      <Table
        title="Quá trình học tập"
        action={permissions.canManage && <ResumeTableAction employeeId={employee.id} group="education" />}
        columns={[
          "Từ ngày",
          "Đến ngày",
          "Hình thức đào tạo",
          "Chuyên ngành",
          "Trình độ học vấn",
          "Nơi đào tạo",
          ...(hasStudyFiles ? ["Đính kèm"]:[]),
        ]}
        rows={qualifications
          .filter((q) => q.kind === "education")
          .map((q) => [
            studyMonth(q.fromDate),
            studyMonth(q.toDate),
            newRecordRow(q.id, q, "education").values.mode,
            q.major,
            q.level || (![q.major, q.institution].includes(q.name) ? q.name : ""),
            q.institution,
            ...(hasStudyFiles ? [
              q.attachmentFileId && <a key={q.id} href={"/api/files/"+encodeURIComponent(q.attachmentFileId)} target="_blank" rel="noreferrer">
                {q.attachmentFileName||"Xem tệp"}
              </a>,
            ]:[]),
          ])}
      />
      <Table
        title="Kinh nghiệm làm việc"
        columns={[
          "Từ tháng",
          "Đến tháng",
          "Công ty",
          "Vị trí",
          "Người tham chiếu",
          "Điện thoại",
          "Mô tả công việc",
        ]}
        action={permissions.canManage && <ResumeTableAction employeeId={employee.id} group="experience" />}
        rows={experiences.map((e) => [
          day(e.fromDate),
          day(e.toDate),
          e.company,
          e.position,
          e.reference,
          e.referencePhone,
          e.description,
        ])}
      />
      {Array.isArray(party) && permissions.canViewSensitive && (
        <Table
          title="Công tác đảng"
          columns={["Từ ngày", "Đến ngày", "Nơi kết nạp", "Số thẻ", "Hình thức", "Nơi điều chuyển"]}
          rows={party
            .filter((r) => r && typeof r === "object")
            .map((r) =>
              ["fromDate", "toDate", "joinPlace", "cardNumber", "type", "transferPlace"].map((k) =>
                typeof r[k] === "string" ? (k.endsWith("Date") ? day(r[k]) : r[k]) : null,
              ),
            )}
        />
      )}
      {extras.length > 0 && (
        <details className={`employee-profile-panel ${css.more}`}>
          <summary className="employee-profile-panel-header">
            <h2>Thông tin bổ sung</h2>
            <span className="icon-button" aria-hidden="true">
              <Plus className={css.expand} size={16} weight="duotone" />
              <Minus className={css.collapse} size={16} weight="duotone" />
            </span>
          </summary>
          <dl className="profile-resume-fields">
            {extras.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </>
  );
}
