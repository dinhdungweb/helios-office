import { appendixAmount, appendixMask } from "@/lib/appendix-pay";
import ui from "./appendix.module.css";
import { ContractPanels } from "./contract-preferences";
import type { ReactNode } from "react";
import type { ContractTemplate } from "@/lib/contract-templates-api";
import type { ContractFormOptions } from "@/lib/contract-form-options";
import {
  CONTRACT_STATUS_LABEL,
  CONTRACT_STATUS_TONE,
  TERMINATION_REASON_LABEL,
  WORK_MODE_LABEL,
  type ContractDetail
} from "@/lib/contracts";
import { formatDay } from "@/lib/employee-records";
import { Minus, UserCircle } from "@/lib/icons";
import type { PersonnelContractDetailData } from "@/lib/personnel-contract-directory-api";
import { SALARY_SOURCE_LABEL, formatMoney } from "@/lib/salary-profiles";
import css from "./contracts.module.css";
import { appendixHref, appendixDetail } from "@/lib/appendix-detail";
import { AppendixActions, ContractAppendicesTable } from "./appendix-list";
import { ContractDiscussion, ContractDetailActions, ContractFilesPanel } from "./contract-detail-client";

// CT-02 (Phase 4 task 5), laid out like 1Office's contract page: general information, salary and
// allowances, appendices on the left; attachments and related profile on the right.

type DetailField = { label: string; value: ReactNode };

function DetailPanel({
  children,
  className,
  title,
  id,
  action
}: {
  children: ReactNode;
  className?: string;
  title: string;
  id: string;
  action?: ReactNode;
}) {
  return (
    <details
      open
      className={["admin-account-detail-panel", "personnel-contract-detail-panel", className].filter(Boolean).join(" ")}
      aria-labelledby={id}
    >
      <summary className="admin-account-detail-panel-header">
        <h2 id={id}>{title}</h2>
        {action ?? (
          <span className="personnel-contract-panel-collapse" aria-hidden="true">
            <Minus size={16} weight="duotone" />
          </span>
        )}
      </summary>
      {children}
    </details>
  );
}

function FieldGrid({ fields }: { fields: DetailField[] }) {
  return (
    <dl className="admin-account-field-grid personnel-contract-detail-field-grid">
      {fields.map((field) => (
        <div key={field.label}>
          <dt>{field.label}</dt>
          <dd>{field.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const dash = (value: string | null | undefined) => value || "--";

function GeneralInfo({ contract,parent }: { contract: ContractDetail; parent?:ContractDetail }) {
  const fields: DetailField[] = [
    { label: "Mã HĐ", value: dash(contract.code) },
    {
      label: "Tên nhân sự",
      value: (
        <a
          className="personnel-contract-employee-chip"
          href={`/user?customMenu=employee-profile&employeeId=${encodeURIComponent(contract.employee.id)}&tab=work`}
        >
          {contract.employee.fullName}
        </a>
      )
    },
    { label: "Tên hợp đồng", value: contract.contractType.name },
    { label: "Phòng ban", value: dash(contract.department?.name ?? contract.employee.departmentName) },
    { label: "Vị trí", value: dash(contract.position?.name) },
    { label: "Chức vụ", value: dash(contract.jobTitle?.name) },
    { label: "Cấp bậc", value: dash(contract.jobLevel?.name) },
    { label: "Nơi làm việc", value: dash(contract.workplace?.name) },
    { label: "Hình thức hợp đồng", value: contract.workMode ? (WORK_MODE_LABEL[contract.workMode] ?? contract.workMode) : "--" },
    {
      label: "Hiệu lực từ ngày",
      value: contract.endDate ? formatDay(contract.startDate) + " đến " + formatDay(contract.endDate) : formatDay(contract.startDate)
    },
    { label: "Giờ làm việc", value: dash(contract.workingHours) },
    {
      label: "Tình trạng",
      value: (
        <span className={`personnel-contract-status ${CONTRACT_STATUS_TONE[contract.status]}`}>
          {CONTRACT_STATUS_LABEL[contract.status]}
        </span>
      )
    },
    ...(contract.signedDate ? [{ label: "Ngày ký", value: formatDay(contract.signedDate) }] : []),
    ...(contract.signer ? [{ label: "Người ký", value: dash(contract.signer.fullName) }] : [])
  ];
  if (contract.renewedFrom)
    fields.push({
      label: "Gia hạn từ",
      value: <a href={`/apps/personnel-contract-contract/view?ID=${contract.renewedFrom.id}`}>{contract.renewedFrom.code}</a>
    });
  if (contract.renewedBy)
    fields.push({
      label: "Được thay bằng",
      value: <a href={`/apps/personnel-contract-contract/view?ID=${contract.renewedBy.id}`}>{contract.renewedBy.code}</a>
    });
  if(parent) fields.splice(2,0,{label:"Hợp đồng cha",value:<a href={"/apps/personnel-contract-contract/view?ID="+parent.id}>{parent.code}</a>});
  else if(contract.appendices.length) fields.push({label:"Phụ lục hợp đồng",value:contract.appendices.map(a=><a key={a.id} style={{display:"block"}} href={appendixHref(contract.id,a.id)}>{a.code}</a>)});
  const html = parent?.appendices.find(a=>a.id===contract.id)?.noteHtml;
  fields.push({ label: "Mô tả", value: html ? <div className={ui.rich} dangerouslySetInnerHTML={{__html:html}} /> : dash(contract.note) });

  return (
    <DetailPanel title="Thông tin chung" id="contract-general">
      <FieldGrid fields={fields} />
    </DetailPanel>
  );
}

// Restricted readers receive dates and labels only, never the monetary profiles.
function MaskedSalaryPanel({ periods }: { periods: NonNullable<ContractDetail["maskedSalaryPeriods"]> }) {
  const appendix = periods.some(p => p.appendixId);
  const names = [...new Set(periods.flatMap(period => period.names))];
  return (
    <DetailPanel title="Lương và phụ cấp" id="contract-salary">
      {!periods.length ? <div className="personnel-contract-detail-empty">Không tìm thấy kết quả nào</div> : (
        <div className="personnel-contract-detail-table-shell" tabIndex={0} aria-label="Bảng lương và phụ cấp có thể cuộn ngang">
          <table className="personnel-contract-detail-table">
            <thead><tr>
              <th scope="col">Từ ngày</th>
              {appendix && <th scope="col" aria-hidden="true" />}
              {names.map(name => <th key={name} scope="col">{name}</th>)}
              <th scope="col">Ghi chú</th>
            </tr></thead>
            <tbody>{periods.map((period, i) => (
              <tr key={i}>
                <td>{formatDay(period.effectiveFrom)}</td>
                {appendix && <td aria-hidden="true">--</td>}
                {names.map(name => <td key={name}>{appendixMask(period, name)}</td>)}
                <td>--</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </DetailPanel>
  );
}

function SalaryPanel({ contract }: { contract: ContractDetail }) {
  if (!(contract.permissions.canViewContractSalary ?? contract.permissions.canViewSalary))
    return contract.maskedSalaryPeriods ? <MaskedSalaryPanel periods={contract.maskedSalaryPeriods} /> : null;
  if (!contract.salary) return null;
  const rows = contract.salaryProfiles.filter((row) => !row.replaced);
  const appendix = rows.some(row => row.sourceType === "appendix");
  const amounts = new Map(rows.flatMap((row) => row.lines.map((line) => [line.componentId, line.name] as const)));
  return (
    <DetailPanel title="Lương và phụ cấp" id="contract-salary">
      {!rows.length &&
      contract.salary.basicSalary == null &&
      contract.salary.insuranceSalary == null &&
      !contract.salary.allowances.length ? (
        <div className="personnel-contract-detail-empty">Không tìm thấy kết quả nào</div>
      ) : (
        !rows.length && (
          <dl className="admin-account-field-grid personnel-contract-detail-field-grid">
            <div>
              <dt>Lương ghi trên hợp đồng</dt>
              <dd>{contract.salary.basicSalary !== null ? formatMoney(contract.salary.basicSalary) : "--"}</dd>
            </div>
            <div>
              <dt>Lương đóng BHXH</dt>
              <dd>{formatMoney(contract.salary.insuranceSalary)}</dd>
            </div>
            {contract.salary.allowances.map((allowance) => (
              <div key={allowance.componentId}>
                <dt>{allowance.name}</dt>
                <dd>{formatMoney(allowance.amount)}</dd>
              </div>
            ))}
          </dl>
        )
      )}
      {rows.length ? (
        <div className="personnel-contract-detail-table-shell" tabIndex={0} aria-label="Bảng lương và phụ cấp có thể cuộn ngang">
          <table className="personnel-contract-detail-table">
            <thead>
              <tr>
                <th scope="col">Từ ngày</th>
                {appendix && <th scope="col" aria-hidden="true" />}
                {[...amounts].map(([key, name]) => (
                  <th key={key} scope="col">
                    {name}
                  </th>
                ))}
                {rows.some((row) => row.insuranceSalary != null) && <th scope="col">Lương đóng BHXH</th>}
                <th scope="col">Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td title={SALARY_SOURCE_LABEL[row.sourceType]}>{formatDay(row.effectiveFrom)}</td>
                  {appendix && <td aria-hidden="true">--</td>}
                  {[...amounts.keys()].map((key) => {
                    const lines = row.lines.filter((line) => line.componentId === key);
                    return (
                      <td key={key}>
                        {lines.length
                          ? lines
                              .map(
                                (line) =>
                                  (line.gradeId ? (line.gradeCode ?? line.gradeName) + " · Bậc " + line.gradeLevel + " · " : "") +
                                  (appendix
                                    ? appendixAmount(line.amount, contract.appendixAllowanceUnits?.[line.componentId])
                                    : formatMoney(line.amount))
                              )
                              .join(" + ")
                          : "--"}
                      </td>
                    );
                  })}
                  {rows.some((period) => period.insuranceSalary != null) && <td>{appendix && row.insuranceSalary != null ? appendixAmount(row.insuranceSalary) : formatMoney(row.insuranceSalary)}</td>}
                  <td>{row.note ?? "--"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </DetailPanel>
  );
}

function RelatedPanel({ contract }: { contract: ContractDetail }) {
  return (
    <DetailPanel title="Liên quan" id="contract-related">
      <a
        className="personnel-contract-related-card"
        href={`/user?customMenu=employee-profile&employeeId=${encodeURIComponent(contract.employee.id)}`}
        aria-label={`Mở hồ sơ nhân sự ${contract.employee.fullName}`}
      >
        <span className="personnel-contract-related-avatar" aria-hidden="true">
          <UserCircle size={23} weight="duotone" />
        </span>
        <div className="personnel-contract-related-content">
          <header>
            <h3>{contract.employee.fullName}</h3>
          </header>
          <dl>
            <div>
              <dt>Đối tượng</dt>
              <dd>Hồ sơ nhân sự</dd>
            </div>
            <div>
              <dt>Mã NS</dt>
              <dd>{contract.employee.code}</dd>
            </div>
            <div>
              <dt>Phòng ban</dt>
              <dd>{dash(contract.employee.departmentName)}</dd>
            </div>
            {contract.employeeStatus && (
              <div>
                <dt>Trạng thái</dt>
                <dd>
                  {
                    { active: "Đang làm việc", onboarding: "Đang tiếp nhận", offboarding: "Đang nghỉ việc", resigned: "Đã nghỉ việc" }[
                      contract.employeeStatus
                    ]
                  }
                </dd>
              </div>
            )}
          </dl>
        </div>
      </a>
    </DetailPanel>
  );
}

export function PersonnelContractDetailBoard({
  appendixId,
  accountKey,
  embedded = false,
  initialAction,
  data,
  options,
  appendixTemplates,
  templates,
  templateError
}: {
  accountKey: string;
  embedded?: boolean;
  initialAction?: string;
  data: PersonnelContractDetailData;
  appendixId?: string;
  options: ContractFormOptions & {levels?:ContractFormOptions["positions"]};
  appendixTemplates?: Pick<ContractTemplate,"id"|"name">[];
  templates: ContractTemplate[];
  templateError?: string;
}) {
  const Container = embedded ? "section" : "main";
  const parent = data.contract;
  const child = parent?.appendices.find(a=>a.id===appendixId);
  const contract = child && parent ? appendixDetail(parent, child) : parent;
  const custom = [
    { label: "Giấy uỷ quyền số", value: contract?.authorizationNumber },
    { label: "Mã tiền tệ", value: contract?.currencyCode },
    { label: "Tỷ giá", value: contract?.exchangeRate }
  ].filter((item) => !!item.value);

  return (
    <Container
      className={css.detail + " admin-group-detail-page personnel-contract-detail-page"}
      aria-label={contract ? `Chi tiết hợp đồng ${contract.code}` : "Chi tiết hợp đồng"}
    >
      {data.source !== "api" ? (
        <section className="account-api-banner admin-user-api-banner" role="status">
          <strong>Chưa kết nối được dữ liệu hợp đồng</strong>
          <span>{data.error ?? "Hãy bật API server rồi tải lại trang."}</span>
        </section>
      ) : null}

      <section className="admin-group-detail-tabbar personnel-contract-detail-tabbar" aria-label="Điều hướng chi tiết hợp đồng">
        <nav className="admin-group-detail-tabs" aria-label="Tab chi tiết hợp đồng">
          <a
            className="is-active"
            href={
              child && parent ? appendixHref(parent.id,child.id) : contract
                ? `/apps/personnel-contract-contract/view?ID=${encodeURIComponent(contract.id)}`
                : "/apps/personnel-contract-contract"
            }
          >
            Chi tiết
          </a>
        </nav>
        {child && parent ? <AppendixActions templates={appendixTemplates} templateError={templateError} contract={parent} item={child} options={options} /> : contract ? (
          <ContractDetailActions
            accountKey={accountKey}
            initialAction={initialAction}
            contract={contract}
            options={options}
            templates={templates}
            templateError={templateError}
          />
        ) : null}
      </section>

      {contract ? (
        <ContractPanels
          contractId={contract.id}
          account={accountKey}
          panels={{
            general: <GeneralInfo contract={contract} parent={child && parent ? parent : undefined} />,
            liquidation:
              child?.termination ? (
                <DetailPanel title="Thanh lý hợp đồng" id="contract-liquidation">
                  <FieldGrid fields={[
                    {label:"Ngày thanh lý", value:formatDay(child.termination.date)},
                    {label:"Lý do thanh lý", value:TERMINATION_REASON_LABEL[child.termination.reason]},
                    {label:"Lý do thôi việc", value:child.termination.resignationName || "--"},
                    {label:"Hình thức thanh lý", value:"Nhân sự thanh lý"}
                  ]}/>
                </DetailPanel>
              ) : !child && contract.status === "terminated" ? (
                <DetailPanel title="Thanh lý hợp đồng" id="contract-liquidation">
                  <FieldGrid
                    fields={[
                      { label: "Ngày thanh lý", value: formatDay(contract.terminatedAt) },
                      {
                        label: "Lý do thanh lý",
                        value: contract.terminationReason ? TERMINATION_REASON_LABEL[contract.terminationReason] : "--"
                      },
                      { label: "Ghi chú", value: dash(contract.terminationNote) }
                    ]}
                  />
                </DetailPanel>
              ) : null,
            salary: <SalaryPanel contract={child ? contract : {...contract,
              salaryProfiles:contract.salaryProfiles.filter(p=>p.sourceType!=="appendix"),
              maskedSalaryPeriods:contract.maskedSalaryPeriods?.filter(p=>!p.appendixId)}} />,
            custom:
              custom.length > 0 ? (
                <DetailPanel title="Trường tùy biến" id="contract-custom">
                  <FieldGrid fields={custom} />
                </DetailPanel>
              ) : null,
            appendices:
              contract.appendices.length > 0 ? (
                <DetailPanel title="Danh sách phụ lục" id="contract-appendices">
                  <ContractAppendicesTable templates={appendixTemplates} templateError={templateError} contract={contract} options={options} />
                </DetailPanel>
              ) : null,
            discussion: <ContractDiscussion key={contract.id} appendix={!!child} id={contract.id}
              code={contract.code} employee={contract.employee} comments={contract.comments} history={contract.history} />,
            files: <ContractFilesPanel key={contract.id} appendix={!!child} contract={contract} />,
            related: <RelatedPanel contract={contract} />
          }}
        />
      ) : data.source === "api" ? (
        <div className="admin-group-detail-layout personnel-contract-detail-layout">
          <section className="admin-account-detail-panel personnel-contract-detail-panel">
            <div className="personnel-contract-detail-empty">Không tìm thấy hợp đồng, hoặc tài khoản hiện tại không có quyền xem.</div>
          </section>
        </div>
      ) : null}
    </Container>
  );
}
